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
from .delete import SubmissionDeleteService
from .read import SubmissionReadService
from .update import SubmissionUpdateService

__all__ = [
    "SubmissionsService",
    "SubmissionReadService",
    "SubmissionCreateService",
    "SubmissionUpdateService",
    "SubmissionDeleteService",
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
    * ``self.services.submissions.update`` - the update operations
    * ``self.services.submissions.delete`` - the delete operations
    """

    def __init__(self, file_service: FileService):
        super().__init__(file_service)
        self.read = SubmissionReadService(file_service)
        self.create = SubmissionCreateService(file_service)
        self.update = SubmissionUpdateService(file_service)
        self.delete = SubmissionDeleteService(file_service)
