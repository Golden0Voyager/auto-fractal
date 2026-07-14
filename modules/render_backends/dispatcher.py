"""Render backend dispatcher."""

from collections.abc import Callable
from typing import TYPE_CHECKING

import numpy as np
from models.schemas import FractalParams

from .base import DeviceNotAvailableError, RenderBackend
from .cpu import CPUBackend

if TYPE_CHECKING:
    pass

_BACKENDS: list[type[RenderBackend]] = []


class _CUDABackendPlaceholder:
    """Placeholder used when the CUDA backend module is not installed."""

    name = "cuda"

    def is_available(self) -> bool:
        return False

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray:
        raise NotImplementedError("CUDA backend is not available")


class _MLXBackendPlaceholder:
    """Placeholder used when the MLX backend module is not installed."""

    name = "mlx"

    def is_available(self) -> bool:
        return False

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray:
        raise NotImplementedError("MLX backend is not available")


def _load_backends() -> list[type[RenderBackend]]:
    if _BACKENDS:
        return _BACKENDS

    # CUDA first: covers Colab and local NVIDIA machines.
    try:
        from .cuda import CUDABackend

        _BACKENDS.append(CUDABackend)
    except Exception:
        _BACKENDS.append(_CUDABackendPlaceholder)

    # MLX second: Apple Silicon.
    try:
        from .mlx import MLXBackend

        _BACKENDS.append(MLXBackend)
    except Exception:
        _BACKENDS.append(_MLXBackendPlaceholder)

    _BACKENDS.append(CPUBackend)
    return _BACKENDS


def _available_backends() -> list[RenderBackend]:
    available: list[RenderBackend] = []
    for cls in _load_backends():
        backend = cls()
        if backend.is_available():
            available.append(backend)
    return available


def dispatch_backend(device: str) -> RenderBackend:
    """Return a render backend for the requested device.

    Args:
        device: One of "auto", "cpu", "cuda", "mlx".

    Raises:
        DeviceNotAvailableError: If an explicit GPU backend is unavailable.
        ValueError: If the device string is unknown.
    """
    if device == "cpu":
        return CPUBackend()

    if device == "auto":
        available = _available_backends()
        if available:
            return available[0]
        return CPUBackend()

    for cls in _load_backends():
        backend = cls()
        if backend.name == device:
            if not backend.is_available():
                raise DeviceNotAvailableError(
                    f"Backend '{device}' is not available on this machine"
                )
            return backend

    raise ValueError(f"Unknown device: {device}")


def render_with_backend(
    params: FractalParams,
    progress_callback: Callable[[float], None] | None = None,
) -> np.ndarray:
    """Convenience dispatcher that reads device from params."""
    requested = params.output_recipe.device
    backend = dispatch_backend(requested)
    try:
        return backend.render(params, progress_callback)
    except NotImplementedError:
        if requested == "auto":
            # Try next available backend.
            available = _available_backends()
            for b in available:
                if b.name == backend.name:
                    continue
                try:
                    return b.render(params, progress_callback)
                except NotImplementedError:
                    continue
        raise
