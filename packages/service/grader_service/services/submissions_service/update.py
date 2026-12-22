from sqlalchemy.orm import Session

from grader_service.api.models import SubmissionDetailInstructorDto
from grader_service.api.models import SubmissionUpdateDto
from grader_service.errors import NotFoundError
from grader_service.orm import User
from grader_service.orm.base import DeleteState
from grader_service.orm.takepart import Scope
from grader_service.services.base_service import BaseService
from grader_service.services.mappers.submissions_mapper import to_submission_detail_instructor_dto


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
