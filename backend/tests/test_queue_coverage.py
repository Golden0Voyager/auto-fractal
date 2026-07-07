"""Supplementary tests for queue.py to improve coverage."""

import threading
from unittest.mock import ANY, MagicMock

from models.schemas import CliffordParams
from services.queue import JobStatus, RenderJob, RenderQueue


def _make_params() -> CliffordParams:
    return CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        output_recipe={"iterations": 1_000, "width": 64, "height": 64},
    )


def test_update_status_returns_none_for_missing_job() -> None:
    queue = RenderQueue()
    result = queue.update_status("nonexistent", JobStatus.RUNNING)
    assert result is None


def test_update_status_with_output_path() -> None:
    queue = RenderQueue()
    job = queue.submit(_make_params())
    updated = queue.update_status(job.id, JobStatus.DONE, output_path="/out/file.tiff")
    assert updated is not None
    assert updated.output_path == "/out/file.tiff"
    assert updated.status == JobStatus.DONE


def test_update_status_with_error_message() -> None:
    queue = RenderQueue()
    job = queue.submit(_make_params())
    updated = queue.update_status(job.id, JobStatus.FAILED, error_message="boom")
    assert updated is not None
    assert updated.error_message == "boom"
    assert updated.status == JobStatus.FAILED


def test_update_status_with_progress() -> None:
    queue = RenderQueue()
    job = queue.submit(_make_params())
    updated = queue.update_status(job.id, JobStatus.RUNNING, progress=0.75)
    assert updated is not None
    assert updated.progress == 0.75


def test_delete_nonexistent_job() -> None:
    queue = RenderQueue()
    assert queue.delete("nonexistent") is False


def test_delete_existing_job() -> None:
    queue = RenderQueue()
    job = queue.submit(_make_params())
    assert queue.delete(job.id) is True
    assert queue.get(job.id) is None


def test_list_jobs_empty() -> None:
    queue = RenderQueue()
    assert queue.list_jobs() == []


def test_list_jobs_returns_all() -> None:
    queue = RenderQueue()
    j1 = queue.submit(_make_params())
    j2 = queue.submit(_make_params())
    jobs = queue.list_jobs()
    assert len(jobs) == 2
    ids = {j.id for j in jobs}
    assert j1.id in ids
    assert j2.id in ids


def test_list_jobs_returns_copy() -> None:
    queue = RenderQueue()
    queue.submit(_make_params())
    jobs1 = queue.list_jobs()
    queue.submit(_make_params())
    jobs2 = queue.list_jobs()
    assert len(jobs1) == 1
    assert len(jobs2) == 2


def test_run_job_success() -> None:
    queue = RenderQueue()
    job = queue.submit(_make_params())
    renderer = MagicMock()
    queue.run_job(job.id, renderer)

    renderer.assert_called_once_with(job.params, ANY)
    updated = queue.get(job.id)
    assert updated is not None
    assert updated.status == JobStatus.DONE
    assert updated.progress == 1.0


def test_run_job_failure() -> None:
    queue = RenderQueue()
    job = queue.submit(_make_params())
    renderer = MagicMock(side_effect=RuntimeError("render failed"))
    queue.run_job(job.id, renderer)

    updated = queue.get(job.id)
    assert updated is not None
    assert updated.status == JobStatus.FAILED
    assert "render failed" in updated.error_message
    assert updated.progress == 0.0


def test_run_job_nonexistent() -> None:
    queue = RenderQueue()
    renderer = MagicMock()
    queue.run_job("nonexistent", renderer)
    renderer.assert_not_called()


def test_render_job_defaults() -> None:
    params = _make_params()
    job = RenderJob(id="test-id", params=params)
    assert job.status == JobStatus.QUEUED
    assert job.output_path is None
    assert job.error_message is None
    assert job.progress == 0.0


def test_submit_creates_unique_ids() -> None:
    queue = RenderQueue()
    j1 = queue.submit(_make_params())
    j2 = queue.submit(_make_params())
    assert j1.id != j2.id


def test_thread_safety_concurrent_submit() -> None:
    queue = RenderQueue()
    params = _make_params()
    results = []

    def submit_job():
        job = queue.submit(params)
        results.append(job)

    threads = [threading.Thread(target=submit_job) for _ in range(20)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert len(results) == 20
    assert len(queue.list_jobs()) == 20


def test_thread_safety_concurrent_delete() -> None:
    queue = RenderQueue()
    params = _make_params()
    job_ids = [queue.submit(params).id for _ in range(10)]

    deleted = []

    def delete_job(jid):
        queue.delete(jid)
        deleted.append(jid)

    threads = [threading.Thread(target=delete_job, args=(jid,)) for jid in job_ids]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert len(deleted) == 10
    assert queue.list_jobs() == []
