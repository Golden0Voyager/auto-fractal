"""Image export service for gallery-quality TIFF output."""

from pathlib import Path
from typing import Literal

import numpy as np
import tifffile
from models.schemas import FractalParams
from PIL import Image

# Adobe RGB (1998) profile bytes in compressed form are large; we embed an
# optional external profile file so the project can stay lightweight.
ADOBE_RGB_PROFILE_PATH = Path(__file__).parent.parent.parent / "assets" / "AdobeRGB1998.icc"

# TIFF tag number for embedded ICC profile data (TIFF spec tag 34675).
ICC_PROFILE_TIFF_TAG = 34675
# TIFF tag type UNDEFINED (binary data, per TIFF spec).
_TIFF_TYPE_UNDEFINED = 7


ExportFormat = Literal["tiff", "png"]



def _apply_palette(
    intensity: np.ndarray,
    palette_name: str,
    background: tuple[float, float, float],
) -> np.ndarray:
    """Map a grayscale intensity array to an RGB image using a palette."""
    height, width = intensity.shape
    rgb = np.zeros((height, width, 3), dtype=np.float32)

    if palette_name == "inferno":
        rgb[..., 0] = np.clip(intensity * 2.2, 0.0, 1.0)
        rgb[..., 1] = np.clip(intensity * 1.5 - 0.2, 0.0, 1.0)
        rgb[..., 2] = np.clip(intensity * 3.0 - 1.5, 0.0, 1.0)
    elif palette_name == "plasma":
        rgb[..., 0] = np.clip(intensity * 2.0, 0.0, 1.0)
        rgb[..., 1] = np.clip(intensity * 1.2 - 0.1, 0.0, 1.0)
        rgb[..., 2] = np.clip(intensity * 2.5 - 1.0, 0.0, 1.0)
    elif palette_name == "viridis":
        rgb[..., 0] = np.clip(intensity * 1.5 - 0.5, 0.0, 1.0)
        rgb[..., 1] = np.clip(intensity * 1.8 - 0.2, 0.0, 1.0)
        rgb[..., 2] = np.clip(intensity * 2.0, 0.0, 1.0)
    elif palette_name == "magma":
        rgb[..., 0] = np.clip(intensity * 2.5 - 0.5, 0.0, 1.0)
        rgb[..., 1] = np.clip(intensity * 1.5, 0.0, 1.0)
        rgb[..., 2] = np.clip(intensity * 2.0, 0.0, 1.0)
    else:
        rgb[..., 0] = intensity
        rgb[..., 1] = intensity
        rgb[..., 2] = intensity

    bg = np.array(background, dtype=np.float32).reshape(1, 1, 3)
    rgb = rgb * intensity[..., np.newaxis] + bg * (1.0 - intensity[..., np.newaxis])
    return np.clip(rgb, 0.0, 1.0)


def export_tiff(
    intensity: np.ndarray,
    params: FractalParams,
    output_path: Path,
) -> Path:
    """Export a 16-bit TIFF file with optional Adobe RGB ICC profile.

    Args:
        intensity: Grayscale intensity array in [0, 1].
        params: Canonical Clifford parameters (used for palette/background).
        output_path: Destination file path.

    Returns:
        The output file path.
    """
    rgb = _apply_palette(
        intensity,
        params.color.palette,
        params.color.background,
    )

    # Convert to 16-bit per channel (RGB, contiguous)
    uint16 = (rgb * 65535.0).astype(np.uint16)

    metadata: dict[str, object] = {
        "Software": "auto_fractal",
        "DocumentName": f"auto_fractal_{params.family}_{params.output_recipe.format}",
    }

    extratags: list[tuple[int, int, int, bytes, bool]] = []
    if ADOBE_RGB_PROFILE_PATH.exists():
        icc_bytes = ADOBE_RGB_PROFILE_PATH.read_bytes()
        extratags.append((ICC_PROFILE_TIFF_TAG, _TIFF_TYPE_UNDEFINED, len(icc_bytes), icc_bytes, True))

    output_path.parent.mkdir(parents=True, exist_ok=True)
    tifffile.imwrite(
        output_path,
        uint16,
        photometric="rgb",
        metadata=metadata,
        extratags=extratags,
    )
    return output_path


def export_png(
    intensity: np.ndarray,
    params: FractalParams,
    output_path: Path,
) -> Path:
    """Export an 8-bit sRGB PNG file.

    Args:
        intensity: Grayscale intensity array in [0, 1].
        params: Canonical Clifford parameters (used for palette/background).
        output_path: Destination file path.

    Returns:
        The output file path.
    """
    rgb = _apply_palette(
        intensity,
        params.color.palette,
        params.color.background,
    )

    uint8 = (np.clip(rgb, 0.0, 1.0) * 255.0).astype(np.uint8)
    image = Image.fromarray(uint8)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    image.save(output_path, format="PNG")
    return output_path
