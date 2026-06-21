"""Render job queue backed by SQLite with an in-memory hot cache."""

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from enum import Enum
from threading import Lock
from typing import Any

from database import (
    RenderJob as RenderJobRecord,
    create_render_job,
    delete_render_job,
    get_render_job,
    init_database,
    list_render_jobs,
    update_render_job,
)
from models.schemas import CliffordParams
from sqlalchemy.orm import Session, sessionmaker


class JobStatus(str, Enum):
    """Render job status values."""

    QUEUED = "queued"
    RUNNING = "running"
    DONE = "done"
    FAILED = "failed"
    CANCELLED = "cancelled"


@dataclass
class RenderJob:
    """Render job state."""

    id: str
    params: CliffordParams
    status: JobStatus = JobStatus.QUEUED
    output_path: str | None = None
    error_message: str | None = None
    progress: float = 0.0


class RenderQueue:
    """Thread-safe render queue with SQLite persistence."""

    def __init__(
        self,
        session_factory: sessionmaker[Session] | None = None,
    ) -> None:
        self._session_factory = session_factory
        self._jobs: dict[str, RenderJob] = {}
        self._lock = Lock()

    def _get_session_factory(self) -> sessionmaker[Session]:
        if self._session_factory is None:
            init_database()
            from database import _SessionLocal

            self._session_factory = _SessionLocal
        return self._session_factory

    def _session(self) -> Session:
        return self._get_session_factory()()

    @staticmethod
    def _record_to_job(record: RenderJobRecord) -> RenderJob:
        return RenderJob(
            id=record.id,
            params=CliffordParams.model_validate(record.params),
            status=JobStatus(record.status),
            output_path=record.output_path,
            error_message=record.error_message,
            progress=record.progress or 0.0,
        )

    def submit(self, params: CliffordParams) -> RenderJob:
        """Submit a new render job."""
        with self._session() as session:
            record = create_render_job(
                session,
                params.model_dump(mode="json"),
            )
            job = self._record_to_job(record)

        with self._lock:
            self._jobs[job.id] = job
        return job

    def get(self, job_id: str) -> RenderJob | None:
        """Get a job by ID, falling back to the database."""
        with self._lock:
            job = self._jobs.get(job_id)
            if job is not None:
                return job

        with self._session() as session:
            record = get_render_job(session, job_id)
            if record is None:
                return None
            job = self._record_to_job(record)

        with self._lock:
            self._jobs[job.id] = job
        return job

    def update_status(
        self,
        job_id: str,
        status: JobStatus,
        output_path: str | None = None,
        error_message: str | None = None,
        progress: float | None = None,
    ) -> RenderJob | None:
        """Update job status and optional fields in DB and cache."""
        with self._session() as session:
            record = update_render_job(
                session,
                job_id,
                status=status.value,
                output_path=output_path,
                error_message=error_message,
                progress=progress,
            )
            if record is None:
                return None
            job = self._record_to_job(record)

        with self._lock:
            self._jobs[job.id] = job
        return job

    def delete(self, job_id: str) -> bool:
        """Remove a job from the queue and database."""
        with self._session() as session:
            deleted = delete_render_job(session, job_id)

        with self._lock:
            self._jobs.pop(job_id, None)
        return deleted

    def list_jobs(self) -> list[RenderJob]:
        """Return all in-memory jobs."""
        with self._lock:
            return list(self._jobs.values())

    def recover_jobs(self) -> list[RenderJob]:
        """Load unfinished jobs from the database on startup.

        Running jobs are marked as failed because the in-process worker did not
        survive the restart. Queued jobs are preserved so the queue can resume.
        """
        with self._session() as session:
            records = list_render_jobs(session)
            recovered: list[RenderJob] = []
            for record in records:
                if record.status == JobStatus.RUNNING.value:
                    record = update_render_job(
                        session,
                        record.id,
                        status=JobStatus.FAILED.value,
                        error_message="Service restarted while job was running",
                        progress=0.0,
                    )
                    if record is None:
                        continue

                if record.status in {
                    JobStatus.QUEUED.value,
                    JobStatus.FAILED.value,
                    JobStatus.DONE.value,
                    JobStatus.CANCELLED.value,
                }:
                    job = self._record_to_job(record)
                    recovered.append(job)

        with self._lock:
            for job in recovered:
                self._jobs[job.id] = job
        return recovered

    def run_job(
        self,
        job_id: str,
        renderer: Callable[[CliffordParams, Callable[[float], None] | None], None],
    ) -> None:
        """Execute a render job synchronously."""
        job = self.get(job_id)
        if job is None:
            return

        self.update_status(job_id, JobStatus.RUNNING, progress=0.0)

        def _progress(value: float) -> None:
            self.update_status(job_id, JobStatus.RUNNING, progress=value)

        try:
            renderer(job.params, _progress)
            self.update_status(job_id, JobStatus.DONE, progress=1.0)
        except Exception as exc:  # noqa: BLE001
            self.update_status(
                job_id,
                JobStatus.FAILED,
                error_message=str(exc),
                progress=0.0,
            )


render_queue = RenderQueue()
