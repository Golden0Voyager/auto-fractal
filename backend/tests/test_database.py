"""Direct database query tests for list_pending_*_jobs functions."""

from pathlib import Path

import pytest
from database import (
    create_animation_job,
    create_render_job,
    init_database,
    list_pending_animation_jobs,
    list_pending_render_jobs,
    update_animation_job,
    update_render_job,
)
from sqlalchemy.orm import Session


def _make_render_params() -> dict:
    return {
        "family": "clifford",
        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        "output_recipe": {"iterations": 1_000, "width": 64, "height": 64},
    }


def _make_animation_params() -> dict:
    return {
        "family": "clifford",
        "timeline": {
            "duration": 0.2,
            "fps": 5,
            "keyframes": [
                {
                    "time": 0.0,
                    "params": {
                        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
                        "view": {},
                        "color": {},
                    },
                    "easing": "linear",
                },
            ],
        },
        "view": {},
        "output_recipe": {"iterations": 1_000, "width": 64, "height": 64},
        "color": {"palette": "inferno", "blend_mode": "normal"},
        "total_frames": 10,
    }


@pytest.fixture
def session(tmp_path: Path) -> Session:
    """Create a fresh SQLite database and return a session."""
    db_path = str(tmp_path / "test.db")
    init_database(db_path)
    from database import _SessionLocal

    sess = _SessionLocal()
    yield sess
    sess.close()


class TestListPendingRenderJobs:
    """Direct DB query tests for list_pending_render_jobs."""

    def test_excludes_done_jobs(self, session: Session) -> None:
        """Done jobs should be excluded from pending results."""
        j1 = create_render_job(session, _make_render_params())
        j2 = create_render_job(session, _make_render_params())

        update_render_job(session, j1.id, status="done", output_path="/tmp/a.tiff")
        # j2 stays queued

        result = list_pending_render_jobs(session)
        ids = {r.id for r in result}
        assert j1.id not in ids, "done job should be excluded"
        assert j2.id in ids, "queued job should be included"

    def test_excludes_cancelled_jobs(self, session: Session) -> None:
        """Cancelled jobs should be excluded from pending results."""
        j1 = create_render_job(session, _make_render_params())
        j2 = create_render_job(session, _make_render_params())

        update_render_job(session, j1.id, status="cancelled")
        # j2 stays queued

        result = list_pending_render_jobs(session)
        ids = {r.id for r in result}
        assert j1.id not in ids, "cancelled job should be excluded"
        assert j2.id in ids, "queued job should be included"

    def test_includes_queued_jobs(self, session: Session) -> None:
        """Queued jobs should appear in pending results."""
        j1 = create_render_job(session, _make_render_params())
        j2 = create_render_job(session, _make_render_params())

        result = list_pending_render_jobs(session)
        ids = {r.id for r in result}
        assert j1.id in ids
        assert j2.id in ids
        assert len(result) == 2

    def test_includes_running_jobs(self, session: Session) -> None:
        """Running jobs should appear in pending results."""
        j1 = create_render_job(session, _make_render_params())
        update_render_job(session, j1.id, status="running")

        result = list_pending_render_jobs(session)
        ids = {r.id for r in result}
        assert j1.id in ids

    def test_includes_failed_jobs(self, session: Session) -> None:
        """Failed jobs should appear in pending results."""
        j1 = create_render_job(session, _make_render_params())
        update_render_job(session, j1.id, status="failed", error_message="boom")

        result = list_pending_render_jobs(session)
        ids = {r.id for r in result}
        assert j1.id in ids

    def test_mixed_statuses(self, session: Session) -> None:
        """Only queued/running/failed jobs returned; done/cancelled excluded."""
        j_q = create_render_job(session, _make_render_params())
        j_r = create_render_job(session, _make_render_params())
        j_f = create_render_job(session, _make_render_params())
        j_d = create_render_job(session, _make_render_params())
        j_c = create_render_job(session, _make_render_params())

        update_render_job(session, j_r.id, status="running")
        update_render_job(session, j_f.id, status="failed", error_message="err")
        update_render_job(session, j_d.id, status="done", output_path="/tmp/x.tiff")
        update_render_job(session, j_c.id, status="cancelled")

        result = list_pending_render_jobs(session)
        ids = {r.id for r in result}

        assert len(result) == 3
        assert j_q.id in ids
        assert j_r.id in ids
        assert j_f.id in ids
        assert j_d.id not in ids
        assert j_c.id not in ids

    def test_empty_table(self, session: Session) -> None:
        """Empty table returns empty list."""
        result = list_pending_render_jobs(session)
        assert result == []

    def test_all_terminal_returns_empty(self, session: Session) -> None:
        """When all jobs are done/cancelled, returns empty list."""
        j1 = create_render_job(session, _make_render_params())
        j2 = create_render_job(session, _make_render_params())
        update_render_job(session, j1.id, status="done", output_path="/tmp/a.tiff")
        update_render_job(session, j2.id, status="cancelled")

        result = list_pending_render_jobs(session)
        assert result == []


