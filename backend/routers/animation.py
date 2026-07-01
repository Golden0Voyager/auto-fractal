"""Animation render API routes."""

import threading
from pathlib import Path
from typing import Any

from fastapi import APIRouter, BackgroundTasks, HTTPException
from fastapi.responses import FileResponse
from models.schemas import AnimationRequest
from services.animation_renderer import get_animation_frames_dir, render_animation_frames
from services.ffmpeg import encode_frames_to_mp4, is_ffmpeg_available
from services.queue import AnimationQueue, JobStatus, animation_queue

router = APIRouter(prefix="/api/v1/animation")

_animation_semaphore = threading.Semaphore(1)


def _make_animation_renderer(job_id: str, queue: AnimationQueue) -> Any:
    """Create a bound renderer closure for an animation job."""

    def _renderer(
        animation: AnimationRequest,
        progress_callback: Any | None = None,
    ) -> None:
        with _animation_semaphore:
            frames_dir = render_animation_frames(
                job_id,
                animation,
                progress_callback,
            )

            if not is_ffmpeg_available():
                # Without ffmpeg we still have the frame sequence.
                queue.update_status(
                    job_id,
                    JobStatus.DONE,
                    output_path=str(frames_dir),
                    progress=1.0,
                    current_frame=animation.timeline.fps * int(animation.timeline.duration),
                )
                return

            output_path = frames_dir.parent / "output.mp4"
            encode_frames_to_mp4(
                frames_dir,
                output_path,
                animation.timeline.fps,
                animation.output_recipe.width,
                animation.output_recipe.height,
            )
            queue.update_status(
                job_id,
                JobStatus.DONE,
                output_path=str(output_path),
                progress=1.0,
                current_frame=animation.timeline.fps * int(animation.timeline.duration),
            )

    return _renderer


@router.post("/render")
async def submit_animation(
    animation: AnimationRequest,
    background_tasks: BackgroundTasks,
) -> dict[str, Any]:
    """Submit an animation render job."""
    if not is_ffmpeg_available():
        # Still allow frame sequence export, but warn via status? For now allow.
        pass

    job = animation_queue.submit(animation)
    background_tasks.add_task(
        animation_queue.run_job,
        job.id,
        _make_animation_renderer(job.id, animation_queue),
    )
    return {
        "job_id": job.id,
        "status": job.status.value,
        "total_frames": job.total_frames,
    }


@router.get("/{job_id}")
async def get_animation_status(job_id: str) -> dict[str, Any]:
    """Get the status of an animation render job."""
    job = animation_queue.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Animation job not found")
    return {
        "job_id": job.id,
        "status": job.status.value,
        "progress": job.progress,
        "current_frame": job.current_frame,
        "total_frames": job.total_frames,
        "output_path": job.output_path,
        "error_message": job.error_message,
    }


@router.get("/{job_id}/download")
async def download_animation(job_id: str) -> Any:
    """Download the rendered MP4 animation."""
    job = animation_queue.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Animation job not found")
    if job.status != JobStatus.DONE:
        raise HTTPException(status_code=400, detail="Animation is not ready")
    if job.output_path is None:
        raise HTTPException(status_code=404, detail="Output path not found")

    path = Path(job.output_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Output file not found")

    # If ffmpeg was missing the output_path may be the frames directory.
    if path.is_dir():
        raise HTTPException(
            status_code=400,
            detail="MP4 unavailable: ffmpeg not installed; use /frames endpoint",
        )

    return FileResponse(
        path,
        media_type="video/mp4",
        filename=f"auto_fractal_animation_{job.id}.mp4",
    )


@router.get("/{job_id}/frames")
async def list_frames(job_id: str) -> dict[str, Any]:
    """List rendered frame files for an animation job."""
    job = animation_queue.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Animation job not found")

    frames_dir = get_animation_frames_dir(job_id)
    if not frames_dir.exists():
        raise HTTPException(status_code=404, detail="Frames not found")

    frames = sorted(frames_dir.glob("frame_*.png"))
    return {
        "frames_dir": str(frames_dir),
        "frame_count": len(frames),
        "frames": [frame.name for frame in frames],
    }


@router.get("/{job_id}/frames/{frame_idx}")
async def download_frame(job_id: str, frame_idx: int) -> Any:
    """Download a single PNG frame."""
    job = animation_queue.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Animation job not found")

    frames_dir = get_animation_frames_dir(job_id)
    frame_path = frames_dir / f"frame_{frame_idx:06d}.png"
    if not frame_path.exists():
        raise HTTPException(status_code=404, detail="Frame not found")

    return FileResponse(
        frame_path,
        media_type="image/png",
        filename=f"frame_{frame_idx:06d}.png",
    )


@router.delete("/{job_id}")
async def delete_animation(job_id: str) -> dict[str, bool]:
    """Delete an animation job and its output files."""
    deleted = animation_queue.delete(job_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Animation job not found")
    return {"deleted": True}
