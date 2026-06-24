from models.schemas import (
    CliffordParams,
    DeJongParams,
    FractalParams,
    GumowskiMiraParams,
    HopalongParams,
    IkedaParams,
    SvenssonParams,
)

DEFAULT_PRESETS: dict[str, FractalParams] = {
    "classic": CliffordParams(),
    "coral": CliffordParams(
        equations={"a": -1.7, "b": 1.5, "c": -0.6, "d": 1.2},
        color={"palette": "plasma", "background": (0.02, 0.02, 0.05)},
    ),
    "neural": CliffordParams(
        equations={"a": 1.6, "b": -1.7, "c": 1.0, "d": 1.5},
        color={"palette": "inferno", "background": (0.0, 0.0, 0.0)},
    ),
    "dejong_classic": DeJongParams(),
    "dejong_cosmic": DeJongParams(
        equations={"a": -2.24, "b": -0.65, "c": 2.43, "d": -2.43},
        color={"palette": "viridis", "background": (0.0, 0.0, 0.0)},
    ),
    "svensson_classic": SvenssonParams(),
    "svensson_spidery": SvenssonParams(
        equations={"a": -1.4, "b": 1.5, "c": 2.0, "d": -1.8},
        color={"palette": "magma", "background": (0.01, 0.01, 0.02)},
    ),
    "botanical_fern": CliffordParams(
        equations={"a": -1.8, "b": -1.3, "c": -1.9, "d": -1.4},
        color={"palette": "viridis", "background": (0.01, 0.02, 0.01)},
        render={"zoom": 1.2},
    ),
    "octopus_tentacle": SvenssonParams(
        equations={"a": -1.9, "b": 1.6, "c": -1.4, "d": 2.0},
        color={"palette": "magma", "background": (0.01, 0.01, 0.02)},
        render={"zoom": 1.5},
    ),
    "gumowskimira_classic": GumowskiMiraParams(),
    "gumowskimira_biomorph": GumowskiMiraParams(
        equations={"a": 0.01, "b": 0.99, "c": -0.1, "d": 1.0},
        color={"palette": "plasma", "background": (0.02, 0.01, 0.03)},
        render={"zoom": 1.0},
    ),
    "hopalong_classic": HopalongParams(),
    "hopalong_nebula": HopalongParams(
        equations={"a": 2.0, "b": 1.0, "c": 0.0, "d": 0.0},
        color={"palette": "inferno", "background": (0.0, 0.0, 0.0)},
        render={"zoom": 1.5},
    ),
    "ikeda_classic": IkedaParams(),
    "ikeda_silk": IkedaParams(
        equations={"a": 0.4, "b": 6.0, "c": 1.0, "d": 0.9},
        color={"palette": "viridis", "background": (0.0, 0.0, 0.0)},
        render={"zoom": 1.2},
    ),
}


def get_preset(name: str) -> FractalParams:
    """Return a named preset or the default."""
    return DEFAULT_PRESETS.get(name, CliffordParams()).model_copy()


def list_presets() -> list[str]:
    """Return available preset names."""
    return list(DEFAULT_PRESETS.keys())
