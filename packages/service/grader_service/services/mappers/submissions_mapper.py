from grader_service.api.models import SubmissionListItemInstructorDto, UserSubmissions
from grader_service.orm import Submission, User
from grader_service.services.mappers.users_mapper import to_user_dto


def to_submission_list_item_instructor_dto(
    submission: Submission,
) -> SubmissionListItemInstructorDto:
    """Maps a submission ORM entity to an instructor submission list item dto.

    :param submission: the submission ORM entity (with the user relationship loaded)
    :return: the submission list item dto
    """
    return SubmissionListItemInstructorDto(
        id=submission.id,
        feedback_status=submission.feedback_status,
        commit_hash=submission.commit_hash,
        grading_score=submission.grading_score,
        score=submission.score,
        user_display_name=submission.user_display_name,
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
        submissions=[to_submission_list_item_instructor_dto(s) for s in submissions],
    )
