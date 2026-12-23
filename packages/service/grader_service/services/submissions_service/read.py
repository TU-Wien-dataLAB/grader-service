import json
import math

from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.orm import Session, joinedload

from grader_service.api.models import (
    UserSubmissionsListDto,
    SubmissionListItemStudentDto,
    SubmissionDetailInstructorDto,
)
from grader_service.convert.gradebook.models import GradeBookModel
from grader_service.errors import InvalidInputError, NotFoundError
from grader_service.orm import Submission, Assignment, User, SubmissionLogs, SubmissionProperties
from grader_service.orm.base import DeleteState
from grader_service.orm.takepart import Scope
from grader_service.services.base_service import BaseService
from grader_service.services.mappers.submissions_mapper import (
    to_user_submissions_dto,
    to_submission_list_item_student_dto,
    to_submission_detail_instructor_dto,
)
from grader_service.services.submissions_service.constants import (
    DEFAULT_PER_PAGE,
    FEEDBACK_STATUS_FILTER_VALUES,
    GRADING_STATUS_FILTER_VALUES,
    _grading_status_condition,
)


class SubmissionReadService(BaseService):
    """Read-only operations for submissions."""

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

    def count_own_submissions(
        self, session: Session, user: User, lecture_id: int, assignment_id: int
    ) -> int:
        """Returns the number of submissions made by the user for an assignment,
        regardless of whether the submissions are soft-deleted or not.

        :param session: the database session
        :param user: the requesting user
        :param lecture_id: id of the lecture the assignment has to belong to
        :param assignment_id: id of the assignment
        :return: the number of the user's submissions for the assignment
        :raises NotFoundError: if the assignment does not exist or does not belong to
            the lecture, or the user has no role in the lecture
        """
        self.get_assignment(session, lecture_id, assignment_id)
        role = self.get_role(session, lecture_id, user)
        stmt = (
            select(func.count())
            .select_from(Submission)
            .where(Submission.assignid == assignment_id, Submission.user_id == role.user_id)
        )
        return session.execute(stmt).scalar_one()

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

        if not user.is_admin:
            role = self.get_role(session, lecture_id, user)
            if role.role == Scope.student:
                if submission.user_id != user.id:
                    raise NotFoundError(f"Submission with id {submission_id} was not found")
                return to_submission_list_item_student_dto(submission)

        return to_submission_detail_instructor_dto(submission, user.display_name)

    def get_submission_properties(
        self,
        session: Session,
        lecture_id: int,
        assignment_id: int,
        submission_id: int,
        user: User,
        can_view_deleted_submissions: bool,
    ) -> str:
        """Returns the properties of a submission.

        :param session: the database session
        :param lecture_id: id of the lecture
        :param assignment_id: id of the assignment the submission has to belong to
        :param submission_id: id of the submission
        :param user: the requesting user
        :param can_view_deleted_submissions: if True, soft-deleted submissions are returned
        :return: the submission properties as a JSON string
        :raises NotFoundError: if the assignment does not belong to the lecture, the
            submission does not belong to the assignment, the submission is soft-deleted
            (when not allowed), a student requests a submission they do not own, or the
            submission has no properties row
        """
        self.get_assignment(session, lecture_id, assignment_id)
        submission = self.get_submission(session, lecture_id, assignment_id, submission_id)

        if submission.deleted == DeleteState.deleted and not can_view_deleted_submissions:
            raise NotFoundError(f"Submission with id {submission_id} was not found")

        is_student = False
        if not user.is_admin:
            role = self.get_role(session, lecture_id, user)
            is_student = role.role == Scope.student
            if is_student and submission.user_id != user.id:
                raise NotFoundError(f"Submission with id {submission_id} was not found")

        properties = session.get(SubmissionProperties, submission_id)
        if properties is None or properties.properties is None:
            raise NotFoundError("Properties of submission were not found")

        if is_student:
            model = GradeBookModel.from_dict(json.loads(properties.properties))
            for notebook in model.notebooks.values():
                notebook.source_cells_dict = {}
            return json.dumps(model.to_dict())

        return properties.properties

    def get_submission_logs(
        self,
        session: Session,
        lecture_id: int,
        assignment_id: int,
        submission_id: int,
        can_view_deleted_submissions: bool,
    ) -> str | None:
        """Returns the logs of a submission.

        :param session: the database session
        :param lecture_id: id of the lecture
        :param assignment_id: id of the assignment the submission has to belong to
        :param submission_id: id of the submission
        :param can_view_deleted_submissions: if True, soft-deleted submissions are allowed
        :return: the logs of the submission, or None if the logs row exists but has
            not been populated yet (the submission is awaiting grading)
        :raises NotFoundError: if the assignment does not belong to the lecture, the
            submission does not belong to the assignment, the submission is soft-deleted
            (when not allowed), or the submission has no logs row
        """
        self.get_assignment(session, lecture_id, assignment_id)
        submission_orm = self.get_submission(session, lecture_id, assignment_id, submission_id)

        if submission_orm.deleted == DeleteState.deleted and not can_view_deleted_submissions:
            raise NotFoundError("Logs of submission were not found")

        logs = session.get(SubmissionLogs, submission_id)
        if logs is None:
            raise NotFoundError("Logs of submission were not found")
        return logs.logs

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
