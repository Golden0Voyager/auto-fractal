"""Clifford attractor model utilities."""

from models.schemas import CliffordParams

DEFAULT_PRESETS: dict[str, CliffordParams] = {
    "classic": CliffordParams(),
    "coral": CliffordParams(
        equations={"a": -1.7, "b": 1.5, "c": -0.6, "d": 1.2},
        color={"palette": "plasma", "background": (0.02, 0.02, 0.05)},
    ),
    "neural": CliffordParams(
        equations={"a": 1.6, "b": -1.7, "c": 1.0, "d": 1.5},
        color={"palette": "inferno", "background": (0.0, 0.0, 0.0)},
    ),
}


def get_preset(name: str) -> CliffordParams:
    """Return a named preset or the default."""
    return DEFAULT_PRESETS.get(name, CliffordParams()).model_copy()


def list_presets() -> list[str]:
    """Return available preset names."""
    return list(DEFAULT_PRESETS.keys())
