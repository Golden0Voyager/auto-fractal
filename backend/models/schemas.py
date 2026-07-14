"""Shared Pydantic schemas for auto_fractal parameters."""

from enum import Enum
from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field, model_validator


class AttractorEquations(BaseModel):
    """Attractor equation parameters."""

    a: float = Field(ge=-20.0, le=20.0, default=-1.4)
    b: float = Field(ge=-20.0, le=20.0, default=1.6)
    c: float = Field(ge=-20.0, le=20.0, default=1.0)
    d: float = Field(ge=-20.0, le=20.0, default=0.7)


class OutputRecipe(BaseModel):
    """Final output technical configuration (decoupled from view params)."""

    iterations: int = Field(ge=1_000, le=500_000_000, default=10_000_000)
    width: int = Field(ge=64, le=8192, default=1920)
    height: int = Field(ge=64, le=8192, default=1080)
    dpi: int = Field(ge=72, le=600, default=300)
    format: Literal["tiff", "png"] = Field(default="tiff")
    color_space: Literal["sRGB", "AdobeRGB", "DisplayP3"] = Field(default="sRGB")
    device: Literal["auto", "cpu", "cuda", "mlx"] = Field(default="auto")


class View(BaseModel):
    """View parameters that control how the fractal is observed."""

    zoom: float = Field(ge=0.1, le=10.0, default=1.0)
    offset_x: float = Field(default=0.0)
    offset_y: float = Field(default=0.0)
    gamma: float = Field(ge=0.1, le=5.0, default=2.0)
    exposure: float = Field(ge=0.1, le=10.0, default=3.0)
    splat_mode: Literal["gaussian", "binning"] = Field(default="gaussian")

    @model_validator(mode="before")
    @classmethod
    def _drop_legacy_output_fields(cls, data: dict) -> dict:
        if not isinstance(data, dict):
            return data
        data = dict(data)
        for key in ("iterations", "width", "height", "format"):
            data.pop(key, None)
        return data


class LSystemView(BaseModel):
    """View parameters for L-System (no splat_mode)."""

    zoom: float = Field(ge=0.1, le=10.0, default=1.0)
    offset_x: float = Field(default=0.0)
    offset_y: float = Field(default=0.0)
    gamma: float = Field(ge=0.1, le=5.0, default=2.0)
    exposure: float = Field(ge=0.1, le=10.0, default=3.0)

    @model_validator(mode="before")
    @classmethod
    def _drop_legacy_output_fields(cls, data: dict) -> dict:
        if not isinstance(data, dict):
            return data
        data = dict(data)
        for key in ("iterations", "width", "height", "format", "splat_mode"):
            data.pop(key, None)
        return data


class ColorSettings(BaseModel):
    """Color and palette settings."""

    palette: Literal["inferno", "viridis", "plasma", "magma", "custom"] = Field(
        default="inferno"
    )
    background: tuple[float, float, float] = Field(default=(0.0, 0.0, 0.0))
    foreground: tuple[float, float, float] = Field(default=(1.0, 1.0, 1.0))
    blend_mode: Literal[
        "normal", "multiply", "screen", "lighten", "darken", "invert"
    ] = Field(default="normal", alias="blendMode")


PreviewQuality = Literal["draft", "balanced", "refined"]


class PreviewSettings(BaseModel):
    """Frontend-only preview display settings (not used for offline rendering)."""

    density: float = Field(ge=0.1, le=10.0, default=5.0)
    chaos: float = Field(ge=0.0, le=1.0, default=0.5)
    quality: PreviewQuality = Field(default="balanced")


def _migrate_legacy_param_fields(data: Any) -> Any:
    """Migrate legacy payloads: output fields move to ``output_recipe``,
    and the ``render`` key is renamed to ``view``.
    """
    if not isinstance(data, dict):
        return data
    data = dict(data)

    # Prefer the new ``view`` key if both are present.
    if "view" in data and "render" in data:
        data.pop("render", None)
        return data

    if "render" in data:
        render = data["render"]
        if isinstance(render, dict):
            render = dict(render)
            recipe = data.get("output_recipe") or {}
            if isinstance(recipe, OutputRecipe):
                recipe = recipe.model_dump()
            elif not isinstance(recipe, dict):
                recipe = {}
            migrated = {
                "iterations": render.pop("iterations", None),
                "width": render.pop("width", None),
                "height": render.pop("height", None),
                "format": render.pop("format", None),
            }
            merged = {k: v for k, v in migrated.items() if v is not None}
            for k, v in recipe.items():
                if v is not None:
                    merged[k] = v
            if merged:
                data["output_recipe"] = merged
            data["render"] = render
        data["view"] = data.pop("render")

    return data


