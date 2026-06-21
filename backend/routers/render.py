"""Offline render API routes."""

from pathlib import Path
from typing import Any

from fastapi import APIRouter, BackgroundTasks, HTTPException
from models.schemas import CliffordParams
from services.exporter import export_tiff
from services.queue import JobStatus, render_queue
from services.renderer import get_output_path, render_params

router = APIRouter(prefix="/api/v1/render")


def _execute_render(job_id: str, params: CliffordParams) -> None:
    """Render and export a TIFF for the given job."""
    output_path = get_output_path(job_id)
    intensity = render_params(params)
    export_tiff(intensity, params, output_path)
    render_queue.update_status(
        job_id,
        JobStatus.DONE,
        output_path=str(output_path),
        progress=1.0,
    )


@router.post("")
async def submit_render(
    params: CliffordParams,
    background_tasks: BackgroundTasks,
) -> dict[str, Any]:
    """Submit an offline render job."""
    job = render_queue.submit(params)
    background_tasks.add_task(_execute_render, job.id, params)
    return {
        "job_id": job.id,
        "status": job.status.value,
        "progress": job.progress,
    }


@router.get("/{job_id}")
async def get_render_status(job_id: str) -> dict[str, Any]:
    """Get the status of a render job."""
    job = render_queue.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Render job not found")
    return {
        "job_id": job.id,
        "status": job.status.value,
        "progress": job.progress,
        "output_path": job.output_path,
        "error_message": job.error_message,
    }


@router.get("/{job_id}/download")
async def download_render(job_id: str) -> Any:
    """Download the rendered TIFF file."""
    from fastapi.responses import FileResponse

    job = render_queue.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Render job not found")
    if job.status != JobStatus.DONE or job.output_path is None:
        raise HTTPException(status_code=400, detail="Render job is not complete")

    path = Path(job.output_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Output file not found")

    return FileResponse(
        path,
        media_type="image/tiff",
        filename=f"auto_fractal_{job_id}.tiff",
    )


@router.delete("/{job_id}")
async def delete_render(job_id: str) -> dict[str, bool]:
    """Cancel and delete a render job."""
    job = render_queue.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Render job not found")

    if job.status == JobStatus.RUNNING:
        # In-memory queue cannot truly interrupt a running CPU-bound task.
        # Mark as cancelled so future lookups reflect intent.
        render_queue.update_status(job_id, JobStatus.CANCELLED)

    render_queue.delete(job_id)
    return {"deleted": True}
