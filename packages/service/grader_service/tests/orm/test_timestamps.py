"""Regression tests: ORM timestamps must be evaluated per row, not once at import time."""

from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest

from grader_service.orm.api_token import APIToken
from grader_service.orm.lecture import Lecture
from grader_service.orm.user import User
from grader_service.tests.handlers.db_util import insert_submission

FAKE_NOW = datetime(2030, 1, 2, 3, 4, 5, tzinfo=timezone.utc)


@pytest.fixture
def frozen_now():
    """Make `grader_service.utils.utcnow` return FAKE_NOW."""
    with patch("grader_service.utils.datetime") as mock_dt:
        mock_dt.now.return_value = FAKE_NOW
        yield FAKE_NOW


def _naive(dt: datetime) -> datetime:
    # SQLite drops tzinfo on round trip
    return dt.replace(tzinfo=None)


def test_lecture_timestamps_use_current_time(sql_alchemy_sessionmaker, frozen_now):
    session = sql_alchemy_sessionmaker()
    lecture = Lecture(name="ts", code="ts", state="active", deleted="active")
    session.add(lecture)
    session.commit()
    session.refresh(lecture)

    assert _naive(lecture.created_at) == _naive(frozen_now)
    assert _naive(lecture.updated_at) == _naive(frozen_now)


def test_lecture_updated_at_changes_on_update(sql_alchemy_sessionmaker):
    session = sql_alchemy_sessionmaker()
    lecture = session.get(Lecture, 1)
    later = FAKE_NOW + timedelta(days=1)
    with patch("grader_service.utils.datetime") as mock_dt:
        mock_dt.now.return_value = later
        lecture.name = "renamed"
        session.commit()
    session.refresh(lecture)

    assert _naive(lecture.updated_at) == _naive(later)


def test_submission_updated_at_uses_current_time(sql_alchemy_sessionmaker, frozen_now):
    session = sql_alchemy_sessionmaker()
    submission = insert_submission(session)
    session.refresh(submission)

    assert _naive(submission.updated_at) == _naive(frozen_now)


def test_api_token_expiry_relative_to_current_time(sql_alchemy_sessionmaker, frozen_now):
    session = sql_alchemy_sessionmaker()
    user = session.query(User).filter_by(name="ubuntu").one()
    token = APIToken.new(user=user, expires_in=60, return_orm=True)
    session.refresh(token)

    assert _naive(token.created) == _naive(frozen_now)
    assert _naive(token.expires_at) == _naive(frozen_now + timedelta(seconds=60))


def test_api_token_lookup_rejects_expired_token(sql_alchemy_sessionmaker):
    session = sql_alchemy_sessionmaker()
    user = session.query(User).filter_by(name="ubuntu").one()
    token = APIToken.new(user=user, expires_in=60)

    assert APIToken.find(session, token) is not None

    with patch("grader_service.utils.datetime") as mock_dt:
        mock_dt.now.return_value = datetime.now(timezone.utc) + timedelta(minutes=5)
        assert APIToken.find(session, token) is None