def _migrate_legacy_keyframe_param_fields(data: Any) -> Any:
    """Migrate legacy keyframe payloads: rename ``render`` to ``view``.

    Keyframes do not carry an ``output_recipe``; output fields inside the
    legacy ``render`` object are simply dropped so that ``KeyframeView`` does
    not fail on unknown fields.
    """
    if not isinstance(data, dict):
        return data
    data = dict(data)

    if "view" in data and "render" in data:
        data.pop("render", None)
        return data

    if "render" in data:
        render = data["render"]
        if isinstance(render, dict):
            render = dict(render)
            for key in ("iterations", "width", "height", "format"):
                render.pop(key, None)
            data["render"] = render
        data["view"] = data.pop("render")

    return data


class CliffordParams(BaseModel):
    """Canonical parameter model for Clifford attractor."""

    family: Literal["clifford"] = "clifford"
    version: Literal["1.0.0"] = "1.0.0"
    equations: AttractorEquations = Field(default_factory=AttractorEquations)
    view: View = Field(default_factory=View)
    output_recipe: OutputRecipe = Field(default_factory=OutputRecipe)
    color: ColorSettings = Field(default_factory=ColorSettings)
    preview: PreviewSettings = Field(default_factory=PreviewSettings)

    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_param_fields(cls, data: dict) -> dict:
        return _migrate_legacy_param_fields(data)


class DeJongParams(BaseModel):
    """Canonical parameter model for De Jong attractor."""

    family: Literal["dejong"] = "dejong"
    version: Literal["1.0.0"] = "1.0.0"
    equations: AttractorEquations = Field(default_factory=AttractorEquations)
    view: View = Field(default_factory=View)
    output_recipe: OutputRecipe = Field(default_factory=OutputRecipe)
    color: ColorSettings = Field(default_factory=ColorSettings)
    preview: PreviewSettings = Field(default_factory=PreviewSettings)

    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_param_fields(cls, data: dict) -> dict:
        return _migrate_legacy_param_fields(data)


class SvenssonParams(BaseModel):
    """Canonical parameter model for Svensson attractor."""

    family: Literal["svensson"] = "svensson"
    version: Literal["1.0.0"] = "1.0.0"
    equations: AttractorEquations = Field(default_factory=AttractorEquations)
    view: View = Field(default_factory=View)
    output_recipe: OutputRecipe = Field(default_factory=OutputRecipe)
    color: ColorSettings = Field(default_factory=ColorSettings)
    preview: PreviewSettings = Field(default_factory=PreviewSettings)

    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_param_fields(cls, data: dict) -> dict:
        return _migrate_legacy_param_fields(data)


class GumowskiMiraParams(BaseModel):
    """Canonical parameter model for Gumowski-Mira attractor."""

    family: Literal["gumowskimira"] = "gumowskimira"
    version: Literal["1.0.0"] = "1.0.0"
    equations: AttractorEquations = Field(default_factory=AttractorEquations)
    view: View = Field(default_factory=View)
    output_recipe: OutputRecipe = Field(default_factory=OutputRecipe)
    color: ColorSettings = Field(default_factory=ColorSettings)
    preview: PreviewSettings = Field(default_factory=PreviewSettings)

    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_param_fields(cls, data: dict) -> dict:
        return _migrate_legacy_param_fields(data)


class HopalongParams(BaseModel):
    """Canonical parameter model for Hopalong attractor."""

    family: Literal["hopalong"] = "hopalong"
    version: Literal["1.0.0"] = "1.0.0"
    equations: AttractorEquations = Field(default_factory=AttractorEquations)
    view: View = Field(default_factory=View)
    output_recipe: OutputRecipe = Field(default_factory=OutputRecipe)
    color: ColorSettings = Field(default_factory=ColorSettings)
    preview: PreviewSettings = Field(default_factory=PreviewSettings)

    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_param_fields(cls, data: dict) -> dict:
        return _migrate_legacy_param_fields(data)


class IkedaParams(BaseModel):
    """Canonical parameter model for Ikeda attractor."""

    family: Literal["ikeda"] = "ikeda"
    version: Literal["1.0.0"] = "1.0.0"
    equations: AttractorEquations = Field(default_factory=AttractorEquations)
    view: View = Field(default_factory=View)
    output_recipe: OutputRecipe = Field(default_factory=OutputRecipe)
    color: ColorSettings = Field(default_factory=ColorSettings)
    preview: PreviewSettings = Field(default_factory=PreviewSettings)

    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_param_fields(cls, data: dict) -> dict:
        return _migrate_legacy_param_fields(data)


