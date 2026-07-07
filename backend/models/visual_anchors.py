from typing import TypedDict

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


class VisualAnchor(TypedDict):
    """A built-in visual anchor with typed fractal parameters."""

    id: str
    name: str
    family: str
    params: FractalParams


def _anchor(aid: str, name: str, params: FractalParams) -> VisualAnchor:
    return {"id": aid, "name": name, "family": params.family, "params": params}


VISUAL_ANCHORS: dict[str, VisualAnchor] = {
    "clifford_classic": _anchor("clifford_classic", "Clifford 经典", CliffordParams()),
    "clifford_coral": _anchor(
        "clifford_coral",
        "Clifford 珊瑚 (海葵)",
        CliffordParams(
            equations={"a": -1.7, "b": 1.5, "c": -0.6, "d": 1.2},
            color={"palette": "plasma", "background": (0.02, 0.02, 0.05)},
        ),
    ),
    "clifford_neural": _anchor(
        "clifford_neural",
        "Clifford 神经网络",
        CliffordParams(
            equations={"a": 1.6, "b": -1.7, "c": 1.0, "d": 1.5},
            color={"palette": "inferno", "background": (0.0, 0.0, 0.0)},
        ),
    ),
    "dejong_classic": _anchor("dejong_classic", "De Jong 经典", DeJongParams()),
    "dejong_cosmic": _anchor(
        "dejong_cosmic",
        "De Jong 宇宙螺旋",
        DeJongParams(
            equations={"a": -2.24, "b": -0.65, "c": 2.43, "d": -2.43},
            color={"palette": "viridis", "background": (0.0, 0.0, 0.0)},
        ),
    ),
    "svensson_classic": _anchor("svensson_classic", "Svensson 经典", SvenssonParams()),
    "svensson_spidery": _anchor(
        "svensson_spidery",
        "Svensson 丝网触角",
        SvenssonParams(
            equations={"a": -1.4, "b": 1.5, "c": 2.0, "d": -1.8},
            color={"palette": "magma", "background": (0.01, 0.01, 0.02)},
        ),
    ),
    "clifford_botanical_fern": _anchor(
        "clifford_botanical_fern",
        "Clifford 羊齿蕨叶 (植物)",
        CliffordParams(
            equations={"a": -1.8, "b": -1.3, "c": -1.9, "d": -1.4},
            color={"palette": "viridis", "background": (0.01, 0.02, 0.01)},
            view={"zoom": 1.2},
        ),
    ),
    "svensson_octopus_tentacle": _anchor(
        "svensson_octopus_tentacle",
        "Svensson 卷曲吸盘 (章鱼)",
        SvenssonParams(
            equations={"a": -1.9, "b": 1.6, "c": -1.4, "d": 2.0},
            color={"palette": "magma", "background": (0.01, 0.01, 0.02)},
            view={"zoom": 1.5},
        ),
    ),
    "gumowskimira_classic": _anchor("gumowskimira_classic", "Gumowski-Mira 经典", GumowskiMiraParams()),
    "gumowskimira_biomorph": _anchor(
        "gumowskimira_biomorph",
        "Gumowski-Mira 生物拟态",
        GumowskiMiraParams(
            equations={"a": 0.01, "b": 0.99, "c": -0.1, "d": 1.0},
            color={"palette": "plasma", "background": (0.02, 0.01, 0.03)},
            view={"zoom": 1.0},
        ),
    ),
    "hopalong_classic": _anchor("hopalong_classic", "Hopalong 经典", HopalongParams()),
    "hopalong_nebula": _anchor(
        "hopalong_nebula",
        "Hopalong 璀璨星云",
        HopalongParams(
            equations={"a": 2.0, "b": 1.0, "c": 0.0, "d": 0.0},
            color={"palette": "inferno", "background": (0.0, 0.0, 0.0)},
            view={"zoom": 1.5},
        ),
    ),
    "ikeda_classic": _anchor("ikeda_classic", "Ikeda 经典", IkedaParams()),
    "ikeda_silk": _anchor(
        "ikeda_silk",
        "Ikeda 丝绸水墨",
        IkedaParams(
            equations={"a": 0.4, "b": 6.0, "c": 1.0, "d": 0.9},
            color={"palette": "viridis", "background": (0.0, 0.0, 0.0)},
            view={"zoom": 1.2},
        ),
    ),
    "ifs_barnsley_fern": _anchor(
        "ifs_barnsley_fern",
        "IFS 巴恩斯利蕨叶",
        IFSParams(
            transforms=[
                IFSTransform(a=0.0, b=0.0, c=0.0, d=0.16, e=0.0, f=0.0, prob=0.01),
                IFSTransform(a=0.85, b=0.04, c=-0.04, d=0.85, e=0.0, f=1.6, prob=0.85),
                IFSTransform(a=0.2, b=-0.26, c=0.23, d=0.22, e=0.0, f=1.6, prob=0.07),
                IFSTransform(a=-0.15, b=0.28, c=0.26, d=0.24, e=0.0, f=0.44, prob=0.07),
            ],
            iterations=1_000_000,
            view={"zoom": 0.4, "offset_x": -0.1, "offset_y": -2.0},
            color={"palette": "viridis"},
        ),
    ),
    "ifs_sierpinski": _anchor(
        "ifs_sierpinski",
        "IFS 谢尔宾斯基三角",
        IFSParams(
            transforms=[
                IFSTransform(a=0.5, b=0.0, c=0.0, d=0.5, e=0.0, f=0.0, prob=1.0 / 3),
                IFSTransform(a=0.5, b=0.0, c=0.0, d=0.5, e=0.5, f=0.0, prob=1.0 / 3),
                IFSTransform(a=0.5, b=0.0, c=0.0, d=0.5, e=0.25, f=0.5, prob=1.0 / 3),
            ],
            iterations=500_000,
            view={"zoom": 0.5, "offset_x": -0.35, "offset_y": -0.65},
            color={"palette": "inferno"},
        ),
    ),
    "ifs_dragon": _anchor(
        "ifs_dragon",
        "IFS 龙形曲线",
        IFSParams(
            transforms=[
                IFSTransform(a=0.5, b=-0.5, c=0.5, d=0.5, e=0.0, f=0.0, prob=0.5),
                IFSTransform(a=-0.5, b=-0.5, c=0.5, d=-0.5, e=1.0, f=0.0, prob=0.5),
            ],
            iterations=800_000,
            view={"zoom": 0.75, "offset_x": -0.3, "offset_y": -0.15},
            color={"palette": "plasma"},
        ),
    ),
    "lsystem_koch": _anchor(
        "lsystem_koch",
        "L-System 科赫雪花",
        LSystemParams(
            axiom="F",
            rules=[LSystemRule(symbol="F", replacement="F+F--F+F")],
            iterations=5,
            angle=60.0,
            step_length=5.0,
            starting_angle=0.0,
            view={"zoom": 0.4, "offset_x": 0.0, "offset_y": -1.65},
            output_recipe={"width": 1920, "height": 1080},
            color={"palette": "viridis"},
        ),
    ),
    "lsystem_sierpinski_arrowhead": _anchor(
        "lsystem_sierpinski_arrowhead",
        "L-System 谢尔宾斯基箭头",
        LSystemParams(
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
            view={"zoom": 0.3, "offset_x": 0.1, "offset_y": -1.0},
            output_recipe={"width": 1920, "height": 1080},
            color={"palette": "magma"},
        ),
    ),
    "lsystem_plant": _anchor(
        "lsystem_plant",
        "L-System 分形植物",
        LSystemParams(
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
            view={"zoom": 0.3, "offset_x": 0.0, "offset_y": -5.0},
            output_recipe={"width": 1920, "height": 1080},
            color={"palette": "viridis", "background": (0.02, 0.03, 0.01)},
        ),
    ),
    "lsystem_hilbert": _anchor(
        "lsystem_hilbert",
        "L-System 希尔伯特曲线",
        LSystemParams(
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
            view={"zoom": 0.45, "offset_x": -0.05, "offset_y": -0.1},
            output_recipe={"width": 1920, "height": 1080},
            color={"palette": "plasma"},
        ),
    ),
    "lsystem_dragon": _anchor(
        "lsystem_dragon",
        "L-System 龙形曲线",
        LSystemParams(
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
            view={"zoom": 0.55, "offset_x": -0.15, "offset_y": -0.4},
            output_recipe={"width": 1920, "height": 1080},
            color={"palette": "inferno"},
        ),
    ),
}


def get_visual_anchor(aid: str) -> VisualAnchor | None:
    """Return a named visual anchor, or None if the ID is unknown."""
    anchor = VISUAL_ANCHORS.get(aid)
    if anchor is None:
        return None
    return {
        "id": anchor["id"],
        "name": anchor["name"],
        "family": anchor["family"],
        "params": anchor["params"].model_copy(),
    }


def list_visual_anchors() -> list[VisualAnchor]:
    """Return all visual anchors."""
    return [
        {"id": a["id"], "name": a["name"], "family": a["family"], "params": a["params"].model_copy()}
        for a in VISUAL_ANCHORS.values()
    ]
