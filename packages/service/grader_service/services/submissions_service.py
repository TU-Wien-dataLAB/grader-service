from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session

from grader_service.errors import InvalidInputError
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