class IFSTransform(BaseModel):
    """A single affine transform for IFS rendering."""

    a: float = Field(default=0.0)
    b: float = Field(default=0.0)
    c: float = Field(default=0.0)
    d: float = Field(default=0.0)
    e: float = Field(default=0.0)
    f: float = Field(default=0.0)
    prob: float = Field(ge=0.0, le=1.0, default=0.25)


class IFSParams(BaseModel):
    """Canonical parameter model for Iterated Function System (IFS)."""

    family: Literal["ifs"] = "ifs"
    version: Literal["1.0.0"] = "1.0.0"
    transforms: list[IFSTransform] = Field(min_length=1, max_length=6)
    affine_mode: Literal["deterministic", "random"] = Field(default="random")
    iterations: int = Field(ge=1_000, le=500_000_000, default=1_000_000)
    initial_x: float = Field(default=0.0)
    initial_y: float = Field(default=0.0)
    color_by_transform: bool = Field(default=True)
    view: View = Field(default_factory=View)
    output_recipe: OutputRecipe = Field(default_factory=OutputRecipe)
    color: ColorSettings = Field(default_factory=ColorSettings)
    preview: PreviewSettings = Field(default_factory=PreviewSettings)

    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_param_fields(cls, data: dict) -> dict:
        data = _migrate_legacy_param_fields(data)
        if not isinstance(data, dict):
            return data
        data = dict(data)
        recipe = data.get("output_recipe") or {}
        if isinstance(recipe, OutputRecipe):
            recipe = recipe.model_dump()
        elif not isinstance(recipe, dict):
            recipe = {}
        if recipe.get("iterations") is None:
            top_level_iterations = data.get("iterations")
            if top_level_iterations is not None:
                recipe = dict(recipe)
                recipe["iterations"] = top_level_iterations
                data["output_recipe"] = recipe
        return data


class LSystemRule(BaseModel):
    """A single L-System production rule."""

    symbol: str = Field(min_length=1, max_length=1)
    replacement: str = Field(min_length=1)


class LSystemTurnSymbols(BaseModel):
    """Symbols used for turning in L-System rendering."""

    left: str = Field(default="+", max_length=1)
    right: str = Field(default="-", max_length=1)


class LSystemParams(BaseModel):
    """Canonical parameter model for L-System fractals."""

    family: Literal["lsystem"] = "lsystem"
    version: Literal["1.0.0"] = "1.0.0"
    axiom: str = Field(default="F", min_length=1)
    rules: list[LSystemRule] = Field(min_length=1)
    iterations: int = Field(ge=1, le=9, default=4)
    angle: float = Field(default=25.0)
    step_length: float = Field(default=10.0)
    starting_angle: float = Field(default=90.0)
    draw_symbols: str = Field(default="F")
    push_pop_symbols: str = Field(default="[]")
    turn_symbols: LSystemTurnSymbols = Field(default_factory=LSystemTurnSymbols)
    view: LSystemView = Field(default_factory=LSystemView)
    output_recipe: OutputRecipe = Field(default_factory=OutputRecipe)
    color: ColorSettings = Field(default_factory=ColorSettings)
    preview: PreviewSettings = Field(default_factory=PreviewSettings)

    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_param_fields(cls, data: dict) -> dict:
        return _migrate_legacy_param_fields(data)


FractalParams = Annotated[
    CliffordParams
    | DeJongParams
    | SvenssonParams
    | GumowskiMiraParams
    | HopalongParams
    | IkedaParams
    | IFSParams
    | LSystemParams,
    Field(discriminator="family"),
]


class BlendMode(str, Enum):
    """Available color blend modes."""

    normal = "normal"
    multiply = "multiply"
    screen = "screen"
    lighten = "lighten"
    darken = "darken"
    invert = "invert"


class EasingType(str, Enum):
    """Keyframe interpolation easing functions."""

    linear = "linear"
    ease_in_quad = "easeInQuad"
    ease_out_quad = "easeOutQuad"
    ease_in_out_quad = "easeInOutQuad"
    ease_in_cubic = "easeInCubic"
    ease_out_cubic = "easeOutCubic"
    ease_in_out_cubic = "easeInOutCubic"


class KeyframeEquations(BaseModel):
    """Animatable equation parameters at a keyframe."""

    a: float = Field(ge=-20.0, le=20.0, default=-1.4)
    b: float = Field(ge=-20.0, le=20.0, default=1.6)
    c: float = Field(ge=-20.0, le=20.0, default=1.0)
    d: float = Field(ge=-20.0, le=20.0, default=0.7)


