"""Tests for the render backend dispatcher and CPU backend."""

import numpy as np
import pytest
from models.schemas import CliffordParams

from modules.render_backends import dispatcher as dispatcher_mod
from modules.render_backends.base import DeviceNotAvailableError
from modules.render_backends.cpu import CPUBackend
from modules.render_backends.dispatcher import dispatch_backend, render_with_backend


def test_cpu_backend_is_available() -> None:
    backend = CPUBackend()
    assert backend.is_available() is True
    assert backend.name == "cpu"


def test_dispatch_cpu_explicitly() -> None:
    backend = dispatch_backend("cpu")
    assert backend.name == "cpu"


def test_dispatch_auto_returns_cpu_when_no_gpu() -> None:
    backend = dispatch_backend("auto")
    assert backend.name == "cpu"


def test_dispatch_unknown_device_raises() -> None:
    with pytest.raises(ValueError, match="Unknown device"):
        dispatch_backend("opencl")


def test_dispatch_cuda_unavailable_raises(monkeypatch) -> None:
    class FakeCUDABackend:
        name = "cuda"

        def is_available(self) -> bool:
            return False

    monkeypatch.setattr(
        dispatcher_mod,
        "_load_backends",
        lambda: [CPUBackend, FakeCUDABackend],
    )
    with pytest.raises(DeviceNotAvailableError):
        dispatch_backend("cuda")


def test_cpu_backend_renders_clifford() -> None:
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 5_000, "width": 64, "height": 64, "device": "cpu"},
    )
    backend = CPUBackend()
    img = backend.render(params)
    assert img.shape == (64, 64)
    assert img.dtype == np.uint32
    assert np.any(img > 0)


def test_auto_fallback_to_cpu_for_lsystem() -> None:
    from models.schemas import LSystemParams

    params = LSystemParams(
        axiom="F",
        rules=[{"symbol": "F", "replacement": "F+F-F"}],
        iterations=3,
        angle=90.0,
        step_length=1.0,
        view={"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
        output_recipe={"iterations": 1_000, "width": 64, "height": 64, "device": "auto"},
    )
    img = render_with_backend(params)
    assert img.shape == (64, 64, 3)
