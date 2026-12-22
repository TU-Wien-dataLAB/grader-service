from grader_service.services.base_service import BaseService
from grader_service.services.file_services.base_file_service import FileService

from .constants import (
    INSTRUCTOR_SUBMISSION_HASH,
    FEEDBACK_STATUS_FILTER_VALUES,
    GRADING_STATUS_FILTER_VALUES,
    DEFAULT_PER_PAGE,
    MAX_PER_PAGE,
    _grading_status_condition,
)
from .create import SubmissionCreateService
from .read import SubmissionReadService

__all__ = [
    "SubmissionsService",
    "SubmissionReadService",
    "SubmissionCreateService",
    "INSTRUCTOR_SUBMISSION_HASH",
    "FEEDBACK_STATUS_FILTER_VALUES",
    "GRADING_STATUS_FILTER_VALUES",
    "DEFAULT_PER_PAGE",
    "MAX_PER_PAGE",
    "_grading_status_condition",
]


class SubmissionsService(BaseService):
    """Composition root for the submission sub-services.

    Handlers reach the concrete operations through this single entry point:

    * ``self.services.submissions.read`` - the read/query operations
    * ``self.services.submissions.create`` - the create operations

    The class itself only wires up and holds the sub-services; it no longer
    implements the operations. Because it extends ``BaseService`` it still
    exposes the shared database helpers (``get_assignment``, ``get_lecture``,
    ``get_submission``, ``get_role``, ``get_user_from_username``, ...).
    """

    def __init__(self, file_service: FileService):
        super().__init__(file_service)
        self.read = SubmissionReadService(file_service)
        self.create = SubmissionCreateService(file_service)
