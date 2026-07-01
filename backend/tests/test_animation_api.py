"""Tests for animation API endpoints."""

from pathlib import Path
from typing import Any
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from services.queue import JobStatus


def _make_animation_request() -> dict:
    return {
        "family": "clifford",
        "version": "1.0.0",
        "timeline": {
            "duration": 0.2,
            "fps": 5,
            "keyframes": [
                {
                    "time": 0.0,
                    "params": {
                        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
                        "render": {
                            "zoom": 1.0,
                            "offset_x": 0.0,
                            "offset_y": 0.0,
                            "gamma": 1.0,
                            "exposure": 1.0,
                        },
                        "color": {
                            "background": [0.0, 0.0, 0.0],
                            "foreground": [1.0, 1.0, 1.0],
                        },
                    },
                    "easing": "linear",
                },
                {
                    "time": 0.2,
                    "params": {
                        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
                        "render": {
                            "zoom": 1.0,
                            "offset_x": 0.0,
                            "offset_y": 0.0,
                            "gamma": 1.0,
                            "exposure": 1.0,
                        },
                        "color": {
                            "background": [0.0, 0.0, 0.0],
                            "foreground": [1.0, 1.0, 1.0],
                        },
                    },
                    "easing": "linear",
                },
            ],
        },
        "render": {
            "zoom": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "gamma": 1.0,
            "exposure": 1.0,
        },
        "output_recipe": {
            "iterations": 1_000,
            "width": 64,
            "height": 64,
            "format": "png",
        },
        "color": {"palette": "inferno", "blend_mode": "normal"},
    }


def _fake_job(
    status: JobStatus,
    output_path: str | None = None,
    current_frame: int = 0,
    total_frames: int = 1,
) -> MagicMock:
    job = MagicMock()
    job.id = "anim-123"
    job.status = status
    job.progress = 1.0 if status == JobStatus.DONE else 0.0
    job.current_frame = current_frame
    job.total_frames = total_frames
    job.output_path = output_path
    job.error_message = None
    return job


