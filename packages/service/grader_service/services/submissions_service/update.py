import json
import logging

from sqlalchemy.orm import Session

from grader_service.api.models import SubmissionDetailInstructorDto
from grader_service.api.models import SubmissionUpdateDto
from grader_service.convert.gradebook.models import GradeBookModel
from grader_service.errors import InvalidInputError, NotFoundError
from grader_service.orm import SubmissionProperties, User
from grader_service.orm.base import DeleteState
from grader_service.orm.submission import FeedbackStatus, ManualStatus
from grader_service.orm.takepart import Scope
from grader_service.services.base_service import BaseService
from grader_service.services.mappers.submissions_mapper import to_submission_detail_instructor_dto
from grader_service.services.submissions_service.constants import INSTRUCTOR_SUBMISSION_HASH

log = logging.getLogger(__name__)


class SubmissionUpdateService(BaseService):
    """Operations that update existing submissions.

    Groups validation, persistence and the side effects involved in updating a
    submission (e.g. recalculating the score when the scaling factor changes).
    """

    def update_submission(
        self,
        session: Session,
        user: User,
        lecture_id: int,
        assignment_id: int,
        submission_id: int,
        submission: SubmissionUpdateDto,
    ) -> SubmissionDetailInstructorDto:
        """Updates a specific submission and returns the updated entity as an
        instructor detail dto.

        The requesting user may only change the owner of the submission if they
        hold at least instructor privileges in the lecture. The score is
        recalculated from the grading score whenever the score scaling factor
        changes.

        :param session: the database session
        :param user: the requesting user
        :param lecture_id: id of the lecture the submission has to belong to
        :param assignment_id: id of the assignment the submission has to belong to
        :param submission_id: id of the submission
        :param submission: the update payload
        :return: the updated submission mapped to the instructor detail dto
        :raises NotFoundError: if the submission does not exist, does not belong to
            the assignment/lecture, or is soft-deleted (when the requester is not an
            admin)
        """
        self.get_assignment(session, lecture_id, assignment_id)
        submission_orm = self.get_submission(session, lecture_id, assignment_id, submission_id)
        if submission_orm.deleted == DeleteState.deleted and not user.is_admin:
            raise NotFoundError(f"Submission with id {submission_id} was not found")

        role = self.get_role(session, lecture_id, user)
        if role.role >= Scope.instructor:
            submission_orm.user_id = submission.user_id
        submission_orm.auto_status = submission.auto_status
        submission_orm.manual_status = submission.manual_status
        submission_orm.edited = submission.edited
        submission_orm.feedback_status = submission.feedback_status
        if (
            submission.score_scaling is not None
            and submission_orm.score_scaling != submission.score_scaling
        ):
            submission_orm.score_scaling = submission.score_scaling
            if submission_orm.grading_score is not None:
                # recalculate score based on new scaling factor
                submission_orm.score = submission.score_scaling * submission_orm.grading_score

        session.commit()
        return to_submission_detail_instructor_dto(submission_orm, submission_orm.user_display_name)

    def update_submission_properties(
        self,
        session: Session,
        user: User,
        lecture_id: int,
        assignment_id: int,
        submission_id: int,
        properties_string: str,
    ) -> SubmissionDetailInstructorDto:
        """Updates the properties of a submission.

        The incoming properties are parsed into a gradebook, the submission score
        is recalculated from the gradebook score, the properties row is replaced
        and any already generated feedback is marked as outdated.

        :param session: the database session
        :param user: the requesting user
        :param lecture_id: id of the lecture the submission has to belong to
        :param assignment_id: id of the assignment the submission has to belong to
        :param submission_id: id of the submission
        :param properties_string: the raw properties JSON string from the request body
        :return: the updated submission mapped to the instructor detail dto
        :raises InvalidInputError: if the properties cannot be parsed
        :raises NotFoundError: if the submission does not exist, does not belong to
            the assignment/lecture, or is soft-deleted (when the requester is not an
            admin)
        """
        self.get_assignment(session, lecture_id, assignment_id)
        submission_orm = self.get_submission(session, lecture_id, assignment_id, submission_id)
        if submission_orm.deleted == DeleteState.deleted and not user.is_admin:
            raise NotFoundError(f"Submission with id {submission_id} was not found")

        try:
            gradebook = GradeBookModel.from_dict(json.loads(properties_string))
        except Exception as e:
            log.info(e)
            raise InvalidInputError("Cannot parse properties file!") from e

        score = gradebook.score
        submission_orm.grading_score = score
        submission_orm.score = submission_orm.score_scaling * score

        properties = SubmissionProperties(properties=properties_string, sub_id=submission_orm.id)
        session.merge(properties)

        if submission_orm.feedback_status == FeedbackStatus.GENERATED:
            submission_orm.feedback_status = FeedbackStatus.FEEDBACK_OUTDATED

        if submission_orm.manual_status == ManualStatus.MANUALLY_GRADED:
            submission_orm.manually_graded = ManualStatus.BEING_EDITED

        session.commit()
        return to_submission_detail_instructor_dto(submission_orm, submission_orm.user_display_name)

    async def update_submission_edit(
        self, session: Session, user: User, lecture_id: int, assignment_id: int, submission_id: int
    ) -> SubmissionDetailInstructorDto:
        """Creates or overwrites (resets) the files with instructor's changes to a submission.

        Submissions created by an instructor for a student cannot be edited or
        reset. The edit files are produced by the file service and the submission
        is marked as edited.

        :param session: the database session
        :param user: the requesting user
        :param lecture_id: id of the lecture the submission has to belong to
        :param assignment_id: id of the assignment the submission has to belong to
        :param submission_id: id of the submission
        :return: the updated submission mapped to the instructor detail dto
        :raises NotFoundError: if the submission does not exist, does not belong to
            the assignment/lecture, or is soft-deleted (when the requester is not an
            admin)
        :raises InvalidInputError: if the submission was created by an instructor
            and therefore cannot be edited or reset
        :raises FileServiceError: if the file service fails to create the edit files
        """
        self.get_assignment(session, lecture_id, assignment_id)
        submission_orm = self.get_submission(session, lecture_id, assignment_id, submission_id)
        if submission_orm.deleted == DeleteState.deleted and not user.is_admin:
            raise NotFoundError(f"Submission with id {submission_id} was not found")
        if submission_orm.commit_hash == INSTRUCTOR_SUBMISSION_HASH:
            raise InvalidInputError(
                "This artifact cannot be edited or reset, because it was created by instructor"
            )

        await self.file_service.edit_submission(submission_orm)
        user_display_name = session.get(User, submission_orm.user_id).display_name

        submission_orm.edited = True
        session.commit()
        return to_submission_detail_instructor_dto(submission_orm, user_display_name)
