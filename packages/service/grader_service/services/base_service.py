from typing import Optional

from sqlalchemy import ColumnElement, select, func, delete
from sqlalchemy.orm import Session, joinedload

from grader_service.errors import NotFoundError, ConflictError
from grader_service.orm import Role, User, Lecture, Assignment, Submission
from grader_service.orm.base import DeleteState
from grader_service.orm.submission import FeedbackStatus
from grader_service.orm.takepart import Scope
from grader_service.services.file_services.base_file_service import FileService


class BaseService:
    """Base class for services.

    Services contain all database and business logic. They do not manage a session lifecycle.
    """

    def __init__(self, file_service: FileService):
        self.file_service = file_service

    def get_role(self, session: Session, lecture_id: int, user: User) -> Role:
        role: Optional[Role] = session.get(Role, (user.id, lecture_id))
        if role is None:
            raise NotFoundError("No role found")
        return role

    def elevated_role_exists(self, session: Session, user: User) -> bool:
        stmt = select(
            select(Lecture)
            .join(Role)
            .where(
                Role.user_id == user.id,
                Role.role.in_([Scope.instructor, Scope.tutor]),
                Lecture.deleted == DeleteState.active,
            )
            .exists()
        )
        return session.execute(stmt).scalar()

    def get_assignment_counts(self, session: Session, lecture_ids: list[int]) -> dict:
        stmt = (
            select(Assignment.lectid, func.count())
            .where(Assignment.lectid.in_(lecture_ids), Assignment.deleted == DeleteState.active)
            .group_by(Assignment.lectid)
        )
        return dict(session.execute(stmt).all())

    def get_student_counts(self, session: Session, lecture_ids) -> dict:
        stmt = (
            select(Role.lectid, func.count())
            .where(Role.lectid.in_(lecture_ids), Role.role == Scope.student)
            .group_by(Role.lectid)
        )
        return dict(session.execute(stmt).all())

    def get_lecture(self, session: Session, lecture_id: int) -> Lecture | None:
        lecture: Optional[Lecture] = session.get(Lecture, lecture_id)
        if lecture is None:
            raise NotFoundError("Lecture not found")
        return lecture

    def validate_assignments_for_soft_delete(
        self, session: Session, assignments: list[Assignment]
    ) -> None:
        """Validates that all assignments can be soft-deleted.

        Raises a ServiceError if any assignment has submissions or is released/completed,
        preventing a soft-delete. Submission counts are fetched in a single grouped
        query instead of one lazy load per assignment.

        :param session: the database session
        :param assignments: the Assignment objects to validate
        :raises ConflictError: if an assignment has submissions or is released/completed
        """
        assignment_ids = [a.id for a in assignments]
        submission_counts = {}
        if assignment_ids:
            submission_counts = dict(
                session.execute(
                    select(Submission.assignid, func.count())
                    .where(Submission.assignid.in_(assignment_ids))
                    .group_by(Submission.assignid)
                ).all()
            )
        for assignment in assignments:
            if submission_counts.get(assignment.id, 0) > 0:
                raise ConflictError("Cannot delete assignments with submissions!")
            if assignment.status in {"released", "complete"}:
                raise ConflictError("Cannot delete released or completed assignments!")

    def hard_delete_previously_deleted_assignments(
        self, session: Session, assignments: list[Assignment], lecture_id: int
    ) -> list[int]:
        """Deletes previously soft-deleted assignments with the same names, if they exist.

        When performing a soft-delete, previously soft-deleted assignments with the same
        names in the same lecture must be permanently removed (hard-deleted) first to avoid
        UNIQUE constraint violations before marking the current assignments as deleted.

        :param assignments: the Assignment objects for which previous duplicates may exist
        :param lecture_id: id of the lecture to which the assignments belong
        :param session: the database session
        :return: the ids of the previously deleted assignments
        """
        names = [a.name for a in assignments]
        if not names:
            return []
        stmt = (
            delete(Assignment)
            .where(
                Assignment.lectid == lecture_id,
                Assignment.name.in_(names),
                Assignment.deleted == DeleteState.deleted,
            )
            .returning(Assignment.id)
        )
        previously_deleted_ids = list(session.execute(stmt).scalars())
        return previously_deleted_ids

    def get_all_submissions(
        self,
        session: Session,
        assignment_id: int,
        can_view_deleted_submissions: bool,
        user_id: Optional[int] = None,
    ) -> list[Submission]:
        """Returns all submissions of an assignment.

        :param session: the database session
        :param assignment_id: id of the assignment
        :param can_view_deleted_submissions: if False, soft-deleted submissions are excluded
        :param user_id: if set, only submissions of this user are returned
        :return: the submissions ordered by id
        """
        stmt = (
            select(Submission)
            .options(joinedload(Submission.user))
            .where(Submission.assignid == assignment_id)
        )
        if not can_view_deleted_submissions:
            stmt = stmt.where(Submission.deleted == DeleteState.active)
        if user_id is not None:
            stmt = stmt.where(Submission.user_id == user_id)
        stmt = stmt.order_by(Submission.id)
        return list(session.scalars(stmt))

    def get_latest_submissions(
        self,
        session: Session,
        assignment_id: int,
        can_view_deleted_submissions: bool,
        must_have_feedback: bool = False,
        user_id: Optional[int] = None,
    ) -> list[Submission]:
        """Returns the latest submission of every user for an assignment.

        :param session: the database session
        :param assignment_id: id of the assignment
        :param can_view_deleted_submissions: if False, soft-deleted submissions are excluded
        :param must_have_feedback: if True, only submissions with feedback are considered
        :param user_id: if set, only the latest submission of this user is returned
        :return: the submissions ordered by id
        """
        return self._get_greatest_n_submissions(
            session,
            assignment_id,
            Submission.date,
            can_view_deleted_submissions=can_view_deleted_submissions,
            must_have_feedback=must_have_feedback,
            user_id=user_id,
        )

    def get_best_submissions(
        self,
        session: Session,
        assignment_id: int,
        can_view_deleted_submissions: bool,
        must_have_feedback: bool = False,
        user_id: Optional[int] = None,
    ) -> list[Submission]:
        """Returns the best submission (by score) of every user for an assignment.

        :param session: the database session
        :param assignment_id: id of the assignment
        :param can_view_deleted_submissions: if False, soft-deleted submissions are excluded
        :param must_have_feedback: if True, only submissions with feedback are considered
        :param user_id: if set, only the best submission of this user is returned
        :return: the submissions ordered by id
        """
        return self._get_greatest_n_submissions(
            session,
            assignment_id,
            Submission.score,
            can_view_deleted_submissions=can_view_deleted_submissions,
            must_have_feedback=must_have_feedback,
            user_id=user_id,
        )

    def _get_greatest_n_submissions(
        self,
        session: Session,
        assignment_id: int,
        agg_column: ColumnElement,
        can_view_deleted_submissions: bool,
        must_have_feedback: bool,
        user_id: Optional[int],
    ) -> list[Submission]:
        """Returns the submission of every user with the greatest value of agg_column.

        Uses the greatest-n-per-group pattern: a subquery computes the maximum of
        agg_column (submission date for "latest", score for "best") per user and
        the outer query joins the submissions against it.

        :param session: the database session
        :param assignment_id: id of the assignment
        :param agg_column: the column whose maximum selects the submission
        :param can_view_deleted_submissions: if False, soft-deleted submissions are excluded
        :param must_have_feedback: if True, only submissions with feedback are considered
        :param user_id: if set, only the greatest submission of this user is returned
        :return: the submissions ordered by id
        """
        agg_stmt = select(Submission.user_id, func.max(agg_column).label("max_value")).where(
            Submission.assignid == assignment_id
        )
        if not can_view_deleted_submissions:
            agg_stmt = agg_stmt.where(Submission.deleted == DeleteState.active)
        if must_have_feedback:
            agg_stmt = agg_stmt.where(Submission.feedback_status != FeedbackStatus.NOT_GENERATED)
        if user_id is not None:
            agg_stmt = agg_stmt.where(Submission.user_id == user_id)
        agg_subquery = agg_stmt.group_by(Submission.user_id).subquery()

        stmt = (
            select(Submission)
            .options(joinedload(Submission.user))
            .join(
                agg_subquery,
                (Submission.user_id == agg_subquery.c.user_id)
                & (agg_column == agg_subquery.c.max_value)
                & (Submission.assignid == assignment_id),
            )
            .order_by(Submission.id)
        )
        if not can_view_deleted_submissions:
            stmt = stmt.where(Submission.deleted == DeleteState.active)
        return list(session.scalars(stmt))
