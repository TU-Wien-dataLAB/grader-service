import datetime
import json
import logging

import isodate
from celery import chain
from sqlalchemy.orm import Session

from grader_service.api.models import SubmissionListItemStudentDto, SubmissionDetailInstructorDto
from grader_service.autograding.celery.tasks import (
    autograde_task,
    generate_feedback_task,
    lti_sync_task,
)
from grader_service.convert.gradebook.gradebook import Gradebook
from grader_service.errors import ConflictError, InvalidInputError, NotFoundError
from grader_service.orm import Submission, Assignment, Role, User, Lecture
from grader_service.orm.base import DeleteState
from grader_service.orm.submission import AutoStatus, FeedbackStatus, ManualStatus
from grader_service.orm.submission_properties import SubmissionProperties
from grader_service.orm.takepart import Scope
from grader_service.services.base_service import BaseService
from grader_service.services.mappers.submissions_mapper import (
    to_submission_list_item_student_dto,
    to_submission_detail_instructor_dto,
)

log = logging.getLogger(__name__)


class SubmissionCreateService(BaseService):
    """Operations that create new submissions.

    Groups validation, persistence and the side effects (grading chain, properties)
    involved in creating a submission so the create path stays isolated from the
    read and mutate operations.
    """

    async def create_submission(
        self,
        session: Session,
        user: User,
        lecture_id: int,
        assignment_id: int,
        submission_hash: str,
        username: str | None = None,
    ) -> tuple[SubmissionListItemStudentDto | SubmissionDetailInstructorDto | None, AutoStatus]:
        """Creates a new submission for an assignment.

        :param session: the database session
        :param user: the requesting user
        :param lecture_id: id of the lecture
        :param assignment_id: id of the assignment
        :param submission_hash: the commit hash of the submission
        :param username: optional name of the student an instructor/tutor creates a
            submission for; when omitted the submission is created for ``user``
        :return: a tuple of the created submission and its auto status
        :raises InvalidInputError: if the assignment is completed
        :raises NotFoundError: if the assignment does not exist, is not released, or the
            target user does not exist or does not take part in the lecture
        :raises ConflictError: if the maximum number of submissions is reached or the
            submission is after the due date / last late submission period
        :raises FileServiceError: if the submission artifact does not exist
        """
        role = self.get_role(session, lecture_id, user)
        lecture = self.get_lecture(session, lecture_id)
        assignment = self.get_assignment(session, lecture_id, assignment_id)

        self._validate_submission_for_creation(role, assignment, user)

        # set utc time
        submission_ts = datetime.datetime.now(datetime.timezone.utc)

        submission = Submission()

        submission.assignid = assignment.id
        submission.date = submission_ts

        score_scaling = 1.0
        if assignment.settings.deadline is not None:
            score_scaling = self.calculate_late_submission_scaling(assignment, submission_ts, role)
        submission.score_scaling = score_scaling

        submission.commit_hash = submission_hash
        submission.auto_status = AutoStatus.NOT_GRADED
        submission.manual_status = ManualStatus.NOT_GRADED
        submission.feedback_status = FeedbackStatus.NOT_GENERATED

        if username is not None and role.role >= Scope.tutor:
            self._create_submission_for_another_user(session, submission, lecture_id, username)
            session.add(submission)
            try:
                session.commit()
            except Exception:
                if session.in_transaction():
                    session.rollback()
                raise
            submission_dto = to_submission_detail_instructor_dto(submission, user.display_name)
        else:
            await self._create_own_submission(
                session, submission, assignment, lecture, user, submission_hash
            )
            submission_dto = to_submission_list_item_student_dto(submission)

        # set submission properties
        try:
            properties = self.create_properties(json.loads(assignment.properties), submission.id)
            session.add(properties)
            session.commit()
        except Exception as e:
            log.info(
                "Error while creating submission properties for submission %d: %s", submission.id, e
            )
            raise
        return submission_dto, submission.auto_status

    def _create_submission_for_another_user(
        self, session: Session, submission: Submission, lecture_id: int, username: str
    ):
        """Creates a new submission for an assignment for another user."""
        s_user = self.get_user_from_username(session, username)
        self.get_role(session, lecture_id, s_user)
        submission.user_id = s_user.id

    async def _create_own_submission(
        self,
        session: Session,
        submission: Submission,
        assignment: Assignment,
        lecture: Lecture,
        user: User,
        submission_hash: str,
    ):
        submission.user_id = user.id
        username = user.name
        session.add(submission)
        grading_method = assignment.settings.grading_method

        await self.file_service.validate_submission_exists(submission_hash, assignment, username)

        # The submission is always committed so that its id is available for the
        # submission properties created afterwards.
        if grading_method in ["auto", "full_auto"]:
            submission.auto_status = AutoStatus.PENDING
        session.commit()

        if grading_method in ["auto", "full_auto"]:
            if grading_method == "full_auto":
                submission.feedback_status = FeedbackStatus.GENERATING
                session.commit()

                # use immutable signature:
                # https://docs.celeryq.dev/en/stable/reference/celery.app.task.html#celery.app.task.Task.si
                grading_chain = chain(
                    autograde_task.si(lecture.id, assignment.id, submission.id),
                    generate_feedback_task.si(lecture.id, assignment.id, submission.id),
                    lti_sync_task.si(
                        lecture.serialize(),
                        assignment.serialize(),
                        [submission.serialize_with_user()],
                        feedback_sync=True,
                    ),
                )
            else:
                grading_chain = chain(autograde_task.si(lecture.id, assignment.id, submission.id))
            grading_chain()

    @staticmethod
    def calculate_late_submission_scaling(
        assignment: Assignment, submission_ts, role: Role
    ) -> float:
        # make submission timestamp timezone aware
        deadline = assignment.settings.deadline
        if submission_ts.tzinfo is None:
            submission_ts = submission_ts.replace(tzinfo=datetime.timezone.utc)
        if deadline.tzinfo is None:
            deadline = deadline.replace(tzinfo=datetime.timezone.utc)

        if assignment.settings.late_submission and len(assignment.settings.late_submission) > 0:
            scaling = 0.0
            if submission_ts <= deadline:
                scaling = 1.0
            else:
                for period in assignment.settings.late_submission:
                    late_submission_date = deadline + isodate.parse_duration(period.period)
                    if submission_ts < late_submission_date:
                        scaling = period.scaling
                        break
                if scaling == 0.0 and role.role < Scope.tutor:
                    raise ConflictError(
                        "Submission after last late submission period of assignment!"
                    )
        else:
            if submission_ts < deadline:
                scaling = 1.0
            else:
                if role.role < Scope.tutor:
                    raise ConflictError("Submission after due date of assignment!")
                else:
                    scaling = 0.0
        return scaling

    @staticmethod
    def create_properties(properties_dict: dict, submission_id: int) -> SubmissionProperties:
        gradebook = Gradebook(data_dict=properties_dict)

        for notebook_name, notebook in gradebook.model.notebooks.items():
            grades_dict = properties_dict["notebooks"][notebook_name]["grades_dict"]
            comments_dict = properties_dict["notebooks"][notebook_name]["comments_dict"]

            # add entries for grades_dict
            for grade_cell in notebook.grade_cells_dict.keys():
                grades_dict[grade_cell] = gradebook.find_grade(grade_cell, notebook_name).to_dict()
                grades_dict[grade_cell]["max_score_gradecell"] = gradebook.find_grade_cell(
                    grade_cell, notebook_name
                ).max_score

            # add entries for comments_dict
            for solution_cell in notebook.solution_cells_dict.keys():
                comments_dict[solution_cell] = gradebook.find_comment(
                    solution_cell, notebook_name
                ).to_dict()

            # add entries for both
            for task_cell in notebook.task_cells_dict.keys():
                grades_dict[task_cell] = gradebook.find_grade(task_cell, notebook_name).to_dict()
                grades_dict[task_cell]["max_score_taskcell"] = gradebook.find_task_cell(
                    task_cell, notebook_name
                ).max_score
                comments_dict[task_cell] = gradebook.find_comment(
                    task_cell, notebook_name
                ).to_dict()

        return SubmissionProperties(properties=json.dumps(properties_dict), sub_id=submission_id)

    @staticmethod
    def _validate_submission_for_creation(role: Role, assignment: Assignment, user: User) -> None:
        """Validates that the user can create a submission for the assignment."""
        if assignment.deleted == DeleteState.deleted and not user.is_admin:
            raise NotFoundError("Assignment not found")
        if assignment.status == "complete":
            raise InvalidInputError("Cannot submit completed assignment!")
        if role.role == Scope.student and assignment.status != "released":
            raise NotFoundError("Assignment not found")
        if assignment.settings.max_submissions and role.role < Scope.tutor:
            submissions = assignment.submissions
            user_submissions = [s for s in submissions if s.user_id == role.user_id]
            if len(user_submissions) >= assignment.settings.max_submissions:
                raise ConflictError("Maximum number of submissions reached!")
