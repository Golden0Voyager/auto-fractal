"""Tests for the TIFF exporter."""

from pathlib import Path

import numpy as np
import tifffile
from models.schemas import CliffordParams
from services.exporter import export_tiff


def test_export_tiff_creates_16bit_file(tmp_path: Path) -> None:
    """Exporter creates a valid 16-bit RGB TIFF file."""
    intensity = np.linspace(0, 1, 64 * 64).reshape(64, 64).astype(np.float32)
    params = CliffordParams(
        equations={"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        output_recipe={"iterations": 1_000, "width": 64, "height": 64},
        color={"palette": "inferno", "background": [0.0, 0.0, 0.0]},
    )
    output_path = tmp_path / "test.tiff"

    result = export_tiff(intensity, params, output_path)

    assert result.exists()
    image = tifffile.imread(result)
    assert image.shape == (64, 64, 3)
    assert image.dtype == np.uint16