class KeyframeView(BaseModel):
    """Animatable view parameters at a keyframe."""

    zoom: float = Field(ge=0.1, le=10.0, default=1.0)
    offset_x: float = Field(default=0.0)
    offset_y: float = Field(default=0.0)
    gamma: float = Field(ge=0.1, le=5.0, default=2.0)
    exposure: float = Field(ge=0.1, le=10.0, default=3.0)


class KeyframeColor(BaseModel):
    """Animatable color parameters at a keyframe."""

    background: tuple[float, float, float] = Field(default=(0.0, 0.0, 0.0))
    foreground: tuple[float, float, float] = Field(default=(1.0, 1.0, 1.0))


class KeyframeIFSTransform(BaseModel):
    """Animatable IFS transform at a keyframe (all coefficients can interpolate)."""

    a: float = Field(default=0.0)
    b: float = Field(default=0.0)
    c: float = Field(default=0.0)
    d: float = Field(default=0.0)
    e: float = Field(default=0.0)
    f: float = Field(default=0.0)
    prob: float = Field(ge=0.0, le=1.0, default=0.25)


class KeyframeLSystemRule(BaseModel):
    """Animatable L-System rule at a keyframe (replacement string can change)."""

    symbol: str = Field(min_length=1, max_length=1)
    replacement: str = Field(min_length=1)


class KeyframeParams(BaseModel):
    """Bundle of all animatable parameters at a keyframe.

    For attractor families (clifford, dejong, etc.) the ``equations`` field
    is used.  For IFS, the ``ifs_transforms`` field is used.  For L-System,
    the ``lsystem`` field is used.  Only the field matching the animation's
    ``family`` is relevant; the others remain at defaults.
    """

    equations: KeyframeEquations = Field(default_factory=KeyframeEquations)
    view: KeyframeView = Field(default_factory=KeyframeView)
    color: KeyframeColor = Field(default_factory=KeyframeColor)
    # IFS-specific animatable parameters
    ifs_transforms: list[KeyframeIFSTransform] = Field(default_factory=list)
    # L-System-specific animatable parameters
    lsystem_angle: float = Field(default=25.0)
    lsystem_step_length: float = Field(default=10.0)
    lsystem_rules: list[KeyframeLSystemRule] = Field(default_factory=list)

    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_keyframe_param_fields(cls, data: dict) -> dict:
        return _migrate_legacy_keyframe_param_fields(data)


class Keyframe(BaseModel):
    """A single keyframe on the animation timeline."""

    time: float = Field(ge=0.0)
    params: KeyframeParams = Field(default_factory=KeyframeParams)
    easing: EasingType = Field(default=EasingType.linear)


class Timeline(BaseModel):
    """Animation timeline definition."""

    duration: float = Field(ge=0.1, le=300.0, default=10.0)
    fps: int = Field(ge=1, le=60, default=30)
    keyframes: list[Keyframe] = Field(min_length=2)


class AnimationColorSettings(BaseModel):
    """Static color settings for an animation (palette/blend mode do not animate)."""

    palette: Literal["inferno", "viridis", "plasma", "magma", "custom"] = Field(
        default="inferno"
    )
    blend_mode: BlendMode = Field(default=BlendMode.normal)


class AnimationRequest(BaseModel):
    """Canonical request body for rendering a parameter animation."""

    family: Literal[
        "clifford", "dejong", "svensson", "gumowskimira", "hopalong", "ikeda",
        "ifs", "lsystem",
    ] = Field(default="clifford")
    version: Literal["1.0.0"] = Field(default="1.0.0")
    timeline: Timeline
    view: View
    output_recipe: OutputRecipe = Field(default_factory=OutputRecipe)
    color: AnimationColorSettings

    # Additional L-System configuration
    axiom: str | None = Field(default=None)
    iterations: int | None = Field(default=None)
    starting_angle: float | None = Field(default=None)
    draw_symbols: str | None = Field(default=None)
    push_pop_symbols: str | None = Field(default=None)
    turn_symbols: LSystemTurnSymbols | None = Field(default=None)

    # Additional IFS configuration
    affine_mode: Literal["deterministic", "random"] | None = Field(default=None)
    initial_x: float | None = Field(default=None)
    initial_y: float | None = Field(default=None)
    color_by_transform: bool | None = Field(default=None)

    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_param_fields(cls, data: dict) -> dict:
        return _migrate_legacy_param_fields(data)


