"""Validate the committed Colab CUDA benchmark entry point."""

import json
from pathlib import Path


def _notebook() -> dict:
    path = (
        Path(__file__).resolve().parent.parent.parent
        / "notebooks"
        / "auto_fractal_cuda_clifford_benchmark.ipynb"
    )
    return json.loads(path.read_text(encoding="utf-8"))


def test_colab_notebook_requests_gpu_and_has_clean_outputs() -> None:
    notebook = _notebook()
    assert notebook["nbformat"] == 4
    assert notebook["metadata"]["accelerator"] == "GPU"
    assert all("outputs" not in cell or not cell["outputs"] for cell in notebook["cells"])


def test_colab_notebook_uses_shared_benchmark_and_gpu_dependencies() -> None:
    notebook = _notebook()
    source = "\n".join(
        line
        for cell in notebook["cells"]
        for line in cell["source"]
    )
    assert "uv sync --group render --group gpu" in source
    assert "scripts/cuda_clifford_benchmark.py" in source
    assert "report['passed']" in source
    assert "DPI／ICC" in source
