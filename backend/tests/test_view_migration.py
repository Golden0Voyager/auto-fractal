from models.schemas import AnimationRequest, CliffordParams, KeyframeParams, View


def test_view_defaults() -> None:
    view = View()
    assert view.zoom == 1.0
    assert view.offset_x == 0.0
    assert view.splat_mode == "gaussian"


def test_legacy_render_key_renamed_to_view() -> None:
    payload = {
        "family": "clifford",
        "version": "1.0.0",
        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        "render": {
            "zoom": 2.5,
            "offset_x": 0.1,
            "offset_y": -0.2,
            "gamma": 2.2,
            "exposure": 3.0,
            "splat_mode": "binning",
        },
        "color": {"palette": "inferno"},
    }
    params = CliffordParams.model_validate(payload)
    assert params.view.zoom == 2.5
    assert params.view.offset_x == 0.1
    assert params.view.splat_mode == "binning"
    assert not hasattr(params, "render")


def test_legacy_render_output_fields_migrated() -> None:
    payload = {
        "family": "clifford",
        "version": "1.0.0",
        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        "render": {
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
        },
        "color": {"palette": "inferno"},
    }
    params = CliffordParams.model_validate(payload)
    assert params.view.zoom == 2.5
    assert params.output_recipe.iterations == 5_000_000
    assert params.output_recipe.format == "png"


def test_view_key_takes_precedence_over_render() -> None:
    payload = {
        "family": "clifford",
        "version": "1.0.0",
        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        "view": {"zoom": 3.0},
        "render": {"zoom": 1.0},
        "color": {"palette": "inferno"},
    }
    params = CliffordParams.model_validate(payload)
    assert params.view.zoom == 3.0


def test_schema_blend_mode_accepted() -> None:
    """JSON schema uses camelCase blendMode; Pydantic should accept it."""
    payload = {
        "family": "clifford",
        "version": "1.0.0",
        "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
        "color": {"palette": "inferno", "blendMode": "screen"},
    }
    params = CliffordParams.model_validate(payload)
    assert params.color.blend_mode == "screen"


def test_lsystem_view_strips_splat_mode() -> None:
    """L-System runtime model should not carry splat_mode even if supplied."""
    from models.schemas import LSystemParams

    params = LSystemParams(
        axiom="F",
        rules=[{"symbol": "F", "replacement": "F+F"}],
        view={"zoom": 1.0, "splat_mode": "binning"},
    )
    assert params.view.zoom == 1.0
    assert not hasattr(params.view, "splat_mode")


def test_lsystem_legacy_render_migrated_without_splat_mode() -> None:
    """Legacy L-System render payload loses splat_mode during migration."""
    from models.schemas import LSystemParams

    params = LSystemParams.model_validate(
        {
            "axiom": "F",
            "rules": [{"symbol": "F", "replacement": "F+F"}],
            "render": {"zoom": 1.5, "splat_mode": "gaussian"},
        }
    )
    assert params.view.zoom == 1.5
    assert not hasattr(params.view, "splat_mode")


def test_keyframe_params_uses_view() -> None:
    kf = KeyframeParams()
    assert hasattr(kf, "view")
    assert not hasattr(kf, "render")
    assert kf.view.zoom == 1.0


def test_legacy_keyframe_render_renamed_to_view() -> None:
    kf = KeyframeParams.model_validate(
        {
            "render": {
                "zoom": 2.5,
                "offset_x": 0.1,
                "offset_y": -0.2,
                "gamma": 2.2,
                "exposure": 3.0,
            },
        }
    )
    assert kf.view.zoom == 2.5
    assert kf.view.offset_x == 0.1
    assert not hasattr(kf, "render")


def test_legacy_keyframe_render_output_fields_dropped() -> None:
    kf = KeyframeParams.model_validate(
        {
            "render": {
                "zoom": 2.5,
                "iterations": 5_000_000,
                "width": 3840,
                "height": 2160,
                "format": "png",
            },
        }
    )
    assert kf.view.zoom == 2.5
    assert not hasattr(kf, "output_recipe")


def test_animation_request_migrates_legacy_keyframe_render() -> None:
    request = AnimationRequest.model_validate(
        {
            "family": "clifford",
            "timeline": {
                "duration": 5.0,
                "fps": 30,
                "keyframes": [
                    {
                        "time": 0.0,
                        "params": {
                            "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
                            "render": {"zoom": 1.0, "gamma": 1.0, "exposure": 1.0},
                            "color": {
                                "background": [0.0, 0.0, 0.0],
                                "foreground": [1.0, 1.0, 1.0],
                            },
                        },
                        "easing": "linear",
                    },
                    {
                        "time": 5.0,
                        "params": {
                            "equations": {"a": 1.4, "b": -1.6, "c": -1.0, "d": -0.7},
                            "render": {"zoom": 2.0, "gamma": 2.0, "exposure": 2.0},
                            "color": {
                                "background": [1.0, 1.0, 1.0],
                                "foreground": [0.0, 0.0, 0.0],
                            },
                        },
                        "easing": "linear",
                    },
                ],
            },
            "render": {"zoom": 1.0, "gamma": 1.0, "exposure": 1.0},
            "output_recipe": {"iterations": 1_000, "width": 64, "height": 64, "format": "png"},
            "color": {"palette": "inferno", "blend_mode": "normal"},
        }
    )
    assert request.view.zoom == 1.0
    assert request.output_recipe.iterations == 1_000
    assert request.timeline.keyframes[0].params.view.zoom == 1.0
    assert request.timeline.keyframes[1].params.view.zoom == 2.0
    assert not hasattr(request.timeline.keyframes[0].params, "render")
