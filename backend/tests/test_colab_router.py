"""Tests for the Colab notebook generation route."""

import json

import pytest
from fastapi.testclient import TestClient
from main import app


@pytest.fixture
def client():
    return TestClient(app)


def test_generate_colab_notebook(client) -> None:
    payload = {
        "family": "clifford",
        "version": "1.0.0",
        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        "view": {"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        "output_recipe": {"iterations": 1000, "width": 64, "height": 64, "device": "auto"},
        "color": {"palette": "inferno"},
    }
    response = client.post("/api/v1/colab/notebook", json=payload)
    assert response.status_code == 200
    data = response.json()
    notebook = json.loads(data["notebook"])
    assert notebook["nbformat"] == 4
