"""Image export service for gallery-quality TIFF output."""

from pathlib import Path
from typing import Literal

import numpy as np
import tifffile
from models.schemas import FractalParams
from PIL import Image
from services.color_management import convert_srgb_to, load_icc_profile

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
    """Export a 16-bit TIFF with real color conversion, DPI, and ICC metadata."""
    recipe = params.output_recipe
    rgb = _apply_palette(
        intensity,
        params.color.palette,
        params.color.background,
    )
    converted = convert_srgb_to(rgb, recipe.color_space)
    uint16 = (converted * 65535.0).astype(np.uint16)
    icc_bytes = load_icc_profile(recipe.color_space)

    metadata: dict[str, object] = {
        "Software": "auto_fractal",
        "DocumentName": f"auto_fractal_{params.family}_{recipe.format}",
    }
    extratags = [
        (ICC_PROFILE_TIFF_TAG, _TIFF_TYPE_UNDEFINED, len(icc_bytes), icc_bytes, True),
    ]

    output_path.parent.mkdir(parents=True, exist_ok=True)
    tifffile.imwrite(
        output_path,
        uint16,
        photometric="rgb",
        resolution=(recipe.dpi, recipe.dpi),
        resolutionunit="INCH",
        metadata=metadata,
        extratags=extratags,
    )
    return output_path


def export_png(
    intensity: np.ndarray,
    params: FractalParams,
    output_path: Path,
) -> Path:
    """Export an 8-bit PNG with real color conversion, DPI, and ICC metadata."""
    recipe = params.output_recipe
    rgb = _apply_palette(
        intensity,
        params.color.palette,
        params.color.background,
    )
    converted = convert_srgb_to(rgb, recipe.color_space)
    uint8 = (np.clip(converted, 0.0, 1.0) * 255.0).astype(np.uint8)
    image = Image.fromarray(uint8)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    image.save(
        output_path,
        format="PNG",
        dpi=(recipe.dpi, recipe.dpi),
        icc_profile=load_icc_profile(recipe.color_space),
    )
    return output_path