class TestListPendingAnimationJobs:
    """Direct DB query tests for list_pending_animation_jobs."""

    def test_excludes_done_jobs(self, session: Session) -> None:
        """Done jobs should be excluded from pending results."""
        j1 = create_animation_job(session, _make_animation_params(), total_frames=10)
        j2 = create_animation_job(session, _make_animation_params(), total_frames=10)

        update_animation_job(session, j1.id, status="done", output_path="/tmp/a.mp4")
        # j2 stays queued

        result = list_pending_animation_jobs(session)
        ids = {r.id for r in result}
        assert j1.id not in ids, "done job should be excluded"
        assert j2.id in ids, "queued job should be included"

    def test_excludes_cancelled_jobs(self, session: Session) -> None:
        """Cancelled jobs should be excluded from pending results."""
        j1 = create_animation_job(session, _make_animation_params(), total_frames=10)
        j2 = create_animation_job(session, _make_animation_params(), total_frames=10)

        update_animation_job(session, j1.id, status="cancelled")
        # j2 stays queued

        result = list_pending_animation_jobs(session)
        ids = {r.id for r in result}
        assert j1.id not in ids, "cancelled job should be excluded"
        assert j2.id in ids, "queued job should be included"

    def test_includes_queued_jobs(self, session: Session) -> None:
        """Queued jobs should appear in pending results."""
        j1 = create_animation_job(session, _make_animation_params(), total_frames=10)
        j2 = create_animation_job(session, _make_animation_params(), total_frames=10)

        result = list_pending_animation_jobs(session)
        ids = {r.id for r in result}
        assert j1.id in ids
        assert j2.id in ids
        assert len(result) == 2

    def test_includes_running_jobs(self, session: Session) -> None:
        """Running jobs should appear in pending results."""
        j1 = create_animation_job(session, _make_animation_params(), total_frames=10)
        update_animation_job(session, j1.id, status="running")

        result = list_pending_animation_jobs(session)
        ids = {r.id for r in result}
        assert j1.id in ids

    def test_includes_failed_jobs(self, session: Session) -> None:
        """Failed jobs should appear in pending results."""
        j1 = create_animation_job(session, _make_animation_params(), total_frames=10)
        update_animation_job(session, j1.id, status="failed", error_message="boom")

        result = list_pending_animation_jobs(session)
        ids = {r.id for r in result}
        assert j1.id in ids

    def test_mixed_statuses(self, session: Session) -> None:
        """Only queued/running/failed jobs returned; done/cancelled excluded."""
        j_q = create_animation_job(session, _make_animation_params(), total_frames=10)
        j_r = create_animation_job(session, _make_animation_params(), total_frames=10)
        j_f = create_animation_job(session, _make_animation_params(), total_frames=10)
        j_d = create_animation_job(session, _make_animation_params(), total_frames=10)
        j_c = create_animation_job(session, _make_animation_params(), total_frames=10)

        update_animation_job(session, j_r.id, status="running")
        update_animation_job(session, j_f.id, status="failed", error_message="err")
        update_animation_job(session, j_d.id, status="done", output_path="/tmp/x.mp4")
        update_animation_job(session, j_c.id, status="cancelled")

        result = list_pending_animation_jobs(session)
        ids = {r.id for r in result}

        assert len(result) == 3
        assert j_q.id in ids
        assert j_r.id in ids
        assert j_f.id in ids
        assert j_d.id not in ids
        assert j_c.id not in ids

    def test_empty_table(self, session: Session) -> None:
        """Empty table returns empty list."""
        result = list_pending_animation_jobs(session)
        assert result == []

    def test_all_terminal_returns_empty(self, session: Session) -> None:
        """When all jobs are done/cancelled, returns empty list."""
        j1 = create_animation_job(session, _make_animation_params(), total_frames=10)
        j2 = create_animation_job(session, _make_animation_params(), total_frames=10)
        update_animation_job(session, j1.id, status="done", output_path="/tmp/a.mp4")
        update_animation_job(session, j2.id, status="cancelled")

        result = list_pending_animation_jobs(session)
        assert result == []
