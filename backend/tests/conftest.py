"""Shared test fixtures for backend tests."""

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def db_path(tmp_path):
    """Configure the application to use a temporary database."""
    path = tmp_path / "test.db"
    from config import settings

    settings.database_url = f"sqlite:///{path}"
    return path


@pytest.fixture
def client(db_path) -> TestClient:  # noqa: ARG001
    """Create a FastAPI test client with a fresh database."""
    from main import app

    return TestClient(app)
