# Copyright (c) 2022, TU Wien
# All rights reserved.
#
# This source code is licensed under the BSD-style license found in the
# LICENSE file in the root directory of this source tree.
import csv
import json
import secrets
from datetime import datetime, timedelta, timezone
from http import HTTPStatus
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import isodate
import pytest
from sqlalchemy.orm import Session, sessionmaker
from tornado.httpclient import HTTPClientError

from grader_service.api.models import (
    AssignmentSettings,
    Submission,
    SubmissionDetailInstructorDto,
    SubmissionListItemStudentDto,
    UserSubmissionsListDto,
)
from grader_service.services.file_services import GitFileService
from grader_service.services.submissions_service import (
    INSTRUCTOR_SUBMISSION_HASH,
    SubmissionCreateService,
)
from grader_service.errors import ConflictError
from grader_service.artifact_types import ArtifactType
from grader_service.orm import Assignment as AssignmentORM
from grader_service.orm import Role, SubmissionLogs, SubmissionProperties
from grader_service.orm import Submission as SubmissionORM
from grader_service.orm.base import DeleteState
from grader_service.orm.submission import AutoStatus, FeedbackStatus, ManualStatus
from grader_service.orm.takepart import Scope
from grader_service.server import GraderServer

from .db_util import (
    check_git_repositories,
    check_submission,
    create_all_git_repositories,
    create_user_submission_with_repo,
    insert_assignments,
    insert_student,
    insert_submission,
)


async def submission_test_setup(engine, default_user, l_id: int, a_id: int):
    insert_submission(engine, a_id, default_user.name, default_user.id)
    insert_submission(engine, a_id, default_user.name, default_user.id, with_properties=False)
    # should make no difference
    student = insert_student(engine, "user1", l_id)
    insert_submission(engine, a_id, student.name, student.id)
    insert_submission(engine, a_id, student.name, student.id, with_properties=False)


