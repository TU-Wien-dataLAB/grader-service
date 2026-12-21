import datetime
import json
import logging
import math

import isodate
from celery import chain
from sqlalchemy import ColumnElement, and_, func, or_, select
from sqlalchemy.orm import Session, joinedload

from grader_service.api.models import (
    UserSubmissionsListDto,
    SubmissionListItemStudentDto,
    SubmissionDetailInstructorDto,
)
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
    to_user_submissions_dto,
    to_submission_list_item_student_dto,
    to_submission_detail_instructor_dto,
)

log = logging.getLogger(__name__)

# Commit hash is used to differentiate between submissions created by instructors
# for students and normal submissions by any user.
INSTRUCTOR_SUBMISSION_HASH = "0" * 40

# Feedback statuses accepted by the feedback-status filter; "generating" is
# excluded on purpose since it is a transient state
FEEDBACK_STATUS_FILTER_VALUES = {
    "not_generated": FeedbackStatus.NOT_GENERATED,
    "generated": FeedbackStatus.GENERATED,
    "generation_failed": FeedbackStatus.GENERATION_FAILED,
    "feedback_outdated": FeedbackStatus.FEEDBACK_OUTDATED,
}

# Combined grading statuses accepted by the grading-status filter
GRADING_STATUS_FILTER_VALUES = {"failed", "graded", "not_graded"}

DEFAULT_PER_PAGE = 25
MAX_PER_PAGE = 100


def _grading_status_condition(grading_status: str) -> ColumnElement[bool]:
    """Returns the submission condition for a combined grading status value.

    failed: the automatic grading failed;
    graded: the submission was graded automatically or manually;
    not_graded: the submission was graded neither automatically nor manually.

    :param grading_status: one of GRADING_STATUS_FILTER_VALUES
    :return: the condition a submission must satisfy
    """
    if grading_status == "failed":
        return Submission.auto_status == AutoStatus.GRADING_FAILED
    if grading_status == "graded":
        return or_(
            Submission.auto_status == AutoStatus.AUTOMATICALLY_GRADED,
            Submission.manual_status == ManualStatus.MANUALLY_GRADED,
        )
    return and_(
        Submission.auto_status == AutoStatus.NOT_GRADED,
        Submission.manual_status == ManualStatus.NOT_GRADED,
    )


