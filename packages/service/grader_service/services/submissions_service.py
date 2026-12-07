from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session

from grader_service.errors import InvalidInputError, NotFoundError
from grader_service.orm import Submission, Assignment, User
from grader_service.orm.base import DeleteState
from grader_service.services.base_service import BaseService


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
        :raises InvalidInputError: if submissions_filter is neither "latest" nor "best"
        """
        if submissions_filter == "latest":
            agg_column: ColumnElement = Submission.date
            order_column = Assignment.id
        elif submissions_filter == "best":
            agg_column = Submission.score
            order_column = Submission.id
        else:
            raise InvalidInputError("Filter parameter has to be either 'latest' or 'best'")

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

    def get_submissions_of_user(
        self, session: Session, username: str, can_view_deleted_submissions: bool
    ) -> list[Submission]:
        """Returns the submissions of a user.

        :param session: the database session
        :param username: name of the user
        :param can_view_deleted_submissions: if False, soft-deleted submissions are excluded
        :return: the submissions ordered by id
        :raises NotFoundError: if the user does not exist
        """
        user = session.scalars(select(User).where(User.name == username)).first()
        if user is None:
            raise NotFoundError("User not found")

        stmt = select(Submission).where(Submission.user_id == user.id).order_by(Submission.id)

        if not can_view_deleted_submissions:
            stmt = stmt.where(Submission.deleted == DeleteState.active)

        return list(session.scalars(stmt))

    def get_latest_submissions(
        self,
        session: Session,
        assignment_id: int,
        can_view_deleted_submissions: bool,
        must_have_feedback: bool = False,
        user_id: int | None = None,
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
        user_id: int | None = None,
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
