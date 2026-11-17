"""Compare browser preview and offline export for visual parity."""

from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent / "outputs" / "parity"


def normalized_luminance(path: Path) -> tuple[np.ndarray, np.ndarray]:
    image = Image.open(path).convert("RGB").resize((256, 256), Image.Resampling.LANCZOS)
    rgb = np.asarray(image, dtype=np.float64) / 255.0
    luminance = rgb @ np.array([0.2126, 0.7152, 0.0722])
    normalized = (luminance - luminance.mean()) / max(luminance.std(), 1e-12)
    return rgb, normalized


def main() -> None:
    preview_rgb, preview = normalized_luminance(ROOT / "preview.png")
    export_rgb, export = normalized_luminance(ROOT / "export.png")
    correlation = float(np.mean(preview * export))
    luminance_mae = float(np.mean(np.abs(preview - export)))
    color_mae = float(np.mean(np.abs(preview_rgb - export_rgb)))
    preview_mask = preview > np.percentile(preview, 90)
    export_mask = export > np.percentile(export, 90)
    mask_iou = float(np.logical_and(preview_mask, export_mask).sum() / np.logical_or(preview_mask, export_mask).sum())
    print(f"luminance_correlation={correlation:.4f} (target >= 0.85)")
    print(f"normalized_luminance_mae={luminance_mae:.4f}")
    print(f"color_mae={color_mae:.4f}")
    print(f"bright_structure_iou={mask_iou:.4f} (target >= 0.55)")
    if correlation < 0.85 or mask_iou < 0.55:
        raise SystemExit("FAIL: preview and export differ beyond the visual parity budget")
    print("PASS: preview and export are within the visual parity budget")


if __name__ == "__main__":
    main()
