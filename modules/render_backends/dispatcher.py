"""Select an offline render backend while keeping CPU as the safe default."""

from collections.abc import Callable

import numpy as np
from models.schemas import FractalParams

from modules.render_backends.base import DeviceNotAvailableError, RenderBackend
from modules.render_backends.cpu import CPUBackend
from modules.render_backends.cuda import CUDABackend, probe_cuda


def dispatch_backend(device: str = "cpu") -> RenderBackend:
    """Return a backend while keeping the CPU golden path as the default."""
    if device in {"cpu", "auto"}:
        # Auto stays on CPU until every family has a verified GPU equivalent.
        return CPUBackend()

    if device == "cuda":
        availability = probe_cuda()
        if not availability.available:
            raise DeviceNotAvailableError(availability.detail)
        return CUDABackend()

    if device == "mlx":
        raise DeviceNotAvailableError("MLX 渲染后端尚未接入")
    raise ValueError(f"未知渲染设备：{device}")


def render_with_backend(
    params: FractalParams,
    progress_callback: Callable[[float], None] | None = None,
    device: str = "cpu",
) -> np.ndarray:
    """Render through the selected backend with one shared entry point."""
    backend = dispatch_backend(device)
    return backend.render(params, progress_callback)
