from sqlalchemy import ColumnElement, and_, or_

from grader_service.orm import Submission
from grader_service.orm.submission import AutoStatus, FeedbackStatus, ManualStatus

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