class SubmissionsService(BaseService):
    def get_submissions_of_lecture(
        self,
        session: Session,
        lecture_id: int,
        submissions_filter: str,
        can_view_deleted_submissions: bool,
    ) -> list[tuple[str, float, str]]:
        """Returns the latest or best submission of every user for every assignment of a lecture.

        The rows contain (username, score, assignment name) and are meant for the
        score overview table of a lecture.

        :param session: the database session
        :param lecture_id: id of the lecture
        :param submissions_filter: "latest" or "best"
        :param can_view_deleted_submissions: if False, soft-deleted submissions are excluded
        :return: rows of (username, score, assignment name)
        """

        self.get_lecture(session, lecture_id)

        if submissions_filter == "latest":
            agg_column: ColumnElement = Submission.date
            order_column = Assignment.id
        elif submissions_filter == "best":
            agg_column = Submission.score
            order_column = Submission.id

        # subquery: the max date (latest) or max score (best) per user and assignment
        agg_stmt = (
            select(Submission.user_id, Submission.assignid, func.max(agg_column).label("max_value"))
            .join(Assignment, Submission.assignid == Assignment.id)
            .where(Assignment.lectid == lecture_id)
        )
        if not can_view_deleted_submissions:
            agg_stmt = agg_stmt.where(Submission.deleted == DeleteState.active)
        agg_subquery = agg_stmt.group_by(Submission.user_id, Submission.assignid).subquery()

        # outer query: the full rows whose date/score match the per-user maximum
        stmt = (
            select(
                User.name.label("username"),
                Submission.score.label("score"),
                Assignment.name.label("assignment"),
            )
            .join(Assignment, Submission.assignid == Assignment.id)
            .join(User, Submission.user_id == User.id)
            .where(Assignment.lectid == lecture_id)
            .join(
                agg_subquery,
                (Submission.user_id == agg_subquery.c.user_id)
                & (Submission.assignid == agg_subquery.c.assignid)
                & (agg_column == agg_subquery.c.max_value),
            )
            .order_by(order_column)
        )
        if not can_view_deleted_submissions:
            stmt = stmt.where(Submission.deleted == DeleteState.active)

        return [tuple(row) for row in session.execute(stmt)]

    def get_all_submissions_of_user(
        self, session: Session, username: str, can_view_deleted_submissions: bool
    ) -> list[Submission]:
        """Returns the submissions of a user.

        :param session: the database session
        :param username: name of the user
        :param can_view_deleted_submissions: if False, soft-deleted submissions are excluded
        :return: the submissions ordered by id
        :raises NotFoundError: if the user does not exist
        """
        user = self.get_user_from_username(session, username)

        stmt = select(Submission).where(Submission.user_id == user.id).order_by(Submission.id)

        if not can_view_deleted_submissions:
            stmt = stmt.where(Submission.deleted == DeleteState.active)

        return list(session.scalars(stmt))

    def get_submissions_of_assignment(
        self,
        session: Session,
        assignment_id: int,
        *,
        lecture_id: int,
        can_view_deleted_submissions: bool,
        feedback_statuses: list[str] | None = None,
        grading_statuses: list[str] | None = None,
        page: int = 1,
        per_page: int = DEFAULT_PER_PAGE,
    ) -> UserSubmissionsListDto:
        """Returns the submissions of an assignment, grouped by user and paginated by users.

        Every user group contains all submissions of the user for the assignment.
        Users whose submissions are all filtered out are not part of the result
        and are not counted in the pagination metadata.

        :param session: the database session
        :param assignment_id: id of the assignment
        :param lecture_id: id of the lecture the assignment has to belong to
        :param can_view_deleted_submissions: if False, soft-deleted submissions are excluded
        :param feedback_statuses: feedback statuses to filter by (e.g. ["generated",
            "feedback_outdated"]); None or empty for no filter
        :param grading_statuses: combined grading statuses to filter by (e.g.
            ["failed", "graded"]); None or empty for no filter
        :param page: the page number (1-based)
        :param per_page: the number of users per page
        :return: the user submissions list dto, users ordered by display name
            (case-insensitive, ascending), submissions ordered by date (newest first)
        :raises NotFoundError: if the assignment does not exist or does not belong to the lecture
        """

        # visibility conditions shared by every request for this assignment
        visibility_conditions: list[ColumnElement] = [Submission.assignid == assignment_id]
        if not can_view_deleted_submissions:
            visibility_conditions.append(Submission.deleted == DeleteState.active)

        conditions = list(visibility_conditions)
        if feedback_statuses:
            invalid = set(feedback_statuses) - FEEDBACK_STATUS_FILTER_VALUES.keys()
            if invalid:
                raise InvalidInputError(
                    f"Invalid feedback status filter value(s): {', '.join(sorted(invalid))}. "
                    f"Allowed values are: {', '.join(sorted(FEEDBACK_STATUS_FILTER_VALUES))}"
                )
            conditions.append(
                Submission.feedback_status.in_(
                    [FEEDBACK_STATUS_FILTER_VALUES[s] for s in feedback_statuses]
                )
            )
        if grading_statuses:
            invalid = set(grading_statuses) - GRADING_STATUS_FILTER_VALUES
            if invalid:
                raise InvalidInputError(
                    f"Invalid grading status filter value(s): {', '.join(sorted(invalid))}. "
                    f"Allowed values are: {', '.join(sorted(GRADING_STATUS_FILTER_VALUES))}"
                )
            conditions.append(or_(*[_grading_status_condition(g) for g in grading_statuses]))

        self.get_assignment(session, lecture_id, assignment_id)

        # total_items_unfiltered counts users under visibility conditions only,
        # so the pagination metadata is consistent with the page contents
        total_items_unfiltered = self._count_users(session, visibility_conditions)
        total_items = self._count_users(session, conditions)

        users = session.scalars(
            select(User)
            .join(Submission, Submission.user_id == User.id)
            .where(*conditions)
            .group_by(User.id)
            .order_by(func.lower(User.display_name).asc(), User.id.asc())
            .offset((page - 1) * per_page)
            .limit(per_page)
        ).all()

        user_submissions = [
            to_user_submissions_dto(user, self._get_user_submissions(session, user.id, conditions))
            for user in users
        ]

        total_pages = math.ceil(total_items / per_page) if total_items > 0 else 0
        return UserSubmissionsListDto(
            users=user_submissions,
            page=page,
            per_page=per_page,
            total_items=total_items,
            total_pages=total_pages,
            total_items_unfiltered=total_items_unfiltered,
        )

    def get_own_submissions(
        self, session: Session, assignment_id: int, user_id: int, can_view_deleted_submissions: bool
    ) -> list[SubmissionListItemStudentDto]:
        """Returns the submissions of a single user for an assignment.

        :param session: the database session
        :param assignment_id: id of the assignment
        :param user_id: id of the user whose submissions are returned (required)
        :param can_view_deleted_submissions: if False, soft-deleted submissions are excluded
        :return: the submissions of the user ordered by date (newest first)
        """
        conditions = [Submission.assignid == assignment_id]
        if not can_view_deleted_submissions:
            conditions.append(Submission.deleted == DeleteState.active)
        submissions = self._get_user_submissions(session, user_id, conditions)
        return [to_submission_list_item_student_dto(s) for s in submissions]

    def get_submission_by_id(
        self,
        session: Session,
        lecture_id: int,
        assignment_id: int,
        submission_id: int,
        user: User,
        can_view_deleted_submissions: bool,
    ) -> SubmissionDetailInstructorDto | SubmissionListItemStudentDto:
        """Returns a specific submission mapped to the DTO the requesting user may see.

        Validates that the submission belongs to the assignment and the lecture and
        that it is not soft-deleted (unless the caller may view deleted submissions).
        Students may only view their own submissions; tutors, instructors and admins
        may view the submissions of any user.

        :param session: the database session
        :param lecture_id: id of the lecture
        :param assignment_id: id of the assignment the submission has to belong to
        :param submission_id: id of the submission
        :param user: the requesting user
        :param can_view_deleted_submissions: if True, soft-deleted submissions are returned
        :return: the submission mapped to the role-appropriate DTO
        :raises NotFoundError: if the submission does not exist, does not belong to the
            assignment/lecture, is soft-deleted (when not allowed), or is a student's
            submission that does not belong to the requesting student
        """
        self.get_assignment(session, lecture_id, assignment_id)
        submission = self.get_submission(session, lecture_id, assignment_id, submission_id)
        if submission.deleted == DeleteState.deleted and not can_view_deleted_submissions:
            raise NotFoundError(f"Submission with id {submission_id} was not found")

        # students may only view their own submissions and always receive the student
        # list item dto; tutors, instructors and admins may view any submission and
        # receive the instructor detail dto
        if not user.is_admin:
            role = self.get_role(session, lecture_id, user)
            if role.role == Scope.student:
                if submission.user_id != user.id:
                    raise NotFoundError(f"Submission with id {submission_id} was not found")
                return to_submission_list_item_student_dto(submission)

        return to_submission_detail_instructor_dto(submission, user.display_name)

    def get_submissions_for_export(
        self,
        session: Session,
        assignment_id: int,
        *,
        lecture_id: int,
        submissions_filter: str,
        can_view_deleted_submissions: bool,
    ) -> list[Submission]:
        """Returns the submissions of an assignment for export.

        :param session: the database session
        :param assignment_id: id of the assignment
        :param lecture_id: id of the lecture the assignment has to belong to
        :param submissions_filter: "none", "latest" or "best"
        :param can_view_deleted_submissions: if False, soft-deleted submissions are excluded
        :return: the submissions ordered by id
        :raises NotFoundError: if the assignment does not exist or does not belong to the lecture
        """

        self.get_assignment(session, lecture_id, assignment_id)

        if submissions_filter == "latest":
            return self.get_latest_submissions(
                session, assignment_id, can_view_deleted_submissions=can_view_deleted_submissions
            )
        if submissions_filter == "best":
            return self.get_best_submissions(
                session, assignment_id, can_view_deleted_submissions=can_view_deleted_submissions
            )
        return self.get_all_submissions(
            session, assignment_id, can_view_deleted_submissions=can_view_deleted_submissions
        )

    @staticmethod
    def _get_user_submissions(
        session: Session, user_id: int, conditions: list[ColumnElement]
    ) -> list[Submission]:
        """Returns the submissions of a user that match the conditions.

        :param session: the database session
        :param user_id: id of the user
        :param conditions: the submission conditions to match
        :return: the submissions of the user ordered by date (newest first)
        """
        stmt = (
            select(Submission)
            .options(joinedload(Submission.user))
            .where(Submission.user_id == user_id, *conditions)
            .order_by(Submission.date.desc(), Submission.id.desc())
        )
        return list(session.scalars(stmt))

    @staticmethod
    def _count_users(session: Session, conditions: list[ColumnElement]) -> int:
        """Counts the users that have at least one submission matching the conditions.

        :param session: the database session
        :param conditions: the submission conditions to match
        :return: the number of distinct users
        """
        stmt = (
            select(func.count(func.distinct(User.id)))
            .select_from(User)
            .join(Submission, Submission.user_id == User.id)
            .where(*conditions)
        )
        return session.execute(stmt).scalar_one()

    def get_latest_submissions(
        self,
        session: Session,
        assignment_id: int,
        can_view_deleted_submissions: bool,
        must_have_feedback: bool = False,
    ) -> list[Submission]:
        """Returns the latest submission of every user for an assignment.

        :param session: the database session
        :param assignment_id: id of the assignment
        :param can_view_deleted_submissions: if False, soft-deleted submissions are excluded
        :param must_have_feedback: if True, only submissions with feedback are considered
        :return: the submissions ordered by id
        """
        return self._get_greatest_n_submissions(
            session,
            assignment_id,
            Submission.date,
            can_view_deleted_submissions=can_view_deleted_submissions,
            must_have_feedback=must_have_feedback,
        )

    def get_best_submissions(
        self,
        session: Session,
        assignment_id: int,
        can_view_deleted_submissions: bool,
        must_have_feedback: bool = False,
    ) -> list[Submission]:
        """Returns the best submission (by score) of every user for an assignment.

        :param session: the database session
        :param assignment_id: id of the assignment
        :param can_view_deleted_submissions: if False, soft-deleted submissions are excluded
        :param must_have_feedback: if True, only submissions with feedback are considered
        :return: the submissions ordered by id
        """
        return self._get_greatest_n_submissions(
            session,
            assignment_id,
            Submission.score,
            can_view_deleted_submissions=can_view_deleted_submissions,
            must_have_feedback=must_have_feedback,
        )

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
