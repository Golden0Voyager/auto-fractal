# backend/tests/test_output_recipe.py
import pytest
from models.schemas import (
    AnimationRequest,
    CliffordParams,
    DeJongParams,
    GumowskiMiraParams,
    HopalongParams,
    IFSParams,
    IkedaParams,
    LSystemParams,
    OutputRecipe,
    RenderSettings,
    SvenssonParams,
)

MIGRATION_CASES = [
    ("clifford", CliffordParams),
    ("dejong", DeJongParams),
    ("svensson", SvenssonParams),
    ("gumowskimira", GumowskiMiraParams),
    ("hopalong", HopalongParams),
    ("ikeda", IkedaParams),
    ("ifs", IFSParams),
    ("lsystem", LSystemParams),
    ("clifford", AnimationRequest),
]


def _build_payload(family: str, model_class: type) -> dict:
    render = {
        "zoom": 2.5,
        "offset_x": 0.1,
        "offset_y": -0.2,
        "gamma": 2.2,
        "exposure": 3.0,
        "splat_mode": "gaussian",
        "iterations": 5_000_000,
        "width": 3840,
        "height": 2160,
        "format": "png",
    }
    if model_class is AnimationRequest:
        return {
            "family": family,
            "timeline": {
                "duration": 5.0,
                "fps": 30,
                "keyframes": [
                    {"time": 0.0},
                    {"time": 5.0},
                ],
            },
            "render": render,
            "color": {"palette": "inferno"},
        }
    payload = {
        "family": family,
        "version": "1.0.0",
        "render": render,
        "color": {"palette": "inferno"},
    }
    if model_class is IFSParams:
        payload["transforms"] = [
            {"a": 0.5, "b": 0, "c": 0, "d": 0.5, "e": 0, "f": 0, "prob": 1.0}
        ]
    elif model_class is LSystemParams:
        payload["rules"] = [{"symbol": "F", "replacement": "F+F"}]
    return payload


def test_output_recipe_defaults() -> None:
    recipe = OutputRecipe()
    assert recipe.iterations == 10_000_000
    assert recipe.width == 1920
    assert recipe.height == 1080
    assert recipe.dpi == 300
    assert recipe.format == "tiff"
    assert recipe.color_space == "sRGB"


def test_clifford_params_has_output_recipe() -> None:
    params = CliffordParams()
    assert params.output_recipe.width == 1920
    assert params.render.zoom == 1.0
    assert not hasattr(params.render, "iterations")


@pytest.mark.parametrize("family, model_class", MIGRATION_CASES)
def test_legacy_render_fields_migrated_to_output_recipe(
    family: str, model_class: type
) -> None:
    """Old payload with render.width/height/iterations/format is accepted and migrated."""
    payload = _build_payload(family, model_class)
    instance = model_class.model_validate(payload)
    assert instance.output_recipe.iterations == 5_000_000
    assert instance.output_recipe.width == 3840
    assert instance.output_recipe.height == 2160
    assert instance.output_recipe.format == "png"


def test_legacy_ifs_top_level_iterations_preserved() -> None:
    """Old IFS payload with only a top-level iterations field keeps its value."""
    payload = {
        "family": "ifs",
        "version": "1.0.0",
        "iterations": 25_000_000,
        "transforms": [
            {"a": 0.5, "b": 0, "c": 0, "d": 0.5, "e": 0, "f": 0, "prob": 1.0}
        ],
        "render": {"zoom": 1.0},
        "color": {"palette": "inferno"},
    }
    params = IFSParams.model_validate(payload)
    assert params.output_recipe.iterations == 25_000_000
