"""In-memory render job queue."""

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from enum import Enum
from threading import Lock

from models.schemas import CliffordParams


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
    """Thread-safe in-memory render queue."""

    def __init__(self) -> None:
        self._jobs: dict[str, RenderJob] = {}
        self._lock = Lock()

    def submit(self, params: CliffordParams) -> RenderJob:
        """Submit a new render job."""
        job = RenderJob(
            id=str(uuid.uuid4()),
            params=params,
            status=JobStatus.QUEUED,
        )
        with self._lock:
            self._jobs[job.id] = job
        return job

    def get(self, job_id: str) -> RenderJob | None:
        """Get a job by ID."""
        with self._lock:
            return self._jobs.get(job_id)

    def update_status(
        self,
        job_id: str,
        status: JobStatus,
        output_path: str | None = None,
        error_message: str | None = None,
        progress: float | None = None,
    ) -> RenderJob | None:
        """Update job status and optional fields."""
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                return None
            job.status = status
            if output_path is not None:
                job.output_path = output_path
            if error_message is not None:
                job.error_message = error_message
            if progress is not None:
                job.progress = progress
            return job

    def delete(self, job_id: str) -> bool:
        """Remove a job from the queue."""
        with self._lock:
            if job_id not in self._jobs:
                return False
            del self._jobs[job_id]
            return True

    def list_jobs(self) -> list[RenderJob]:
        """Return all jobs."""
        with self._lock:
            return list(self._jobs.values())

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
