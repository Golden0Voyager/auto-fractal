"""Tests for parameter preset API."""

from fastapi.testclient import TestClient


def test_list_builtin_presets(client: TestClient) -> None:
    """Built-in presets endpoint returns list of preset names."""
    response = client.get("/api/v1/params/clifford/builtins")
    assert response.status_code == 200
    data = response.json()
    assert "presets" in data
    assert isinstance(data["presets"], list)
    assert "classic" in data["presets"]


def test_create_and_list_preset(client: TestClient) -> None:
    """Create a preset and list it."""
    payload = {
        "params": {
            "family": "clifford",
            "version": "1.0.0",
            "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
            "render": {"iterations": 1_000_000, "width": 1920, "height": 1080},
            "color": {"palette": "inferno", "background": [0.0, 0.0, 0.0]},
        },
        "name": "test",
    }
    create_response = client.post("/api/v1/params/presets", json=payload)
    assert create_response.status_code == 200
    created = create_response.json()
    assert created["name"] == "test"
    assert created["family"] == "clifford"
    assert "id" in created

    list_response = client.get("/api/v1/params/presets")
    assert list_response.status_code == 200
    presets = list_response.json()
    assert any(preset["id"] == created["id"] for preset in presets)


def test_get_preset_by_id(client: TestClient) -> None:
    """Retrieve a preset by ID."""
    payload = {
        "params": {
            "family": "clifford",
            "version": "1.0.0",
            "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
            "render": {"iterations": 1_000_000, "width": 1920, "height": 1080},
        },
        "name": "by-id",
    }
    create_response = client.post("/api/v1/params/presets", json=payload)
    created = create_response.json()

    response = client.get(f"/api/v1/params/presets/{created['id']}")
    assert response.status_code == 200
    data = response.json()
    assert data["id"] == created["id"]
    assert data["name"] == "by-id"


def test_get_preset_not_found(client: TestClient) -> None:
    """Requesting a non-existent preset returns 404."""
    response = client.get("/api/v1/params/presets/non-existent-id")
    assert response.status_code == 404


def test_delete_preset(client: TestClient) -> None:
    """Delete a preset by ID."""
    payload = {
        "params": {
            "family": "clifford",
            "version": "1.0.0",
            "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
            "render": {"iterations": 1_000_000, "width": 1920, "height": 1080},
        },
        "name": "to-delete",
    }
    create_response = client.post("/api/v1/params/presets", json=payload)
    created = create_response.json()

    delete_response = client.delete(f"/api/v1/params/presets/{created['id']}")
    assert delete_response.status_code == 200
    assert delete_response.json() == {"deleted": True}

    get_response = client.get(f"/api/v1/params/presets/{created['id']}")
    assert get_response.status_code == 404


def test_preview_quality_defaults_to_balanced(client: TestClient) -> None:
    """Preview quality defaults to balanced and is persisted."""
    payload = {
        "params": {
            "family": "clifford",
            "version": "1.0.0",
            "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
            "render": {"iterations": 1_000_000, "width": 1920, "height": 1080},
            "preview": {"density": 0.5, "chaos": 0.1},
        },
        "name": "quality-test",
    }
    response = client.post("/api/v1/params/presets", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["params"]["preview"]["quality"] == "balanced"


def test_invalid_splat_mode(client: TestClient) -> None:
    """An invalid splat_mode returns a 422 validation error."""
    payload = {
        "params": {
            "family": "clifford",
            "version": "1.0.0",
            "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
            "render": {
                "iterations": 1_000_000,
                "width": 1920,
                "height": 1080,
                "splat_mode": "triangle",
            },
        },
        "name": "invalid-splat",
    }
    response = client.post("/api/v1/params/presets", json=payload)
    assert response.status_code == 422