def test_submit_and_poll_animation(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """Submit an animation and poll its status."""
    import routers.animation as animation_router

    fake_queue = MagicMock()
    fake_queue.submit.return_value = _fake_job(JobStatus.QUEUED, total_frames=1)
    fake_queue.get.return_value = _fake_job(JobStatus.DONE, output_path="/tmp/output.mp4")
    monkeypatch.setattr(animation_router, "animation_queue", fake_queue)

    response = client.post("/api/v1/animation/render", json=_make_animation_request())
    assert response.status_code == 200
    data = response.json()
    assert data["job_id"] == "anim-123"

    status_response = client.get("/api/v1/animation/anim-123")
    assert status_response.status_code == 200
    status_data = status_response.json()
    assert status_data["status"] == "done"


def test_download_animation_success(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    """Download a completed animation MP4."""
    from config import settings

    monkeypatch.setattr(settings, "outputs_dir", tmp_path)

    import routers.animation as animation_router

    output_path = tmp_path / "output.mp4"
    output_path.write_bytes(b"mp4data")

    fake_queue = MagicMock()
    fake_queue.get.return_value = _fake_job(JobStatus.DONE, output_path=str(output_path))
    monkeypatch.setattr(animation_router, "animation_queue", fake_queue)

    response = client.get("/api/v1/animation/anim-123/download")
    assert response.status_code == 200


def test_download_animation_not_ready(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """Downloading before completion returns 400."""
    import routers.animation as animation_router

    fake_queue = MagicMock()
    fake_queue.get.return_value = _fake_job(JobStatus.RUNNING)
    monkeypatch.setattr(animation_router, "animation_queue", fake_queue)

    download_response = client.get("/api/v1/animation/anim-123/download")
    assert download_response.status_code == 400


def test_animation_status_not_found(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """Requesting a non-existent animation job returns 404."""
    import routers.animation as animation_router

    fake_queue = MagicMock()
    fake_queue.get.return_value = None
    monkeypatch.setattr(animation_router, "animation_queue", fake_queue)

    response = client.get("/api/v1/animation/non-existent")
    assert response.status_code == 404


def test_list_frames_not_found(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """Listing frames for a job without rendered frames returns 404."""
    import routers.animation as animation_router

    fake_queue = MagicMock()
    fake_queue.get.return_value = _fake_job(JobStatus.DONE)
    monkeypatch.setattr(animation_router, "animation_queue", fake_queue)

    response = client.get("/api/v1/animation/anim-123/frames")
    assert response.status_code == 404


def test_full_render_flow(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    """Run the real animation render closure with mocked frame rendering."""
    from config import settings

    monkeypatch.setattr(settings, "outputs_dir", tmp_path)

    import routers.animation as animation_router

    def fake_render_frames(
        job_id: str,
        animation: Any,
        progress_callback: Any | None = None,
    ) -> Path:
        frames_dir = tmp_path / "animations" / job_id / "frames"
        frames_dir.mkdir(parents=True, exist_ok=True)
        for i in range(2):
            (frames_dir / f"frame_{i:06d}.png").write_bytes(b"png")
        if progress_callback is not None:
            progress_callback(0.5, 1, 2)
            progress_callback(1.0, 2, 2)
        return frames_dir

    def fake_encode(
        frames_dir: Path,
        output_path: Path,
        fps: int,
        width: int,
        height: int,
    ) -> Path:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_bytes(b"mp4")
        return output_path

    monkeypatch.setattr(animation_router, "render_animation_frames", fake_render_frames)
    monkeypatch.setattr(animation_router, "is_ffmpeg_available", lambda: True)
    monkeypatch.setattr(animation_router, "encode_frames_to_mp4", fake_encode)

    request = _make_animation_request()
    request["timeline"]["duration"] = 0.4
    response = client.post("/api/v1/animation/render", json=request)
    assert response.status_code == 200
    job_id = response.json()["job_id"]

    status_response = client.get(f"/api/v1/animation/{job_id}")
    assert status_response.status_code == 200
    assert status_response.json()["status"] == "done"

    download_response = client.get(f"/api/v1/animation/{job_id}/download")
    assert download_response.status_code == 200

    frames_response = client.get(f"/api/v1/animation/{job_id}/frames")
    assert frames_response.status_code == 200
    assert frames_response.json()["frame_count"] == 2

    frame_response = client.get(f"/api/v1/animation/{job_id}/frames/0")
    assert frame_response.status_code == 200


def test_download_when_ffmpeg_missing(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    """If ffmpeg is missing, the output_path is a frames directory and download returns 400."""
    from config import settings

    monkeypatch.setattr(settings, "outputs_dir", tmp_path)

    import routers.animation as animation_router

    frames_dir = tmp_path / "animations" / "anim-123" / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)

    fake_queue = MagicMock()
    fake_queue.get.return_value = _fake_job(JobStatus.DONE, output_path=str(frames_dir))
    monkeypatch.setattr(animation_router, "animation_queue", fake_queue)

    response = client.get("/api/v1/animation/anim-123/download")
    assert response.status_code == 400


def test_delete_animation(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """Delete an animation job."""
    import routers.animation as animation_router

    fake_queue = MagicMock()
    fake_queue.delete.return_value = True
    monkeypatch.setattr(animation_router, "animation_queue", fake_queue)

    response = client.delete("/api/v1/animation/anim-123")
    assert response.status_code == 200
    assert response.json() == {"deleted": True}


def test_delete_animation_not_found(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """Deleting a non-existent animation job returns 404."""
    import routers.animation as animation_router

    fake_queue = MagicMock()
    fake_queue.delete.return_value = False
    monkeypatch.setattr(animation_router, "animation_queue", fake_queue)

    response = client.delete("/api/v1/animation/missing")
    assert response.status_code == 404
