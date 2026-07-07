"""Tests for the AnimationQueue."""

from pathlib import Path
from typing import Any

import pytest
from database import init_database
from models.schemas import (
    AnimationColorSettings,
    AnimationRequest,
    EasingType,
    Keyframe,
    KeyframeColor,
    KeyframeEquations,
    KeyframeParams,
    KeyframeView,
    OutputRecipe,
    Timeline,
    View,
)
from services.queue import AnimationQueue, JobStatus


def _make_animation() -> AnimationRequest:
    return AnimationRequest(
        family="clifford",
        timeline=Timeline(
            duration=0.2,
            fps=5,
            keyframes=[
                Keyframe(
                    time=0.0,
                    params=KeyframeParams(
                        equations=KeyframeEquations(a=-1.4, b=1.6, c=1.0, d=0.7),
                        view=KeyframeView(),
                        color=KeyframeColor(),
                    ),
                    easing=EasingType.linear,
                ),
                Keyframe(
                    time=0.2,
                    params=KeyframeParams(
                        equations=KeyframeEquations(a=-1.4, b=1.6, c=1.0, d=0.7),
                        view=KeyframeView(),
                        color=KeyframeColor(),
                    ),
                    easing=EasingType.linear,
                ),
            ],
        ),
        view=View(zoom=1.0, gamma=1.0, exposure=1.0),
        output_recipe=OutputRecipe(iterations=1_000, width=64, height=64),
        color=AnimationColorSettings(),
    )


@pytest.fixture
def queue(tmp_path: Path) -> AnimationQueue:
    """Create an AnimationQueue backed by a fresh SQLite database."""
    db_path = tmp_path / "test.db"
    init_database(str(db_path))
    from database import _SessionLocal

    return AnimationQueue(session_factory=_SessionLocal)


def test_submit_and_get(queue: AnimationQueue) -> None:
    animation = _make_animation()
    job = queue.submit(animation)
    assert job.status == JobStatus.QUEUED
    assert job.total_frames == 1

    fetched = queue.get(job.id)
    assert fetched is not None
    assert fetched.id == job.id
    assert fetched.total_frames == 1


def test_get_missing(queue: AnimationQueue) -> None:
    assert queue.get("missing") is None


def test_update_status(queue: AnimationQueue) -> None:
    job = queue.submit(_make_animation())
    updated = queue.update_status(
        job.id,
        JobStatus.RUNNING,
        progress=0.5,
        current_frame=1,
        output_path="/tmp/out.mp4",
    )
    assert updated is not None
    assert updated.status == JobStatus.RUNNING
    assert updated.progress == 0.5
    assert updated.current_frame == 1
    assert updated.output_path == "/tmp/out.mp4"


def test_update_status_missing(queue: AnimationQueue) -> None:
    assert queue.update_status("missing", JobStatus.DONE) is None


def test_delete(queue: AnimationQueue) -> None:
    job = queue.submit(_make_animation())
    assert queue.delete(job.id) is True
    assert queue.get(job.id) is None


def test_delete_missing(queue: AnimationQueue) -> None:
    assert queue.delete("missing") is False


def test_recover_jobs_marks_running_as_failed(queue: AnimationQueue) -> None:
    job = queue.submit(_make_animation())
    queue.update_status(job.id, JobStatus.RUNNING)

    recovered = queue.recover_jobs()
    assert any(r.id == job.id and r.status == JobStatus.FAILED for r in recovered)


def test_recover_jobs_skips_done(queue: AnimationQueue) -> None:
    """Done jobs are terminal and should not be loaded during recovery."""
    job = queue.submit(_make_animation())
    queue.update_status(job.id, JobStatus.DONE, output_path="/tmp/out.mp4")

    recovered = queue.recover_jobs()
    assert not any(r.id == job.id for r in recovered)


def test_run_job_success(queue: AnimationQueue) -> None:
    job = queue.submit(_make_animation())
    progress_calls: list[tuple[float, int, int]] = []

    def renderer(params: AnimationRequest, callback: Any) -> None:
        def wrapped_callback(p: float, cf: int, tf: int) -> None:
            progress_calls.append((p, cf, tf))
            if callback:
                callback(p, cf, tf)
        wrapped_callback(0.5, 1, 2)
        wrapped_callback(1.0, 2, 2)

    queue.run_job(job.id, renderer)
    final = queue.get(job.id)
    assert final is not None
    assert final.status == JobStatus.DONE
    assert final.progress == 1.0
    assert progress_calls == [(0.5, 1, 2), (1.0, 2, 2)]


def test_run_job_failure(queue: AnimationQueue) -> None:
    job = queue.submit(_make_animation())

    def renderer(params: AnimationRequest, callback: Any) -> None:
        raise RuntimeError("render failed")

    queue.run_job(job.id, renderer)
    final = queue.get(job.id)
    assert final is not None
    assert final.status == JobStatus.FAILED
    assert "render failed" in (final.error_message or "")


def test_run_job_missing(queue: AnimationQueue) -> None:
    """Running a missing job should be a no-op."""
    queue.run_job("missing", lambda p, c: None)
    assert queue.get("missing") is None
