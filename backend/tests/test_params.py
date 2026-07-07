"""Tests for snapshot and visual anchor API routes."""

from fastapi.testclient import TestClient


def test_list_visual_anchors(client: TestClient) -> None:
    """Visual anchors endpoint returns a list of anchors."""
    response = client.get("/api/v1/visual-anchors")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert any(anchor["id"] == "clifford_classic" for anchor in data)


def test_get_visual_anchor(client: TestClient) -> None:
    """A specific visual anchor can be retrieved by ID."""
    response = client.get("/api/v1/visual-anchors/clifford_classic")
    assert response.status_code == 200
    data = response.json()
    assert data["id"] == "clifford_classic"
    assert data["family"] == "clifford"


def test_get_visual_anchor_not_found(client: TestClient) -> None:
    """Requesting a non-existent visual anchor returns 404."""
    response = client.get("/api/v1/visual-anchors/non-existent-id")
    assert response.status_code == 404


def test_create_and_list_snapshot(client: TestClient) -> None:
    """Create a snapshot and list it."""
    payload = {
        "params": {
            "family": "clifford",
            "version": "1.0.0",
            "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
            "output_recipe": {"iterations": 1_000_000, "width": 1920, "height": 1080},
            "color": {"palette": "inferno", "background": [0.0, 0.0, 0.0]},
        },
        "name": "test",
    }
    create_response = client.post("/api/v1/snapshots", json=payload)
    assert create_response.status_code == 200
    created = create_response.json()
    assert created["name"] == "test"
    assert created["family"] == "clifford"
    assert "id" in created
    assert "timeline" in created
    assert created["timeline"] is None

    list_response = client.get("/api/v1/snapshots")
    assert list_response.status_code == 200
    snapshots = list_response.json()
    assert any(snapshot["id"] == created["id"] for snapshot in snapshots)


def test_get_snapshot_by_id(client: TestClient) -> None:
    """Retrieve a snapshot by ID."""
    payload = {
        "params": {
            "family": "clifford",
            "version": "1.0.0",
            "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
            "output_recipe": {"iterations": 1_000_000, "width": 1920, "height": 1080},
        },
        "name": "by-id",
    }
    create_response = client.post("/api/v1/snapshots", json=payload)
    created = create_response.json()

    response = client.get(f"/api/v1/snapshots/{created['id']}")
    assert response.status_code == 200
    data = response.json()
    assert data["id"] == created["id"]
    assert data["name"] == "by-id"


def test_get_snapshot_not_found(client: TestClient) -> None:
    """Requesting a non-existent snapshot returns 404."""
    response = client.get("/api/v1/snapshots/non-existent-id")
    assert response.status_code == 404


def test_delete_snapshot(client: TestClient) -> None:
    """Delete a snapshot by ID."""
    payload = {
        "params": {
            "family": "clifford",
            "version": "1.0.0",
            "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
            "output_recipe": {"iterations": 1_000_000, "width": 1920, "height": 1080},
        },
        "name": "to-delete",
    }
    create_response = client.post("/api/v1/snapshots", json=payload)
    created = create_response.json()

    delete_response = client.delete(f"/api/v1/snapshots/{created['id']}")
    assert delete_response.status_code == 200
    assert delete_response.json() == {"deleted": True}

    get_response = client.get(f"/api/v1/snapshots/{created['id']}")
    assert get_response.status_code == 404


def test_preview_quality_defaults_to_balanced(client: TestClient) -> None:
    """Preview quality defaults to balanced and is persisted."""
    payload = {
        "params": {
            "family": "clifford",
            "version": "1.0.0",
            "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
            "output_recipe": {"iterations": 1_000_000, "width": 1920, "height": 1080},
            "preview": {"density": 0.5, "chaos": 0.1},
        },
        "name": "quality-test",
    }
    response = client.post("/api/v1/snapshots", json=payload)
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
            "view": {
                "zoom": 1.0,
                "offset_x": 0.0,
                "offset_y": 0.0,
                "gamma": 1.0,
                "exposure": 1.0,
                "splat_mode": "triangle",
            },
            "output_recipe": {"iterations": 1_000_000, "width": 1920, "height": 1080},
        },
        "name": "invalid-splat",
    }
    response = client.post("/api/v1/snapshots", json=payload)
    assert response.status_code == 422


def test_create_animation_snapshot(client: TestClient) -> None:
    """A snapshot can include an animation timeline."""
    payload = {
        "params": {
            "family": "clifford",
            "version": "1.0.0",
            "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
            "output_recipe": {"iterations": 1_000_000, "width": 1920, "height": 1080},
        },
        "name": "animation-test",
        "timeline": {
            "duration": 5.0,
            "fps": 30,
            "keyframes": [
                {"time": 0.0},
                {"time": 5.0},
            ],
        },
    }
    response = client.post("/api/v1/snapshots", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["timeline"] is not None
    assert data["timeline"]["duration"] == 5.0
    assert len(data["timeline"]["keyframes"]) == 2
