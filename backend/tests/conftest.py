"""Shared test fixtures for backend tests."""

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def db_path(tmp_path):
    """Create a temporary database path and initialize it."""
    path = tmp_path / "test.db"
    from database import init_database

    init_database(str(path))
    return path


@pytest.fixture
def client(db_path) -> TestClient:  # noqa: ARG001
    """Create a FastAPI test client with a fresh database."""
    from main import app

    return TestClient(app)