async def test_get_submissions_lecture_unauthorized(
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 1  # user is student
    a_id = 1
    s_id = 1
    insert_submission(sql_alchemy_engine, a_id, default_user.name, default_user.id)

    check_submission(sql_alchemy_engine, a_id, s_id)

    url = service_base_url + f"lectures/{l_id}/submissions/"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.FORBIDDEN


async def test_get_submissions_lecture_latest(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor of lecture 3
    a_id = 3  # assignment_1 of lecture 3
    a2_id = 4  # assignment_2 of lecture 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    other_user = insert_student(engine, "student1", l_id)

    url = service_base_url + f"lectures/{l_id}/submissions/?filter=latest"

    # the first (older) submission has a higher score than the second (newer) one,
    # so "latest" must return 1 for ubuntu, while "best" would return 5
    insert_submission(engine, a_id, default_user.name, user_id=default_user.id, score=5)
    insert_submission(
        engine, a_id, default_user.name, user_id=default_user.id, with_properties=False, score=1
    )
    insert_submission(engine, a2_id, default_user.name, user_id=default_user.id, score=5)
    insert_submission(engine, a_id, other_user.name, user_id=other_user.id, score=2)
    insert_submission(engine, a2_id, other_user.name, user_id=other_user.id, score=4)

    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    pivot = json.loads(response.body.decode())
    assert pivot == {
        "assignment_1": {"student1": 2, "ubuntu": 1},
        "assignment_2": {"student1": 4, "ubuntu": 5},
    }


async def test_get_submissions_lecture_best(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor of lecture 3
    a_id = 3  # assignment_1 of lecture 3
    a2_id = 4  # assignment_2 of lecture 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    other_user = insert_student(engine, "student1", l_id)

    url = service_base_url + f"lectures/{l_id}/submissions/?filter=best"

    # the older submission has a higher score than the newer one,
    # so "best" must return 3 for ubuntu, while "latest" would return 1
    insert_submission(
        engine,
        a_id,
        default_user.name,
        user_id=default_user.id,
        feedback=FeedbackStatus.GENERATED,
        score=3,
    )
    insert_submission(
        engine, a_id, default_user.name, user_id=default_user.id, with_properties=False, score=1
    )
    insert_submission(engine, a2_id, default_user.name, user_id=default_user.id, score=5)
    insert_submission(engine, a_id, other_user.name, user_id=other_user.id, score=2)
    insert_submission(engine, a2_id, other_user.name, user_id=other_user.id, score=4)

    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    pivot = json.loads(response.body.decode())
    assert pivot == {
        "assignment_1": {"student1": 2, "ubuntu": 3},
        "assignment_2": {"student1": 4, "ubuntu": 5},
    }


@pytest.mark.parametrize(
    "period,expected", [("P0D", 1.0), ("P1D", 0.5), ("P2D", 0.2), ("P3D", 0.1)]
)
def test_calculate_late_submission_scaling(period, expected):
    a = AssignmentORM()
    role = Role()
    role.role = Scope.student
    now = datetime.now(timezone.utc)

    settings = {
        "deadline": now,
        "late_submission": [
            {"period": "P1D", "scaling": 0.5},
            {"period": "P2D", "scaling": 0.2},
            {"period": "P3D", "scaling": 0.1},
        ],
    }
    a.settings = settings

    submission_ts = now - isodate.parse_duration("PT1S") + isodate.parse_duration(period)
    assert (
        SubmissionCreateService.calculate_late_submission_scaling(a, submission_ts, role)
        == expected
    )


def test_calculate_late_submission_scaling_error():
    a = AssignmentORM()
    role = Role()
    role.role = Scope.student
    now = datetime.now(timezone.utc)

    settings = {"deadline": now, "late_submission": [{"period": "P1D", "scaling": 0.5}]}
    a.settings = settings

    submission_ts = now + isodate.parse_duration("P1M")

    with pytest.raises(ConflictError):
        SubmissionCreateService.calculate_late_submission_scaling(a, submission_ts, role)


async def test_get_submissions(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
    default_user,
):
    l_id = 1
    a_id = 1
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/"
    await submission_test_setup(sql_alchemy_engine, default_user, l_id, a_id)
    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    submissions = json.loads(response.body.decode())
    assert isinstance(submissions, list)
    assert len(submissions) == 2

    assert {s["id"] for s in submissions} == {1, 2}
    SubmissionListItemStudentDto.from_dict(submissions[0])
    SubmissionListItemStudentDto.from_dict(submissions[1])


async def test_get_submissions_export_csv(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor of lecture 3
    a_id = 4  # assignment_2 of lecture 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, user_id=default_user.id)
    insert_submission(
        engine, a_id, default_user.name, user_id=default_user.id, with_properties=False
    )
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/export?format=csv"

    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    decoded_content = response.body.decode("utf-8")

    body_csv = csv.reader(decoded_content.splitlines(), delimiter=",")
    submissions = list(body_csv)
    # Delete column description
    submissions.pop(0)

    assert len(submissions) == 2
    assert submissions[0][4] == str(default_user.id)
    assert submissions[1][4] == str(default_user.id)
    assert submissions[0][5] == default_user.name
    assert submissions[1][5] == default_user.name


async def test_get_submissions_format_wrong(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 1  # default user is student
    a_id = 1

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/?format=abc"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.BAD_REQUEST


async def test_get_submissions_filter_wrong(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 1  # default user is student
    a_id = 1

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/?filter=abc"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.BAD_REQUEST


async def test_get_submissions_instructor_version(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3
    a_id = 4
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    other_user = insert_student(engine, "student1", l_id)

    url = (
        service_base_url
        + f"lectures/{l_id}/assignments/{a_id}/submissions/?instructor-version=true"
    )

    insert_submission(engine, a_id, default_user.name, user_id=default_user.id)
    insert_submission(
        engine, a_id, default_user.name, user_id=default_user.id, with_properties=False
    )
    insert_submission(engine, a_id, other_user.name, user_id=other_user.id)
    insert_submission(engine, a_id, other_user.name, user_id=other_user.id, with_properties=False)

    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    submissions: UserSubmissionsListDto = json.loads(response.body.decode())
    assert isinstance(submissions, dict)
    assert submissions["page"] == 1
    assert submissions["total_items"] == 2
    assert len(submissions["users"]) == 2

    user_ids = {user["user"]["id"] for user in submissions["users"]}
    assert user_ids == {default_user.id, other_user.id}
    for user in submissions["users"]:
        assert len(user["submissions"]) == 2
        assert all(isinstance(s, dict) for s in user["submissions"])


async def test_get_submissions_instructor_version_unauthorized(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 1  # default user is student
    a_id = 1
    engine = sql_alchemy_engine

    url = (
        service_base_url
        + f"lectures/{l_id}/assignments/{a_id}/submissions/?instructor-version=true"
    )

    insert_submission(engine, a_id, username=default_user.name, user_id=default_user.id)
    insert_submission(
        engine, a_id, username=default_user.name, user_id=default_user.id, with_properties=False
    )

    check_submission(sql_alchemy_engine, a_id, 1)
    check_submission(sql_alchemy_engine, a_id, 2)

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.FORBIDDEN


async def test_get_submissions_lecture_assignment_missmatch(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    default_roles,
    default_user_login,
):
    l_id = 3
    a_id = 1
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_get_submissions_wrong_assignment_id(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    default_roles,
    default_user_login,
):
    l_id = 1
    a_id = 99
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_get_submissions_deleted(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
    default_user,
):
    l_id = 1
    a_id = 1
    await submission_test_setup(sql_alchemy_engine, default_user, l_id, a_id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1"
    response = await http_server_client.fetch(
        url, method="DELETE", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions"
    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK

    submissions = json.loads(response.body.decode())
    assert isinstance(submissions, list)
    assert len(submissions) == 2  # includes the user's own soft-deleted submission
    # newest-first ordering: submission 2 (not deleted) precedes submission 1 (deleted)
    assert submissions[0]["id"] == 2
    assert submissions[0]["deleted"] is False
    assert submissions[1]["id"] == 1
    assert submissions[1]["deleted"] is True
    SubmissionListItemStudentDto.from_dict(submissions[0])


async def test_get_submissions_admin_deleted(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_admin_login,
    default_user,
    default_admin,
):
    l_id = 1
    a_id = 1
    await submission_test_setup(sql_alchemy_engine, default_admin, l_id, a_id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1"
    response = await http_server_client.fetch(
        url, method="DELETE", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK

    url = (
        service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions?instructor-version=true"
    )
    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK

    submissions: UserSubmissionsListDto = json.loads(response.body.decode())
    assert isinstance(submissions, dict)
    # Admin sees all submissions (including the soft-deleted one) grouped by user.
    assert submissions["total_items"] == 2
    assert len(submissions["users"]) == 2

    user_ids = {user["user"]["id"] for user in submissions["users"]}
    assert user_ids == {default_admin.id, 3}  # debian and the new student "user1"
    for user in submissions["users"]:
        assert len(user["submissions"]) == 2
        assert all(isinstance(s, dict) for s in user["submissions"])


async def test_get_submission(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
    default_user,
):
    l_id = 3  # user has to be instructor
    a_id = 4
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1/"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND

    insert_submission(engine, a_id, default_user.name, default_user.id)

    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    submission_dict = json.loads(response.body.decode())
    SubmissionDetailInstructorDto.from_dict(submission_dict)


async def test_get_submission_assignment_lecture_missmatch(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # user has to be instructor
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)

    a_id = 1  # assignment with a_id 1 is in l_id 1
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1/"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_get_submission_assignment_submission_missmatch(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # user has to be instructor
    a_id = 4
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, default_user.id)

    check_submission(engine, a_id, 1)

    a_id = 1  # this assignment has no submissions
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1/"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_get_submission_wrong_submission(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # user has to be instructor
    a_id = 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, default_user.id)

    check_submission(engine, a_id, 1)

    a_id = 1  # this assignment has no submissions
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/99/"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_get_submission_student_from_another_student(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
    default_admin,
):
    l_id = 1  # user has to be student
    a_id = 1
    s_id = 1
    engine = sql_alchemy_engine
    insert_submission(engine, a_id, default_admin.name, default_admin.id)

    check_submission(engine, a_id, s_id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}/"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_get_submission_admin_from_another_student(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_admin_login,
    default_admin,
):
    l_id = 1  # admin has no role
    a_id = 1
    s_id = 1
    engine = sql_alchemy_engine
    insert_submission(engine, a_id, default_user.name, default_user.id)

    check_submission(engine, a_id, s_id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}/"

    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    submission_dict = json.loads(response.body.decode())
    SubmissionDetailInstructorDto.from_dict(submission_dict)


async def test_get_submission_student_own(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
    default_user,
):
    """A student can view their own submission, mapped to the student list item dto.

    Scores are hidden until feedback is generated, and instructor-only detail
    fields are not exposed.
    """
    l_id = 1  # user has to be student
    a_id = 1
    engine = sql_alchemy_engine
    insert_submission(engine, a_id, default_user.name, default_user.id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1/"

    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    submission_dict = json.loads(response.body.decode())
    SubmissionListItemStudentDto.from_dict(submission_dict)
    assert submission_dict["id"] == 1
    assert submission_dict["deleted"] is False
    # scores are hidden before feedback is generated
    assert "grading_score" not in submission_dict
    assert "score" not in submission_dict
    # the student dto does not expose instructor-only detail fields
    assert "auto_status" not in submission_dict
    assert "user_display_name" not in submission_dict


async def test_put_submission(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # user has to be instructor
    a_id = 4
    s_id = 1

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}/"

    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, default_user.id)

    pre_submission = Submission(
        id=-1,
        user_id=default_user.id,
        submitted_at=None,
        commit_hash=secrets.token_hex(20),
        auto_status=AutoStatus.AUTOMATICALLY_GRADED,
        manual_status=ManualStatus.MANUALLY_GRADED,
        feedback_status=FeedbackStatus.NOT_GENERATED,
    )
    response = await http_server_client.fetch(
        url,
        method="PUT",
        headers={"Authorization": f"Token {default_token}"},
        body=json.dumps(pre_submission.to_dict()),
    )
    assert response.code == HTTPStatus.OK
    submission_dict = json.loads(response.body.decode())
    submission = Submission.from_dict(submission_dict)
    assert submission.id == s_id
    assert submission.auto_status == pre_submission.auto_status
    assert submission.manual_status == pre_submission.manual_status
    assert submission.commit_hash != pre_submission.commit_hash  # commit hash cannot be changed
    assert submission.feedback_status == FeedbackStatus.NOT_GENERATED
    # assert submission.submitted_at.strftime("%Y-%m-%dT%H:%M:%S.%f")[0:-3]  == pre_submission.submitted_at
    assert submission.score is None


async def test_put_submission_lecture_assignment_missmatch(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3
    a_id = 1
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1"

    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, default_user.id)

    now = datetime.now(timezone.utc).isoformat("T", "milliseconds")
    pre_submission = Submission(
        id=-1,
        user_id=default_user.id,
        submitted_at=now,
        commit_hash=secrets.token_hex(20),
        auto_status=AutoStatus.AUTOMATICALLY_GRADED,
        manual_status=ManualStatus.MANUALLY_GRADED,
        feedback_status=FeedbackStatus.NOT_GENERATED,
    )
    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url,
            method="PUT",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps(pre_submission.to_dict()),
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_put_submission_assignment_submission_missmatch(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # user has to be instructor
    a_id = 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, default_user.id)

    a_id = 1  # this assignment has no submissions
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1/"

    now = datetime.now(timezone.utc).isoformat("T", "milliseconds")
    pre_submission = Submission(
        id=-1,
        user_id=default_user.id,
        submitted_at=now,
        commit_hash=secrets.token_hex(20),
        auto_status=AutoStatus.AUTOMATICALLY_GRADED,
        manual_status=ManualStatus.MANUALLY_GRADED,
        feedback_status=FeedbackStatus.NOT_GENERATED,
    )
    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url,
            method="PUT",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps(pre_submission.to_dict()),
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_put_submission_wrong_submission(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # user has to be instructor
    a_id = 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, default_user.id)

    a_id = 1  # this assignment has no submissions
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/99/"

    now = datetime.now(timezone.utc).isoformat("T", "milliseconds")
    pre_submission = Submission(
        id=-1,
        user_id=default_user.id,
        submitted_at=now,
        commit_hash=secrets.token_hex(20),
        auto_status=AutoStatus.AUTOMATICALLY_GRADED,
        manual_status=ManualStatus.MANUALLY_GRADED,
        feedback_status=FeedbackStatus.NOT_GENERATED,
    )
    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url,
            method="PUT",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps(pre_submission.to_dict()),
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_delete_own_submission_by_student(
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 1  # default user is student
    a_id = 1
    insert_submission(sql_alchemy_engine, a_id, default_user.name)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1/"
    response = await http_server_client.fetch(
        url, method="DELETE", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND

    session = sessionmaker(sql_alchemy_engine)()
    submission = session.get(SubmissionORM, 1)
    assert submission.deleted == DeleteState.deleted


async def test_delete_submission(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    default_roles,
    default_user_login,
    sql_alchemy_engine,
    default_user,
):
    l_id = 1  # default user is student
    a_id = 1
    s_id = 1

    insert_submission(sql_alchemy_engine, a_id, default_user.name, default_user.id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}"

    response = await http_server_client.fetch(
        url, method="DELETE", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK

    check_submission(sql_alchemy_engine, a_id, s_id)

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_delete_submission_deleted_submission(
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 1  # default user is student
    a_id = 1
    s_id = 1

    insert_submission(sql_alchemy_engine, a_id, default_user.name, default_user.id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}"

    response = await http_server_client.fetch(
        url, method="DELETE", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK

    check_submission(sql_alchemy_engine, a_id, s_id)

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="DELETE", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_delete_submission_not_found(
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 1  # default user is student
    a_id = 1
    s_id = 999

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}"

    check_submission(sql_alchemy_engine, a_id, s_id, should_exist=False)

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="DELETE", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_delete_submission_student_from_another_student(
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 1  # default user is student
    a_id = 1
    s_id = 1

    # The submission does NOT belong to the default user:
    student = insert_student(sql_alchemy_engine, "other_student", l_id)
    insert_submission(sql_alchemy_engine, a_id, "other_student", student.id)
    check_submission(sql_alchemy_engine, a_id, s_id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}"
    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="DELETE", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_delete_submission_admin_from_another_student(
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_admin_login,
):
    l_id = 1  # admin has no role
    a_id = 1
    s_id = 1

    # The submission does NOT belong to the admin:
    insert_submission(sql_alchemy_engine, a_id, default_user.name, default_user.id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}"
    response = await http_server_client.fetch(
        url, method="DELETE", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK

    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    submission_dict = json.loads(response.body.decode())
    Submission.from_dict(submission_dict)

    session: Session = sessionmaker(sql_alchemy_engine)()
    submission = session.query(SubmissionORM).filter(SubmissionORM.id == s_id).first()
    assert submission.deleted == DeleteState.deleted


async def test_delete_submission_with_feedback(
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 1  # default user is student
    a_id = 1
    s_id = 1

    insert_submission(
        sql_alchemy_engine, a_id, default_user.name, feedback=FeedbackStatus.GENERATED
    )
    check_submission(sql_alchemy_engine, a_id, s_id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}"
    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="DELETE", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.FORBIDDEN
    assert e.message == "Only submissions without feedback can be deleted."


async def test_delete_submission_after_deadline(
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 1  # default user is student
    a_id = 1
    s_id = 1

    session = sessionmaker(sql_alchemy_engine)()
    assign = session.get(AssignmentORM, 1)
    assign.settings = {"deadline": datetime(1999, 6, 6, tzinfo=timezone.utc)}
    session.commit()
    session.flush()

    insert_submission(sql_alchemy_engine, a_id, default_user.name)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}"
    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="DELETE", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.FORBIDDEN
    assert e.message == "Submission can't be deleted, due date of assigment has passed."


async def test_delete_submission_hard(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    default_roles,
    default_admin_login,
    sql_alchemy_engine,
    default_user,
):
    l_id = 1  # admin has no role
    a_id = 1
    s_id = 1

    insert_submission(
        sql_alchemy_engine,
        a_id,
        default_user.name,
        default_user.id,
        with_properties=True,
        with_logs=True,
    )

    session: Session = sessionmaker(sql_alchemy_engine)()
    submissions = session.query(SubmissionORM).filter(SubmissionORM.id == s_id).all()
    assert len(submissions) == 1
    submission_properties = (
        session.query(SubmissionProperties).filter(SubmissionProperties.sub_id == s_id).all()
    )
    assert len(submission_properties) == 1
    submission_logs = session.query(SubmissionLogs).filter(SubmissionLogs.sub_id == s_id).all()
    assert len(submission_logs) == 1

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}"

    response = await http_server_client.fetch(
        url + "?hard_delete=true",
        method="DELETE",
        headers={"Authorization": f"Token {default_token}"},
    )
    assert response.code == HTTPStatus.OK

    check_submission(sql_alchemy_engine, a_id, s_id, should_exist=False)

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND

    submissions = session.query(SubmissionORM).filter(SubmissionORM.id == s_id).all()
    assert len(submissions) == 0
    submission_properties = (
        session.query(SubmissionProperties).filter(SubmissionProperties.sub_id == s_id).all()
    )
    assert len(submission_properties) == 0
    submission_logs = session.query(SubmissionLogs).filter(SubmissionLogs.sub_id == s_id).all()
    assert len(submission_logs) == 0


async def test_delete_submission_hard_unauthorized(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    default_roles,
    default_user_login,
    sql_alchemy_engine,
    default_user,
):
    l_id = 1  # default user is student
    a_id = 1
    s_id = 1

    insert_submission(
        sql_alchemy_engine,
        a_id,
        default_user.name,
        default_user.id,
        with_properties=True,
        with_logs=True,
    )

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url + "?hard_delete=true",
            method="DELETE",
            headers={"Authorization": f"Token {default_token}"},
        )
    e = exc_info.value
    assert e.code == HTTPStatus.FORBIDDEN


async def test_delete_submission_hard_with_files(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    default_roles,
    default_admin_login,
    sql_alchemy_engine,
    default_user,
):
    l_id = 1  # admin has no role
    l_code = "21wle1"
    a_id = 1
    s_id = 1

    insert_submission(sql_alchemy_engine, a_id, default_user.name, default_user.id)
    create_all_git_repositories(app, default_user, l_code, a_id, s_id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}"

    response = await http_server_client.fetch(
        url + "?hard_delete=true",
        method="DELETE",
        headers={"Authorization": f"Token {default_token}"},
    )
    assert response.code == HTTPStatus.OK

    check_submission(sql_alchemy_engine, a_id, s_id, should_exist=False)

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND

    check_git_repositories(
        app, default_user, l_code, a_id, s_id, True, True, True, False, False, False, False
    )


async def test_post_submission_by_student(
    app,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
    tmp_path,
):
    l_id = 1  # default user is student
    a_id = 1

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/"

    with (
        patch("subprocess.run"),
        patch.object(GitFileService, "validate_submission_exists", return_value=None),
        patch("grader_service.autograding.celery.tasks.CeleryApp", autospec=True),
        patch(
            "grader_service.services.submissions_service.create.chain", autospec=True
        ) as mock_chain,
    ):
        resp = await http_server_client.fetch(
            url,
            method="POST",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps({"commit_hash": secrets.token_hex(20)}),
        )

    assert resp.code == HTTPStatus.ACCEPTED
    mock_chain.assert_called_once()


async def test_post_submission_by_instructor(
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    tmp_path,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor
    a_id = 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    student_username = "e.noether"
    insert_student(engine, student_username, l_id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/"

    with (
        patch("subprocess.run"),
        patch.object(GitFileService, "validate_submission_exists", return_value=None),
        patch(
            "grader_service.services.submissions_service.create.chain", autospec=True
        ) as mock_chain,
    ):
        response = await http_server_client.fetch(
            url,
            method="POST",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps(
                {"commit_hash": INSTRUCTOR_SUBMISSION_HASH, "username": student_username}
            ),
        )

    assert response.code == HTTPStatus.CREATED
    # When an instructor creates a submission, it should not be automatically graded
    mock_chain.assert_not_called()
    submission_dict = json.loads(response.body.decode())
    created_submission = SubmissionDetailInstructorDto.from_dict(submission_dict)

    assert created_submission.user_display_name == student_username
    assert created_submission.auto_status == AutoStatus.NOT_GRADED


async def test_post_submission_artifact_not_found(
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 1  # default user is student
    a_id = 1

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url,
            method="POST",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps({"commit_hash": secrets.token_hex(20)}),
        )
    e = exc_info.value
    assert e.code == HTTPStatus.UNPROCESSABLE_ENTITY
    message = json.loads(e.response.body.decode())["message"]
    assert message == "User artifact not found"


async def test_post_submission_commit_hash_not_found(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor
    a_id = 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, default_user.id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/"

    pre_submission = {"value": "10"}
    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url,
            method="POST",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps(pre_submission),
        )
    e = exc_info.value
    assert e.code == HTTPStatus.BAD_REQUEST
    message = json.loads(e.response.body.decode())["message"]
    assert message == "Commit hash not found in body"


async def test_post_submission_max_submissions_assignment(
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_sessionmaker,
    default_roles,
    default_user_login,
    tmp_path,
):
    l_id = 1  # default user is student
    a_id = 3
    session = sql_alchemy_sessionmaker()

    # Set-up: Create an assignment with max_submissions = 1
    assignment_orm = AssignmentORM(
        name="pytest", lectid=l_id, points=20, status="released", deleted=DeleteState.active
    )
    assignment_orm.settings = AssignmentSettings(
        deadline=datetime.now(tz=timezone.utc) + timedelta(weeks=2),
        max_submissions=1,
        grading_method="manual",
    )
    assignment_orm.properties = json.dumps({"notebooks": {}})
    session.add(assignment_orm)
    session.commit()
    assert assignment_orm.id == 3

    # Post one submission to exhaust the submissions limit
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/"
    post_body = {"commit_hash": secrets.token_hex(20)}

    with (
        patch("subprocess.run"),
        patch.object(GitFileService, "validate_submission_exists", return_value=None),
    ):
        response = await http_server_client.fetch(
            url,
            method="POST",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps(post_body),
        )
    assert response.code == HTTPStatus.CREATED

    # Posting another submission should fail
    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url,
            method="POST",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps(post_body),
        )

    e = exc_info.value
    assert e.code == HTTPStatus.CONFLICT


async def test_post_submission_no_assignment_properties(
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    tmp_path,
    default_roles,
    default_user_login,
    sql_alchemy_sessionmaker,
):
    l_id = 1
    a_id = 1

    session = sql_alchemy_sessionmaker()
    assignment = session.query(AssignmentORM).filter_by(id=a_id).first()
    assignment.properties = None
    session.commit()

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/"
    with (
        patch("subprocess.run"),
        patch.object(GitFileService, "validate_submission_exists", return_value=None),
        pytest.raises(HTTPClientError) as exc_info,
    ):
        await http_server_client.fetch(
            url,
            method="POST",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps({"commit_hash": secrets.token_hex(20)}),
        )
    e = exc_info.value
    assert e.code == 500


async def test_submission_properties(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor
    a_id = 4

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1/properties"

    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, default_user.id)

    prop = {"notebooks": {}}
    put_response = await http_server_client.fetch(
        url,
        method="PUT",
        headers={"Authorization": f"Token {default_token}"},
        body=json.dumps(prop),
    )
    assert put_response.code == HTTPStatus.OK
    get_response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert get_response.code == HTTPStatus.OK
    assignment_props = json.loads(get_response.body.decode())
    assert assignment_props == prop


async def test_submission_properties_student(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
    sql_alchemy_sessionmaker,
):
    l_id = 1
    a_id = 3
    s_id = 1

    props = {
        "_type": "GradeBookModel",
        "extra_files": [],
        "schema_version": "1",
        "notebooks": {
            "notebook1": {
                "_type": "Notebook",
                "id": "notebook1",
                "name": "Notebook 1",
                "flagged": False,
                "kernelspec": "python3",
                "grade_cells_dict": {},
                "solution_cells_dict": {},
                "task_cells_dict": {},
                "source_cells_dict": {
                    "cell-1e1d884e2e83e97f": {
                        "_type": "SourceCell",
                        "cell_type": "code",
                        "checksum": "6453ffdd62ea1a1eabcf95616174dd88",
                        "id": None,
                        "locked": True,
                        "name": "cell-1e1d884e2e83e97f",
                        "notebook_id": None,
                        "source": "assert sum_numbers(1) == 1\nassert sum_numbers(2) == 3\nassert sum_numbers(5) == 15",
                    }
                },
                "grades_dict": {},
                "comments_dict": {},
            }
        },
    }

    assignment = AssignmentORM(
        id=a_id,
        lectid=l_id,
        name="assignment",
        points=10,
        status="released",
        deleted=DeleteState.active,
    )
    with sql_alchemy_sessionmaker() as session:
        session.add(assignment)
        session.commit()

    insert_submission(sql_alchemy_engine, a_id, default_user.name, default_user.id)

    with sql_alchemy_sessionmaker() as session:
        submission = session.query(SubmissionORM).filter_by(id=s_id).first()
        submission.properties.properties = json.dumps(props)
        session.commit()

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}/properties"

    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    response_data = json.loads(response.body.decode())
    assert response_data == {
        "_type": "GradeBookModel",
        "extra_files": [],
        "schema_version": "1",
        "notebooks": {
            "notebook1": {
                "_type": "Notebook",
                "id": "notebook1",
                "name": "Notebook 1",
                "flagged": False,
                "kernelspec": "python3",
                "grade_cells_dict": {},
                "solution_cells_dict": {},
                "task_cells_dict": {},
                "source_cells_dict": {},
                "grades_dict": {},
                "comments_dict": {},
            }
        },
    }


async def test_submission_properties_student_other_students_submission(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
    sql_alchemy_sessionmaker,
):
    l_id = 1  # default user is a student
    a_id = 3
    s_id = 1

    assignment = AssignmentORM(
        id=a_id,
        lectid=l_id,
        name="assignment",
        points=10,
        status="released",
        deleted=DeleteState.active,
    )
    with sql_alchemy_sessionmaker() as session:
        session.add(assignment)
        session.commit()

    # the submission belongs to a different student than the requesting (default) user
    student = insert_student(sql_alchemy_engine, "student1", l_id)
    insert_submission(sql_alchemy_engine, a_id, student.name, student.id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{s_id}/properties"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND
    assert e.message == f"Submission with id {s_id} was not found"


async def test_submission_properties_not_correct(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor
    a_id = 4

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1/properties"

    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, default_user.id)

    prop = "{}"
    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url,
            method="PUT",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps(prop),
        )
    e = exc_info.value
    assert e.code == HTTPStatus.BAD_REQUEST
    assert e.message == "Cannot parse properties file!"


async def test_submission_properties_lecture_assignment_missmatch(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3
    a_id = 1
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, default_user.id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1/properties"

    prop = {"test": "property", "value": 2, "bool": True, "null": None}

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url,
            method="PUT",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps(prop),
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_submission_properties_assignment_submission_missmatch(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # user has to be instructor
    a_id = 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, default_user.id)

    a_id = 1  # this assignment has no submissions
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1/properties"

    prop = {"test": "property", "value": 2, "bool": True, "null": None}

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url,
            method="PUT",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps(prop),
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_submission_properties_wrong_submission(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # user has to be instructor
    a_id = 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, default_user.id)

    a_id = 1  # this assignment has no submissions
    sub_id = 1  # this submission belongs to another assignment
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{sub_id}/properties"

    prop = {"test": "property", "value": 2, "bool": True, "null": None}

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url,
            method="PUT",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps(prop),
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND
    assert e.message == "Assignment 1 does not exist for lecture 3"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND
    assert e.message == "Assignment 1 does not exist for lecture 3"


async def test_submission_properties_not_found(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # user has to be instructor
    a_id = 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    insert_submission(engine, a_id, default_user.name, default_user.id, with_properties=False)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1/properties"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND
    assert e.message == "Properties of submission were not found"


async def test_submission_create_edit_artifact(
    app,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    """Create or reset an edit artifact (there is no difference) - SubmissionEditHandler.put()"""
    l_id = 3  # default user has to be instructor
    l_code = "22wle1"  # the code of the lecture with id=3
    a_id = 3

    files_base = Path(app.grader_service_dir) / "git"

    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    student_username = "e.noether"
    student = insert_student(engine, student_username, l_id)
    # Create a student submission and a user artifact
    submission = create_user_submission_with_repo(engine, files_base, student, a_id, l_code)
    commit_hash = submission.commit_hash

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{submission.id}/edit"

    resp = await http_server_client.fetch(
        url, method="PUT", headers={"Authorization": f"Token {default_token}"}, body=json.dumps({})
    )

    assert resp.code == HTTPStatus.OK
    submission_dict = json.loads(resp.body.decode())
    assert submission_dict["edited"] is True
    assert submission_dict["commit_hash"] == commit_hash
    assert submission_dict["user_display_name"] == student_username
    assert (
        files_base / l_code / str(a_id) / str(ArtifactType.EDIT) / str(submission_dict["id"])
    ).exists()


async def test_submission_cannot_edit_submission_created_by_instructor(
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
    tmp_path,
):
    l_id = 3  # default user has to be instructor
    a_id = 3

    # Set-up: As the instructor, create a new submission for a student
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    student_username = "e.noether"
    insert_student(engine, student_username, l_id)

    post_url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/"

    with (
        patch("subprocess.run"),
        patch.object(GitFileService, "validate_submission_exists", return_value=None),
        patch("grader_service.services.submissions_service.create.chain", autospec=True),
    ):
        response = await http_server_client.fetch(
            post_url,
            method="POST",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps(
                {"commit_hash": INSTRUCTOR_SUBMISSION_HASH, "username": student_username}
            ),
        )
    assert response.code == HTTPStatus.CREATED

    # Try to edit the submission created by the instructor - this should fail
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/1/edit"

    with pytest.raises(
        HTTPClientError,
        match="This artifact cannot be edited or reset, because it was created by instructor",
    ) as exc_info:
        await http_server_client.fetch(
            url,
            method="PUT",
            headers={"Authorization": f"Token {default_token}"},
            body=json.dumps({}),
        )
    e = exc_info.value
    assert e.code == HTTPStatus.BAD_REQUEST


async def test_get_submissions_username(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
    default_user,
    default_admin,
):
    a_id = 1
    url = service_base_url + f"users/{default_user.name}/submissions"

    insert_submission(sql_alchemy_engine, a_id, default_user.name, default_user.id)
    insert_submission(sql_alchemy_engine, a_id, default_admin.name, default_admin.id)

    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    submissions = json.loads(response.body.decode())
    assert isinstance(submissions, list)
    assert len(submissions) == 1
    assert submissions[0]["user_id"] == default_user.id
    Submission.from_dict(submissions[0])


async def test_get_submissions_username_student_from_another_student(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
    default_user,
    default_admin,
):
    a_id = 1
    url = service_base_url + f"users/{default_admin.name}/submissions"

    insert_submission(sql_alchemy_engine, a_id, default_user.name, default_user.id)
    insert_submission(sql_alchemy_engine, a_id, default_admin.name, default_admin.id)

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.FORBIDDEN


async def test_get_submissions_username_admin_from_another_student(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_admin_login,
    default_user,
    default_admin,
):
    a_id = 1
    url = service_base_url + f"users/{default_user.name}/submissions"

    insert_submission(sql_alchemy_engine, a_id, default_user.name, default_user.id)
    insert_submission(sql_alchemy_engine, a_id, default_admin.name, default_admin.id)

    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    submissions = json.loads(response.body.decode())
    assert isinstance(submissions, list)
    assert len(submissions) == 1
    assert submissions[0]["user_id"] == default_user.id
    Submission.from_dict(submissions[0])


async def test_get_submissions_username_admin_user_not_found(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_admin_login,
    default_user,
    default_admin,
):
    a_id = 1
    username = "windows"
    url = service_base_url + f"users/{username}/submissions"

    insert_submission(sql_alchemy_engine, a_id, default_user.name, default_user.id)
    insert_submission(sql_alchemy_engine, a_id, default_admin.name, default_admin.id)

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_get_submissions_username_format_csv(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 1
    a_id = 1
    url = service_base_url + f"users/{default_user.name}/submissions?format=csv"
    await submission_test_setup(sql_alchemy_engine, default_user, l_id, a_id)

    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    decoded_content = response.body.decode("utf-8")

    body_csv = csv.reader(decoded_content.splitlines(), delimiter=",")
    submissions = list(body_csv)
    # Delete column description
    submissions.pop(0)

    assert len(submissions) == 2
    assert submissions[0][4] == str(default_user.id)
    assert submissions[1][4] == str(default_user.id)
    assert submissions[0][5] == default_user.name
    assert submissions[1][5] == default_user.name


async def test_get_submissions_username_format_wrong(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_token,
    default_roles,
    default_user_login,
    default_user,
):
    url = service_base_url + f"users/{default_user.name}/submissions?format=abc"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.BAD_REQUEST


async def test_get_submissions_username_filter_wrong(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    default_roles,
    default_user_login,
):
    url = service_base_url + f"users/{default_user.name}/submissions?filter=abc"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.BAD_REQUEST


async def test_get_submission_logs(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor
    a_id = 4
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    submission = insert_submission(engine, a_id, default_user.name, default_user.id, with_logs=True)

    session = sessionmaker(engine)()
    logs_row = session.get(SubmissionLogs, submission.id)
    logs_row.logs = "Grading logs"
    session.commit()
    session.close()

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{submission.id}/logs"
    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    assert json.loads(response.body.decode()) == "Grading logs"


async def test_get_submission_logs_returns_null_when_not_populated(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor
    a_id = 4
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    submission = insert_submission(engine, a_id, default_user.name, default_user.id, with_logs=True)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{submission.id}/logs"
    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    assert json.loads(response.body.decode()) is None


async def test_get_submission_logs_not_found_when_no_logs_row(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor
    a_id = 4
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    submission = insert_submission(
        engine, a_id, default_user.name, default_user.id, with_properties=False, with_logs=False
    )

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{submission.id}/logs"
    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND
    assert e.message == "Logs of submission were not found"


async def test_get_submission_logs_submission_in_other_lecture_assignment(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor
    a_id = 3  # an assignment in lecture 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)

    # This submission belongs to assignment 1 (lecture 1), not to lecture 3.
    submission = insert_submission(engine, 1, default_user.name, default_user.id, with_logs=True)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{submission.id}/logs"
    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


async def test_get_submission_logs_admin(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_admin_login,
):
    l_id = 1  # admin authorizes via Scope.admin regardless of the lecture
    a_id = 1
    engine = sql_alchemy_engine
    submission = insert_submission(engine, a_id, default_user.name, default_user.id, with_logs=True)

    session = sessionmaker(engine)()
    logs_row = session.get(SubmissionLogs, submission.id)
    logs_row.logs = "Admin logs"
    session.commit()
    session.close()

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{submission.id}/logs"
    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    assert json.loads(response.body.decode()) == "Admin logs"


async def test_get_submission_logs_admin_soft_deleted(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_admin_login,
):
    l_id = 1  # admin authorizes via Scope.admin regardless of the lecture
    a_id = 1
    engine = sql_alchemy_engine
    submission = insert_submission(engine, a_id, default_user.name, default_user.id, with_logs=True)

    session = sessionmaker(engine)()
    sub = session.get(SubmissionORM, submission.id)
    sub.deleted = DeleteState.deleted
    logs_row = session.get(SubmissionLogs, submission.id)
    logs_row.logs = "Admin logs for deleted submission"
    session.commit()
    session.close()

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{submission.id}/logs"
    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    assert json.loads(response.body.decode()) == "Admin logs for deleted submission"


async def test_get_submission_logs_soft_deleted_hidden_for_non_admin(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor
    a_id = 4
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    submission = insert_submission(engine, a_id, default_user.name, default_user.id, with_logs=True)

    session = sessionmaker(engine)()
    sub = session.get(SubmissionORM, submission.id)
    sub.deleted = DeleteState.deleted
    logs_row = session.get(SubmissionLogs, submission.id)
    logs_row.logs = "hidden logs"
    session.commit()
    session.close()

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/{submission.id}/logs"
    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND


# -- LTI sync --------------------------------------------------------------


async def test_put_submissions_lti_assignment_missing(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor of lecture 3
    a_id = 1  # assignment 1 belongs to lecture 1, not lecture 3
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/lti"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="PUT", headers={"Authorization": f"Token {default_token}"}, body="{}"
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND
    assert e.message == "Assignment 1 does not exist for lecture 3"


async def test_put_submissions_lti_plugin_not_loaded(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor of lecture 3
    a_id = 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/lti"

    with patch.object(app.plugin_manager, "get", return_value=None):
        with pytest.raises(HTTPClientError) as exc_info:
            await http_server_client.fetch(
                url, method="PUT", headers={"Authorization": f"Token {default_token}"}, body="{}"
            )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND
    assert e.message == "LTI plugin not loaded"


async def test_put_submissions_lti_plugin_disabled(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor of lecture 3
    a_id = 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)

    mock_plugin = MagicMock()
    mock_plugin.check_if_lti_enabled.return_value = False

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/lti"

    with patch.object(app.plugin_manager, "get", return_value=mock_plugin):
        with pytest.raises(HTTPClientError) as exc_info:
            await http_server_client.fetch(
                url, method="PUT", headers={"Authorization": f"Token {default_token}"}, body="{}"
            )
    e = exc_info.value
    assert e.code == HTTPStatus.FORBIDDEN
    assert e.message == "LTI plugin is not enabled by administrator."


async def test_put_submissions_lti_success(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor of lecture 3
    a_id = 3
    engine = sql_alchemy_engine
    insert_assignments(engine, l_id)
    submission = insert_submission(
        engine, a_id, default_user.name, default_user.id, feedback=FeedbackStatus.GENERATED
    )

    mock_plugin = MagicMock()
    mock_plugin.check_if_lti_enabled.return_value = True
    mock_plugin.start = AsyncMock(return_value={"synced_platforms": []})

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/lti"

    with patch.object(app.plugin_manager, "get", return_value=mock_plugin):
        response = await http_server_client.fetch(
            url, method="PUT", headers={"Authorization": f"Token {default_token}"}, body="{}"
        )

    assert response.code == HTTPStatus.OK
    assert json.loads(response.body.decode()) == {"synced_platforms": []}

    check_call = mock_plugin.check_if_lti_enabled.call_args
    lecture_model, assignment_model, submissions_model = check_call.args
    assert lecture_model["id"] == l_id
    assert assignment_model["id"] == a_id
    assert [s["id"] for s in submissions_model] == [submission.id]
    assert check_call.kwargs["feedback_sync"] is False

    start_call = mock_plugin.start.await_args
    assert start_call.args == (lecture_model, assignment_model, submissions_model)


# -- submission count ------------------------------------------------------


async def test_get_submission_count_student_own(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 1  # default user is a student in lecture 1
    a_id = 1
    engine = sql_alchemy_engine
    insert_submission(engine, a_id, default_user.name, default_user.id)
    insert_submission(engine, a_id, default_user.name, default_user.id, with_properties=False)

    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/count"
    response = await http_server_client.fetch(
        url, method="GET", headers={"Authorization": f"Token {default_token}"}
    )
    assert response.code == HTTPStatus.OK
    assert json.loads(response.body.decode()) == {"submission_count": 2}


async def test_get_submission_count_lecture_assignment_missmatch(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 3  # default user is instructor in lecture 3
    a_id = 1  # assignment 1 belongs to lecture 1, not lecture 3
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/count"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.NOT_FOUND
    assert e.message == "Assignment 1 does not exist for lecture 3"


async def test_get_submission_count_no_role(
    app: GraderServer,
    service_base_url,
    http_server_client,
    default_user,
    default_token,
    sql_alchemy_engine,
    default_roles,
    default_user_login,
):
    l_id = 4  # default user (ubuntu) has no role in lecture 4
    a_id = 1
    url = service_base_url + f"lectures/{l_id}/assignments/{a_id}/submissions/count"

    with pytest.raises(HTTPClientError) as exc_info:
        await http_server_client.fetch(
            url, method="GET", headers={"Authorization": f"Token {default_token}"}
        )
    e = exc_info.value
    assert e.code == HTTPStatus.FORBIDDEN
