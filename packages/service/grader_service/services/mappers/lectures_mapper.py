from grader_service.api.models import LectureListItemDto, LectureDetailDto, LectureListDto
from grader_service.orm import Lecture
from grader_service.orm.lecture import LectureState


def to_lecture_list_item_dto(
    lecture: Lecture, assignment_count: int | None = None, student_count: int | None = None
):
    return LectureListItemDto(
        lecture.id,
        lecture.name,
        lecture.code,
        lecture.state == LectureState.complete,
        assignment_count,
        student_count,
    )


def to_lecture_detail_dto(lecture: Lecture):
    return LectureDetailDto(
        lecture.id, lecture.name, lecture.code, lecture.state == LectureState.complete
    )


def to_lecture_list_dto(
    lectures: list[LectureListItemDto],
    total_items: int,
    page: int | None = None,
    per_page: int | None = None,
    total_pages: int | None = None,
    total_items_unfiltered: int | None = None,
):
    return LectureListDto(
        lectures, page, per_page, total_items, total_pages, total_items_unfiltered
    )
