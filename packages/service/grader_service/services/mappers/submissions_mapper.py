from grader_service.api.models import (
    SubmissionListItemInstructorDto,
    SubmissionListItemStudentDto,
    UserSubmissions,
    SubmissionDetailInstructorDto,
)
from grader_service.orm import Submission, User
from grader_service.orm.base import DeleteState
from grader_service.orm.submission import FeedbackStatus
from grader_service.services.mappers.users_mapper import to_user_dto


def to_submission_detail_instructor_dto(
    submission: Submission, user_display_name: str
) -> SubmissionDetailInstructorDto:
    """Maps a submission ORM entity to an instructor submission detail dto."""
    return SubmissionDetailInstructorDto(
        id=submission.id,
        feedback_status=submission.feedback_status,
        commit_hash=submission.commit_hash,
        grading_score=submission.grading_score,
        score=submission.score,
        user_display_name=user_display_name,
        auto_status=submission.auto_status,
        manual_status=submission.manual_status,
        edited=submission.edited,
        score_scaling=submission.score_scaling,
        submitted_at=submission.date,
    )


def to_submission_list_item_student_dto(submission: Submission) -> SubmissionListItemStudentDto:
    """Maps a submission ORM entity to a student submission list item dto.

    Scores are only included if feedback was generated, so that students
    cannot see their points before the feedback is released.

    :param submission: the submission ORM entity
    :return: the submission list item dto
    """
    has_feedback = submission.feedback_status in (
        FeedbackStatus.GENERATED,
        FeedbackStatus.FEEDBACK_OUTDATED,
    )
    return SubmissionListItemStudentDto(
        id=submission.id,
        feedback_status=submission.feedback_status,
        commit_hash=submission.commit_hash,
        grading_score=submission.grading_score if has_feedback else None,
        score=submission.score if has_feedback else None,
        deleted=submission.deleted == DeleteState.deleted,
        submitted_at=submission.date,
    )


def to_submission_list_item_instructor_dto(
    submission: Submission, display_name: str
) -> SubmissionListItemInstructorDto:
    """Maps a submission ORM entity to an instructor submission list item dto.

    :param submission: the submission ORM entity (with the user relationship loaded)
    :param display_name: the display name of the user
    :return: the submission list item dto
    """
    return SubmissionListItemInstructorDto(
        id=submission.id,
        feedback_status=submission.feedback_status,
        commit_hash=submission.commit_hash,
        grading_score=submission.grading_score,
        score=submission.score,
        user_display_name=display_name,
        auto_status=submission.auto_status,
        manual_status=submission.manual_status,
    )


def to_user_submissions_dto(user: User, submissions: list[Submission]) -> UserSubmissions:
    """Maps a user and all their submissions of an assignment to a user submissions dto.

    :param user: the user ORM entity
    :param submissions: the submissions of the user, ordered by submission date (newest first)
    :return: the user submissions dto
    """
    return UserSubmissions(
        user=to_user_dto(user),
        submissions=[
            to_submission_list_item_instructor_dto(s, user.display_name) for s in submissions
        ],
    )
