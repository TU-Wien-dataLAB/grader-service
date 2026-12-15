from grader_service.api.models import LectureListItemDto, LectureDetailDto, LectureListDto
from grader_service.orm import Lecture
from grader_service.orm.lecture import LectureState


def to_lecture_list_item_dto(lecture: Lecture, assignment_count=None, student_count=None):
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
    total_items,
    page=None,
    per_page=None,
    total_pages=None,
    total_items_unfiltered=None,
):
    return LectureListDto(
        lectures, page, per_page, total_items, total_pages, total_items_unfiltered
    )
