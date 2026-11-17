"""Run a reproducible Clifford CPU/GPU benchmark on a CUDA-equipped host."""

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "backend"))

from models.schemas import CliffordParams  # noqa: E402
from PIL import Image  # noqa: E402
from services.exporter import export_png  # noqa: E402

from modules.render_backends.cpu import CPUBackend  # noqa: E402
from modules.render_backends.cuda import CUDABackend, probe_cuda  # noqa: E402
from modules.render_backends.validation import compare_histograms  # noqa: E402


def _arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--iterations", type=int, default=2_000_000)
    parser.add_argument("--width", type=int, default=256)
    parser.add_argument("--height", type=int, default=256)
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT / "outputs" / "cuda-clifford-benchmark",
    )
    return parser.parse_args()


def _tone_map(histogram: np.ndarray) -> np.ndarray:
    normalized = histogram.astype(np.float32) / max(float(histogram.max()), 1.0)
    return np.power(normalized, 0.5).astype(np.float32)


def main() -> None:
    args = _arguments()
    availability = probe_cuda()
    if not availability.available:
        raise SystemExit(f"CUDA 基准无法运行：{availability.detail}")

    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    params = CliffordParams(
        output_recipe={
            "iterations": args.iterations,
            "width": args.width,
            "height": args.height,
            "dpi": 300,
            "format": "png",
            "color_space": "sRGB",
        },
        view={"gamma": 2.0, "exposure": 3.0, "splat_mode": "binning"},
    )

    started = time.perf_counter()
    cpu = CPUBackend().render(params)
    cpu_seconds = time.perf_counter() - started

    cuda = CUDABackend()
    started = time.perf_counter()
    gpu = cuda.render(params)
    gpu_seconds = time.perf_counter() - started
    gpu_repeat = cuda.render(params)
    deterministic = bool(np.array_equal(gpu, gpu_repeat))
    metrics = compare_histograms(cpu, gpu)

    export_png(_tone_map(cpu), params, output / "cpu.png")
    export_png(_tone_map(gpu), params, output / "cuda.png")
    with Image.open(output / "cuda.png") as image:
        dpi = [float(value) for value in image.info["dpi"]]
        has_icc = bool(image.info.get("icc_profile"))

    passed = (
        deterministic
        and metrics["luminance_correlation"] >= 0.99
        and metrics["normalized_luminance_mae"] <= 0.05
        and metrics["bright_structure_iou"] >= 0.95
        and metrics["ssim"] >= 0.99
        and has_icc
    )
    report = {
        "passed": passed,
        "cuda": availability.detail,
        "family": params.family,
        "iterations": args.iterations,
        "width": args.width,
        "height": args.height,
        "deterministic": deterministic,
        "cpu_seconds": cpu_seconds,
        "gpu_seconds": gpu_seconds,
        "speedup": cpu_seconds / max(gpu_seconds, 1e-12),
        "metrics": metrics,
        "png": {"dpi": dpi, "has_icc": has_icc},
    }
    (output / "report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if not passed:
        raise SystemExit("CUDA 基准未达到 CPU 视觉一致性或确定性要求")


if __name__ == "__main__":
    main()
