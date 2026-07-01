"""Offline rendering orchestration service."""

from collections.abc import Callable
from pathlib import Path
from typing import Literal

import numpy as np
from config import settings
from models.schemas import FractalParams

from modules.clifford.offline import render_clifford
from modules.dejong.offline import render_dejong
from modules.gumowskimira.offline import render_gumowskimira
from modules.hopalong.offline import render_hopalong
from modules.ifs.offline import render_ifs
from modules.ikeda.offline import render_ikeda
from modules.lsystem.offline import render_lsystem
from modules.svensson.offline import render_svensson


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
    """Render an attractor from canonical parameters.

    Args:
        params: Canonical parameters.
        progress_callback: Optional callback invoked with 0.0-1.0 progress.

    Returns:
        2D float32 array in the range [0, 1] with shape
        (output_recipe.height, output_recipe.width).
    """
    # L-System returns RGB directly — handle before the density-histogram path.
    if params.family == "lsystem":
        return render_lsystem(
            axiom=params.axiom,
            rules=[r.model_dump() for r in params.rules],
            iterations=params.iterations,
            angle=params.angle,
            step_length=params.step_length,
            starting_angle=params.starting_angle,
            draw_symbols=params.draw_symbols,
            push_pop_symbols=params.push_pop_symbols,
            turn_symbols=params.turn_symbols.model_dump(),
            width=params.output_recipe.width,
            height=params.output_recipe.height,
            zoom=params.render.zoom,
            offset_x=params.render.offset_x,
            offset_y=params.render.offset_y,
            gamma=params.render.gamma,
            exposure=params.render.exposure,
            color=params.color.model_dump(),
            progress_callback=progress_callback,
        )

    if params.family == "clifford":
        render_fn = render_clifford
    elif params.family == "dejong":
        render_fn = render_dejong
    elif params.family == "svensson":
        render_fn = render_svensson
    elif params.family == "gumowskimira":
        render_fn = render_gumowskimira
    elif params.family == "hopalong":
        render_fn = render_hopalong
    elif params.family == "ifs":
        render_fn = render_ifs
    elif params.family == "ikeda":
        render_fn = render_ikeda
    else:
        raise ValueError(f"Unknown attractor family: {params.family}")

    if params.family == "ifs":
        hist = render_fn(
            transforms=[t.model_dump() for t in params.transforms],
            width=params.output_recipe.width,
            height=params.output_recipe.height,
            iterations=params.iterations,
            zoom=params.render.zoom,
            offset_x=params.render.offset_x,
            offset_y=params.render.offset_y,
            progress_callback=progress_callback,
        )
    else:
        hist = render_fn(
            a=params.equations.a,
            b=params.equations.b,
            c=params.equations.c,
            d=params.equations.d,
            width=params.output_recipe.width,
            height=params.output_recipe.height,
            iterations=params.output_recipe.iterations,
            zoom=params.render.zoom,
            offset_x=params.render.offset_x,
            offset_y=params.render.offset_y,
            progress_callback=progress_callback,
        )

    if params.render.splat_mode == "gaussian":
        hist = _gaussian_blur_histogram(hist)

    max_val = float(np.max(hist))
    if max_val <= 0.0:
        return np.zeros((params.output_recipe.height, params.output_recipe.width), dtype=np.float32)

    normalized = hist.astype(np.float32) / max_val
    normalized = np.power(normalized * params.render.exposure, 1.0 / params.render.gamma)
    return np.clip(normalized, 0.0, 1.0)


def get_output_path(job_id: str, format: Literal["tiff", "png"] = "tiff") -> Path:
    """Return the filesystem path for a render output file."""
    extension = ".tiff" if format == "tiff" else ".png"
    return settings.outputs_path / f"{job_id}{extension}"
