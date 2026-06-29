from models.schemas import (
    CliffordParams,
    DeJongParams,
    FractalParams,
    GumowskiMiraParams,
    HopalongParams,
    IFSParams,
    IFSTransform,
    IkedaParams,
    LSystemParams,
    LSystemRule,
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
    # ── IFS 预设 ──
    "ifs_barnsley_fern": IFSParams(
        transforms=[
            IFSTransform(a=0.0, b=0.0, c=0.0, d=0.16, e=0.0, f=0.0, prob=0.01),
            IFSTransform(a=0.85, b=0.04, c=-0.04, d=0.85, e=0.0, f=1.6, prob=0.85),
            IFSTransform(a=0.2, b=-0.26, c=0.23, d=0.22, e=0.0, f=1.6, prob=0.07),
            IFSTransform(a=-0.15, b=0.28, c=0.26, d=0.24, e=0.0, f=0.44, prob=0.07),
        ],
        iterations=1_000_000,
        render={"zoom": 0.4, "offset_x": -0.1, "offset_y": -2.0},
        color={"palette": "viridis"},
    ),
    "ifs_sierpinski": IFSParams(
        transforms=[
            IFSTransform(a=0.5, b=0.0, c=0.0, d=0.5, e=0.0, f=0.0, prob=1.0 / 3),
            IFSTransform(a=0.5, b=0.0, c=0.0, d=0.5, e=0.5, f=0.0, prob=1.0 / 3),
            IFSTransform(a=0.5, b=0.0, c=0.0, d=0.5, e=0.25, f=0.5, prob=1.0 / 3),
        ],
        iterations=500_000,
        render={"zoom": 0.5, "offset_x": -0.35, "offset_y": -0.65},
        color={"palette": "inferno"},
    ),
    "ifs_dragon": IFSParams(
        transforms=[
            IFSTransform(a=0.5, b=-0.5, c=0.5, d=0.5, e=0.0, f=0.0, prob=0.5),
            IFSTransform(a=-0.5, b=-0.5, c=0.5, d=-0.5, e=1.0, f=0.0, prob=0.5),
        ],
        iterations=800_000,
        render={"zoom": 0.75, "offset_x": -0.3, "offset_y": -0.15},
        color={"palette": "plasma"},
    ),
    # ── L-System 预设 ──
    "lsystem_koch": LSystemParams(
        axiom="F",
        rules=[LSystemRule(symbol="F", replacement="F+F--F+F")],
        iterations=5,
        angle=60.0,
        step_length=5.0,
        starting_angle=0.0,
        render={"zoom": 0.4, "offset_x": 0.0, "offset_y": -1.65, "width": 1920, "height": 1080},
        color={"palette": "viridis"},
    ),
    "lsystem_sierpinski_arrowhead": LSystemParams(
        axiom="A",
        rules=[
            LSystemRule(symbol="A", replacement="B-A-B"),
            LSystemRule(symbol="B", replacement="A+B+A"),
        ],
        iterations=7,
        angle=60.0,
        step_length=2.0,
        starting_angle=0.0,
        draw_symbols="AB",
        render={"zoom": 0.3, "offset_x": 0.1, "offset_y": -1.0, "width": 1920, "height": 1080},
        color={"palette": "magma"},
    ),
    "lsystem_plant": LSystemParams(
        axiom="X",
        rules=[
            LSystemRule(symbol="X", replacement="F+[[X]-X]-F[-FX]+X"),
            LSystemRule(symbol="F", replacement="FF"),
        ],
        iterations=5,
        angle=25.0,
        step_length=3.0,
        starting_angle=90.0,
        draw_symbols="F",
        render={"zoom": 0.3, "offset_x": 0.0, "offset_y": -5.0, "width": 1920, "height": 1080},
        color={"palette": "viridis", "background": (0.02, 0.03, 0.01)},
    ),
    "lsystem_hilbert": LSystemParams(
        axiom="L",
        rules=[
            LSystemRule(symbol="L", replacement="+RF-LFL-FR+"),
            LSystemRule(symbol="R", replacement="-LF+RFR+FL-"),
        ],
        iterations=5,
        angle=90.0,
        step_length=3.0,
        starting_angle=0.0,
        draw_symbols="F",
        render={"zoom": 0.45, "offset_x": -0.05, "offset_y": -0.1, "width": 1920, "height": 1080},
        color={"palette": "plasma"},
    ),
    "lsystem_dragon": LSystemParams(
        axiom="FX",
        rules=[
            LSystemRule(symbol="X", replacement="X+YF+"),
            LSystemRule(symbol="Y", replacement="-FX-Y"),
        ],
        iterations=9,
        angle=90.0,
        step_length=2.0,
        starting_angle=0.0,
        draw_symbols="F",
        render={"zoom": 0.55, "offset_x": -0.15, "offset_y": -0.4, "width": 1920, "height": 1080},
        color={"palette": "inferno"},
    ),
}


def get_preset(name: str) -> FractalParams:
    """Return a named preset or the default."""
    return DEFAULT_PRESETS.get(name, CliffordParams()).model_copy()


def list_presets() -> list[str]:
    """Return available preset names."""
    return list(DEFAULT_PRESETS.keys())
