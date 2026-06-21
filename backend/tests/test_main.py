"""Tests for the main FastAPI application."""

from fastapi.testclient import TestClient


def test_health_endpoint(client: TestClient) -> None:
    """Health endpoint returns ok status."""
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_root_endpoint(client: TestClient) -> None:
    """Root endpoint returns a welcome message."""
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["message"] == "auto_fractal backend is running"
