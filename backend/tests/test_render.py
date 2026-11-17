"""Tests for the render API endpoints."""

from io import BytesIO
from pathlib import Path
from unittest.mock import patch

import pytest
import tifffile
from fastapi.testclient import TestClient
from PIL import Image, ImageCms
from services.queue import render_queue


def test_submit_render_returns_job(client: TestClient) -> None:
    """Submitting a render job returns a job ID and queued status."""
    payload = {
        "family": "clifford",
        "version": "1.0.0",
        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        "output_recipe": {"iterations": 1_000, "width": 64, "height": 64},
    }

    with patch("routers.render.render_queue.run_job"):
        response = client.post("/api/v1/render", json=payload)

    assert response.status_code == 200
    data = response.json()
    assert "job_id" in data
    assert data["status"] == "queued"


def test_submit_render_with_splat_mode(client: TestClient) -> None:
    """Submitting a render job with an explicit splat_mode succeeds."""
    payload = {
        "family": "clifford",
        "version": "1.0.0",
        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        "view": {
            "zoom": 1.0,
            "offset_x": 0.0,
            "offset_y": 0.0,
            "gamma": 1.0,
            "exposure": 1.0,
            "splat_mode": "binning",
        },
        "output_recipe": {"iterations": 1_000, "width": 64, "height": 64},
    }

    with patch("routers.render.render_queue.run_job"):
        response = client.post("/api/v1/render", json=payload)

    assert response.status_code == 200
    data = response.json()
    assert "job_id" in data
    assert data["status"] == "queued"


def test_get_render_status_not_found(client: TestClient) -> None:
    """Requesting a missing render job returns 404."""
    response = client.get("/api/v1/render/non-existent-id")
    assert response.status_code == 404


def test_download_render_not_done(client: TestClient) -> None:
    """Downloading an incomplete job returns 400."""
    payload = {
        "family": "clifford",
        "version": "1.0.0",
        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        "output_recipe": {"iterations": 1_000, "width": 64, "height": 64},
    }

    with patch("routers.render.render_queue.run_job"):
        submit_response = client.post("/api/v1/render", json=payload)
        job_id = submit_response.json()["job_id"]

    download_response = client.get(f"/api/v1/render/{job_id}/download")
    assert download_response.status_code == 400


def test_delete_render(client: TestClient) -> None:
    """Deleting a render job removes it."""
    payload = {
        "family": "clifford",
        "version": "1.0.0",
        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        "output_recipe": {"iterations": 1_000, "width": 64, "height": 64},
    }

    with patch("routers.render.render_queue.run_job"):
        submit_response = client.post("/api/v1/render", json=payload)
        job_id = submit_response.json()["job_id"]

    delete_response = client.delete(f"/api/v1/render/{job_id}")
    assert delete_response.status_code == 200
    assert delete_response.json() == {"deleted": True}

    get_response = client.get(f"/api/v1/render/{job_id}")
    assert get_response.status_code == 404


def test_render_queue_lifecycle() -> None:
    """Render queue tracks job state correctly."""
    from models.schemas import CliffordParams
    from services.queue import JobStatus

    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        output_recipe={"iterations": 1_000, "width": 64, "height": 64},
    )

    job = render_queue.submit(params)
    assert job.status == JobStatus.QUEUED

    updated = render_queue.update_status(job.id, JobStatus.RUNNING, progress=0.5)
    assert updated is not None
    assert updated.status == JobStatus.RUNNING
    assert updated.progress == 0.5

    render_queue.delete(job.id)
    assert render_queue.get(job.id) is None


def test_submit_render_persists_to_database(client: TestClient) -> None:
    """Submitting a render job writes a record to the database."""
    from database import get_render_job

    payload = {
        "family": "clifford",
        "version": "1.0.0",
        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        "output_recipe": {"iterations": 1_000, "width": 64, "height": 64},
    }

    with patch("routers.render.render_queue.run_job"):
        response = client.post("/api/v1/render", json=payload)

    job_id = response.json()["job_id"]
    from database import _SessionLocal

    with _SessionLocal() as session:
        record = get_render_job(session, job_id)
        assert record is not None
        assert record.status == "queued"
        assert record.params["family"] == "clifford"


@pytest.mark.parametrize(
    ("output_format", "color_space", "profile_name"),
    [("png", "AdobeRGB", "Adobe RGB"), ("tiff", "DisplayP3", "Display P3")],
)
def test_render_api_download_preserves_dpi_and_icc(
    client: TestClient,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    output_format: str,
    color_space: str,
    profile_name: str,
) -> None:
    """The complete API render/download path preserves output metadata."""
    def output_path(job_id: str, format: str) -> Path:
        return tmp_path / f"{job_id}.{format}"

    monkeypatch.setattr("routers.render.get_output_path", output_path)
    response = client.post(
        "/api/v1/render",
        json={
            "family": "clifford",
            "version": "1.0.0",
            "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
            "output_recipe": {
                "iterations": 1_000,
                "width": 64,
                "height": 64,
                "dpi": 240,
                "format": output_format,
                "color_space": color_space,
            },
        },
    )
    assert response.status_code == 200
    job_id = response.json()["job_id"]

    download = client.get(f"/api/v1/render/{job_id}/download")
    assert download.status_code == 200
    if output_format == "png":
        with Image.open(BytesIO(download.content)) as image:
            assert image.info["dpi"] == pytest.approx((240, 240), abs=0.02)
            icc_bytes = image.info["icc_profile"]
    else:
        with tifffile.TiffFile(BytesIO(download.content)) as tif:
            tags = tif.pages[0].tags
            x_resolution = tags["XResolution"].value
            assert x_resolution[0] / x_resolution[1] == 240
            icc_bytes = tags[34675].value

    profile = ImageCms.ImageCmsProfile(BytesIO(icc_bytes))
    assert profile_name in ImageCms.getProfileDescription(profile)
