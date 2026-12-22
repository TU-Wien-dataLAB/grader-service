import datetime

from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import ObjectDeletedError

from grader_service.errors import NotFoundError, PermissionDeniedError
from grader_service.orm import User
from grader_service.orm.base import DeleteState
from grader_service.orm.submission import FeedbackStatus
from grader_service.orm.takepart import Scope
from grader_service.services.base_service import BaseService


class SubmissionDeleteService(BaseService):
    """Operations that delete existing submissions.

    Groups validation, persistence and the side effects involved in deleting a
    submission.
    """

    async def hard_delete_submission(
        self, session: Session, lecture_id: int, assignment_id: int, submission_id: int
    ) -> None:
        """Permanently deletes a specific submission and its files.

        :param session: the database session
        :param lecture_id: id of the lecture
        :param assignment_id: id of the assignment
        :param submission_id: id of the submission
        :raises NotFoundError: if the submission does not exist or does not belong
            to the assignment
        """
        self.get_assignment(session, lecture_id, assignment_id)
        submission_orm = self.get_submission(session, lecture_id, assignment_id, submission_id)

        session.delete(submission_orm)
        session.commit()
        await self.file_service.delete_submission_files(submission_orm)

    async def soft_delete_submission(
        self, session: Session, user: User, lecture_id: int, assignment_id: int, submission_id: int
    ) -> None:
        """Marks a specific submission as soft-deleted.

        A non-admin may only soft-delete their own submission, before feedback is
        generated and before the assignment's deadline has passed.

        :param session: the database session
        :param user: the requesting user
        :param lecture_id: id of the lecture
        :param assignment_id: id of the assignment
        :param submission_id: id of the submission
        :raises NotFoundError: if the submission does not exist, does not belong to
            the assignment, was already soft-deleted (for a non-admin), or is another
            user's submission (for students and tutors)
        :raises PermissionDeniedError: if the submission already has feedback or the
            assignment's deadline has passed
        """
        self.get_assignment(session, lecture_id, assignment_id)
        submission_orm = self.get_submission(session, lecture_id, assignment_id, submission_id)

        if not user.is_admin:
            role = self.get_role(session, lecture_id, user)
            if (
                role.role < Scope.instructor and submission_orm.user_id != user.id
            ) or submission_orm.deleted == DeleteState.deleted:
                raise NotFoundError(f"Submission with id {submission_id} was not found")

        if submission_orm.feedback_status != FeedbackStatus.NOT_GENERATED:
            raise PermissionDeniedError("Only submissions without feedback can be deleted.")

        # Accessing the deadline can raise ObjectDeletedError if the assignment was
        # softly deleted and detached from the session; surface that as not found.
        try:
            deadline = submission_orm.assignment.settings.deadline
        except ObjectDeletedError:
            raise NotFoundError(f"Submission with id {submission_id} was not found")

        if deadline and deadline < datetime.datetime.now(datetime.timezone.utc):
            raise PermissionDeniedError(
                "Submission can't be deleted, due date of assigment has passed."
            )

        submission_orm.deleted = DeleteState.deleted
        session.commit()
