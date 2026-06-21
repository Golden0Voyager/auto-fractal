"""Offline rendering orchestration service."""

from collections.abc import Callable
from pathlib import Path
from typing import Literal

import numpy as np
from config import settings
from models.schemas import CliffordParams

from modules.clifford.offline import render_clifford


def render_params(
    params: CliffordParams,
    progress_callback: Callable[[float], None] | None = None,
) -> np.ndarray:
    """Render a Clifford attractor from canonical parameters.

    Args:
        params: Canonical Clifford parameters.
        progress_callback: Optional callback invoked with 0.0-1.0 progress.

    Returns:
        2D float32 array in the range [0, 1] with shape
        (render.height, render.width).
    """
    hist = render_clifford(
        a=params.equations.a,
        b=params.equations.b,
        c=params.equations.c,
        d=params.equations.d,
        width=params.render.width,
        height=params.render.height,
        iterations=params.render.iterations,
        zoom=params.render.zoom,
        offset_x=params.render.offset_x,
        offset_y=params.render.offset_y,
        progress_callback=progress_callback,
    )

    max_val = float(np.max(hist))
    if max_val <= 0.0:
        return np.zeros((params.render.height, params.render.width), dtype=np.float32)

    normalized = hist.astype(np.float32) / max_val
    normalized = np.power(normalized * params.render.exposure, params.render.gamma)
    return np.clip(normalized, 0.0, 1.0)


def get_output_path(job_id: str, format: Literal["tiff", "png"] = "tiff") -> Path:
    """Return the filesystem path for a render output file."""
    extension = ".tiff" if format == "tiff" else ".png"
    return settings.outputs_path / f"{job_id}{extension}"
