"""Offline rendering orchestration service."""

from collections.abc import Callable
from pathlib import Path
from typing import Literal

import numpy as np
from config import settings
from models.schemas import FractalParams

from modules.render_backends.dispatcher import render_with_backend


def _gaussian_kernel_1d(sigma: float) -> np.ndarray:
    """Return a normalized 1-D Gaussian kernel for separable convolution."""
    if sigma <= 0.0:
        return np.ones(1, dtype=np.float64)
    radius = max(1, int(np.ceil(sigma * 3.0)))
    x = np.arange(-radius, radius + 1, dtype=np.float64)
    kernel = np.exp(-(x * x) / (2.0 * sigma * sigma))
    kernel /= kernel.sum()
    return kernel


def _gaussian_blur_histogram(hist: np.ndarray, sigma: float = 1.0) -> np.ndarray:
    """Apply a lightweight separable Gaussian blur to a density histogram.

    The histogram is converted to float64 so fractional kernel weights do not
    lose precision.  Nearest-edge padding avoids darkening at the borders.
    """
    kernel = _gaussian_kernel_1d(sigma)
    pad = len(kernel) // 2
    blurred = hist.astype(np.float64, copy=True)

    # Horizontal pass.
    padded = np.pad(blurred, ((0, 0), (pad, pad)), mode="edge")
    blurred = np.apply_along_axis(
        lambda row: np.convolve(row, kernel, mode="valid"),
        axis=1,
        arr=padded,
    )

    # Vertical pass.
    padded = np.pad(blurred, ((pad, pad), (0, 0)), mode="edge")
    blurred = np.apply_along_axis(
        lambda col: np.convolve(col, kernel, mode="valid"),
        axis=0,
        arr=padded,
    )

    return blurred


def render_params(
    params: FractalParams,
    progress_callback: Callable[[float], None] | None = None,
) -> np.ndarray:
    """Render an attractor from canonical parameters using the configured backend.

    Args:
        params: Canonical parameters.
        progress_callback: Optional callback invoked with 0.0-1.0 progress.

    Returns:
        2D float32 array in the range [0, 1] with shape
        (output_recipe.height, output_recipe.width).
    """
    raw = render_with_backend(params, progress_callback)
    # L-System returns already-tonemapped RGB; skip density post-processing.
    if params.family == "lsystem":
        return raw

    if params.view.splat_mode == "gaussian":
        raw = _gaussian_blur_histogram(raw)

    max_val = float(np.max(raw))
    if max_val <= 0.0:
        return np.zeros(
            (params.output_recipe.height, params.output_recipe.width),
            dtype=np.float32,
        )

    normalized = raw.astype(np.float32) / max_val
    normalized = np.power(
        normalized * params.view.exposure, 1.0 / params.view.gamma
    )
    return np.clip(normalized, 0.0, 1.0)


def get_output_path(job_id: str, format: Literal["tiff", "png"] = "tiff") -> Path:
    """Return the filesystem path for a render output file."""
    extension = ".tiff" if format == "tiff" else ".png"
    return settings.outputs_path / f"{job_id}{extension}"
