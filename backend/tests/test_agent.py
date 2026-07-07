"""Tests for Agent text-to-animation endpoint."""

import json
from types import ModuleType
from typing import Any

import pytest
from fastapi.testclient import TestClient


def _make_message(text: str) -> Any:
    class Content:
        def __init__(self, value: str) -> None:
            self.text = value

    class Message:
        def __init__(self) -> None:
            self.content = [Content(text)]

    return Message()


class FakeMessages:
    def __init__(self, response_text: str) -> None:
        self._response_text = response_text

    def create(self, **kwargs: Any) -> Any:
        return _make_message(self._response_text)


class FakeAnthropicClient:
    def __init__(self, response_text: str) -> None:
        self.messages = FakeMessages(response_text)


def test_agent_missing_key(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """Without ANTHROPIC_API_KEY the endpoint returns 503."""
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    response = client.post(
        "/api/v1/agent/animation-draft",
        json={"prompt": "make it swirl", "duration": 5.0},
    )
    assert response.status_code == 503


def test_agent_generates_timeline(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A mocked Anthropic response is parsed and validated."""
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")

    timeline = {
        "duration": 5.0,
        "fps": 30,
        "keyframes": [
            {
                "time": 0.0,
                "params": {
                    "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
                    "view": {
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
                "time": 5.0,
                "params": {
                    "equations": {"a": 1.4, "b": -1.6, "c": -1.0, "d": -0.7},
                    "view": {
                        "zoom": 2.0,
                        "offset_x": 1.0,
                        "offset_y": -1.0,
                        "gamma": 1.5,
                        "exposure": 2.0,
                    },
                    "color": {
                        "background": [1.0, 1.0, 1.0],
                        "foreground": [0.0, 0.0, 0.0],
                    },
                },
                "easing": "easeInOutQuad",
            },
        ],
    }

    fake_anthropic = ModuleType("anthropic")
    fake_anthropic.Anthropic = lambda **kwargs: FakeAnthropicClient(json.dumps(timeline))
    monkeypatch.setitem(__import__("sys").modules, "anthropic", fake_anthropic)

    response = client.post(
        "/api/v1/agent/animation-draft",
        json={"prompt": "swirl and expand", "duration": 5.0, "base_params": {}},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["timeline"]["duration"] == 5.0
    assert len(data["timeline"]["keyframes"]) == 2


def test_agent_invalid_json(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """Non-JSON response from the LLM yields a 500."""
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")

    fake_anthropic = ModuleType("anthropic")
    fake_anthropic.Anthropic = lambda **kwargs: FakeAnthropicClient("not json")
    monkeypatch.setitem(__import__("sys").modules, "anthropic", fake_anthropic)

    response = client.post(
        "/api/v1/agent/animation-draft",
        json={"prompt": "broken", "duration": 5.0},
    )
    assert response.status_code == 500


def test_agent_package_missing(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """If anthropic package is not installed, endpoint returns 503."""
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.delitem(__import__("sys").modules, "anthropic", raising=False)

    real_import = __builtins__["__import__"]

    def fake_import(name: str, *args: Any, **kwargs: Any) -> Any:
        if name == "anthropic":
            raise ImportError("No module named 'anthropic'")
        return real_import(name, *args, **kwargs)

    monkeypatch.setitem(__builtins__, "__import__", fake_import)

    response = client.post(
        "/api/v1/agent/animation-draft",
        json={"prompt": "no package", "duration": 5.0},
    )
    assert response.status_code == 503


def test_agent_validation_failure(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """An LLM response with an invalid easing value yields 500."""
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")

    timeline = {
        "duration": 5.0,
        "fps": 30,
        "keyframes": [
            {
                "time": 0.0,
                "params": {
                    "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
                    "view": {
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
                "easing": "badEasing",
            },
            {
                "time": 5.0,
                "params": {
                    "equations": {"a": 1.4, "b": -1.6, "c": -1.0, "d": -0.7},
                    "view": {
                        "zoom": 2.0,
                        "offset_x": 1.0,
                        "offset_y": -1.0,
                        "gamma": 1.5,
                        "exposure": 2.0,
                    },
                    "color": {
                        "background": [1.0, 1.0, 1.0],
                        "foreground": [0.0, 0.0, 0.0],
                    },
                },
                "easing": "badEasing",
            },
        ],
    }

    fake_anthropic = ModuleType("anthropic")
    fake_anthropic.Anthropic = lambda **kwargs: FakeAnthropicClient(json.dumps(timeline))
    monkeypatch.setitem(__import__("sys").modules, "anthropic", fake_anthropic)

    response = client.post(
        "/api/v1/agent/animation-draft",
        json={"prompt": "invalid easing", "duration": 5.0},
    )
    assert response.status_code == 500


def test_agent_sanitize_fills_short_timeline(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A response with fewer than two keyframes is padded to two."""
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")

    timeline = {
        "duration": 3.0,
        "fps": 30,
        "keyframes": [
            {
                "time": 0.0,
                "params": {
                    "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
                    "view": {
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
            }
        ],
    }

    fake_anthropic = ModuleType("anthropic")
    fake_anthropic.Anthropic = lambda **kwargs: FakeAnthropicClient(json.dumps(timeline))
    monkeypatch.setitem(__import__("sys").modules, "anthropic", fake_anthropic)

    response = client.post(
        "/api/v1/agent/animation-draft",
        json={"prompt": "one keyframe", "duration": 3.0},
    )
    assert response.status_code == 200
    assert len(response.json()["timeline"]["keyframes"]) == 2


def test_agent_legacy_render_keyframes_are_normalized(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Legacy LLM keyframes using render instead of view are migrated and clamped."""
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")

    timeline = {
        "duration": 5.0,
        "fps": 30,
        "keyframes": [
            {
                "time": 0.0,
                "params": {
                    "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
                    "render": {
                        "zoom": 0.05,
                        "offset_x": 0.0,
                        "offset_y": 0.0,
                        "gamma": 0.05,
                        "exposure": 0.05,
                    },
                    "color": {
                        "background": [0.0, 0.0, 0.0],
                        "foreground": [1.0, 1.0, 1.0],
                    },
                },
                "easing": "linear",
            },
            {
                "time": 5.0,
                "params": {
                    "equations": {"a": 1.4, "b": -1.6, "c": -1.0, "d": -0.7},
                    "render": {
                        "zoom": 20.0,
                        "offset_x": 0.0,
                        "offset_y": 0.0,
                        "gamma": 10.0,
                        "exposure": 20.0,
                    },
                    "color": {
                        "background": [1.0, 1.0, 1.0],
                        "foreground": [0.0, 0.0, 0.0],
                    },
                },
                "easing": "linear",
            },
        ],
    }

    fake_anthropic = ModuleType("anthropic")
    fake_anthropic.Anthropic = lambda **kwargs: FakeAnthropicClient(json.dumps(timeline))
    monkeypatch.setitem(__import__("sys").modules, "anthropic", fake_anthropic)

    response = client.post(
        "/api/v1/agent/animation-draft",
        json={"prompt": "legacy render keyframes", "duration": 5.0, "base_params": {}},
    )
    assert response.status_code == 200
    keyframes = response.json()["timeline"]["keyframes"]
    assert len(keyframes) == 2
    first_view = keyframes[0]["params"]["view"]
    assert first_view["zoom"] == 0.1
    assert first_view["gamma"] == 0.1
    assert first_view["exposure"] == 0.1
    second_view = keyframes[1]["params"]["view"]
    assert second_view["zoom"] == 10.0
    assert second_view["gamma"] == 5.0
    assert second_view["exposure"] == 10.0
