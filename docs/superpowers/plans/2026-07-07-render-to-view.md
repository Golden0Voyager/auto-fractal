# Render to View Separation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename the `render` object to `view` everywhere (backend Pydantic models, frontend TypeScript types, JSON schemas, components, and bridges) so that observation parameters (zoom, offset, gamma, exposure, splat mode) are no longer conflated with rendering/output configuration, completing the domain model cleanup started by OutputRecipe.

**Architecture:** Introduce a dedicated `View` model/interface that holds only observation parameters. Migrate all `RenderSettings` usages to `View`/`view`. Keep backward compatibility by accepting legacy payloads that still use the `render` key and migrating them to `view`/`output_recipe` at validation time. Leave the WebGL shader uniform names unchanged (`u_zoom`, `u_offset`, etc.) to minimize GLSL churn.

**Tech Stack:** Python 3.12 + Pydantic v2, FastAPI, TypeScript + React + Vite, Vitest, JSON Schema draft-07.

## Global Constraints

- All user-facing text in Chinese.
- Python must carry type hints.
- TypeScript forbids `any`; types must be explicit.
- Backend coverage must remain ≥ 85%.
- Frontend tests must all pass.
- Legacy payloads using the `render` key must continue to load correctly.
- One file per commit, bilingual commit messages, conventional commits.
- Do not change WebGL uniform names (`u_zoom`, `u_offset`, `u_gamma`, `u_exposure`, `u_splatMode`).

---

## File Structure Overview

| File | Type | Responsibility |
|------|------|--------------|
| `backend/models/schemas.py` | Modify | Rename `RenderSettings` → `View`, update all `*Params`, `AnimationRequest`, `KeyframeParams` |
| `backend/services/renderer.py` | Modify | Read view params from `params.view` |
| `backend/services/animation_renderer.py` | Modify | Read view params from `animation.view` and interpolated keyframes |
| `backend/routers/agent.py` | Modify | System prompt and sanitization use `view` instead of `render` |
| `modules/<family>/schema.json` | Modify | Rename `render` property to `view` |
| `frontend/src/lib/types.ts` | Modify | Rename `RenderSettings` → `View`, update `BaseParams`, family interfaces, backend payload types |
| `frontend/src/lib/paramConvert.ts` | Modify | Serialize/deserialize `view` with legacy `render` fallback |
| `frontend/src/lib/paramConvert.test.ts` | Modify | Update assertions to `view` |
| `frontend/src/lib/paramBridge.ts` | Modify | Defaults, sensory mappings, and transforms use `view.*` |
| `frontend/src/lib/paramBridge.test.ts` | Modify | Update sensory mapping tests |
| `frontend/src/lib/switchFamily.ts` | Modify | Preserve `view` when switching families |
| `frontend/src/lib/switchFamily.test.ts` | Modify | Update assertions |
| `frontend/src/lib/interpolation.ts` | Modify | Keyframe interpolation uses `view` |
| `frontend/src/lib/interpolation.test.ts` | Modify | Update assertions |
| `frontend/src/hooks/useTimeline.ts` | Modify | `extractKeyframeParams` builds `view` |
| `frontend/src/hooks/useTimeline.test.ts` | Modify | Update test data |
| `frontend/src/lib/api.ts` | Modify | `buildAnimationRequest` sends `view` |
| `frontend/src/lib/api.test.ts` | Modify | Update assertions |
| `frontend/src/components/panels/ViewParamsPanel.tsx` | Modify | Edit `params.view.*` |
| `frontend/src/components/panels/ViewParamsPanel.test.tsx` | Modify | Update selectors/assertions |
| `frontend/src/components/animation/KeyframeInspector.tsx` | Modify | Edit `keyframeParams.view.*` |
| `frontend/src/components/animation/KeyframeInspector.test.tsx` | Modify | Update test data |
| `frontend/src/components/preview/WebGLCanvas.tsx` | Modify | Read view params from `params.view.*` |
| `frontend/src/components/preview/WebGLCanvas.test.tsx` | Modify | Update test data if needed |
| `backend/tests/test_render.py` | Modify | Update test payloads to `view` |
| `backend/tests/test_renderer.py` | Modify | Update test payloads to `view` |
| `backend/tests/test_renderer_families.py` | Modify | Update test payloads to `view` |
| `backend/tests/test_animation_renderer.py` | Modify | Update test payloads to `view` |
| `backend/tests/test_animation_api.py` | Modify | Update test payloads to `view` |
| `backend/tests/test_output_recipe.py` | Modify | Update test payloads to `view` |
| `backend/tests/test_view_migration.py` | Create | Verify legacy `render` payloads migrate to `view` |
| `docs/adr/0004-render-to-view.md` | Create | Document the rename decision and migration strategy |

---

### Task 1: Backend `View` Pydantic model and migration

**Files:**
- Modify: `backend/models/schemas.py`
- Test: `backend/tests/test_view_migration.py`
- Test: `backend/tests/test_output_recipe.py` (update existing assertions)

**Interfaces:**
- Consumes: existing `OutputRecipe`, legacy `render` payloads
- Produces: `View` model; all `*Params` use `view: View`; `AnimationRequest.view: View`; `KeyframeParams.view: KeyframeView`

- [ ] **Step 1: Rename `RenderSettings` to `View` and add legacy-output cleanup**

Replace the `RenderSettings` class in `backend/models/schemas.py`:

```python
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
```

- [ ] **Step 2: Replace the migration helper to rename `render` → `view`**

Replace `_migrate_output_recipe` with `_migrate_legacy_param_fields`:

```python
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
```

- [ ] **Step 3: Update all param classes to use `view`**

In each of `CliffordParams`, `DeJongParams`, `SvenssonParams`, `GumowskiMiraParams`, `HopalongParams`, `IkedaParams`, `IFSParams`, `LSystemParams`:

```python
    view: View = Field(default_factory=View)
```

Replace the validator body:

```python
    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_param_fields(cls, data: dict) -> dict:
        return _migrate_legacy_param_fields(data)
```

For `IFSParams`, keep the extra top-level `iterations` migration but call the shared helper first:

```python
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
```

- [ ] **Step 4: Update `KeyframeRender` to `KeyframeView`**

```python
class KeyframeView(BaseModel):
    """Animatable view parameters at a keyframe."""

    zoom: float = Field(ge=0.1, le=10.0, default=1.0)
    offset_x: float = Field(default=0.0)
    offset_y: float = Field(default=0.0)
    gamma: float = Field(ge=0.1, le=5.0, default=2.0)
    exposure: float = Field(ge=0.1, le=10.0, default=3.0)
```

Update `KeyframeParams`:

```python
    view: KeyframeView = Field(default_factory=KeyframeView)
```

- [ ] **Step 5: Update `AnimationRequest`**

```python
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
    ...

    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_param_fields(cls, data: dict) -> dict:
        return _migrate_legacy_param_fields(data)
```

- [ ] **Step 6: Write migration tests**

Create `backend/tests/test_view_migration.py`:

```python
import pytest
from models.schemas import CliffordParams, View, AnimationRequest, KeyframeParams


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


def test_keyframe_params_uses_view() -> None:
    kf = KeyframeParams()
    assert hasattr(kf, "view")
    assert not hasattr(kf, "render")
    assert kf.view.zoom == 1.0
```

- [ ] **Step 7: Run backend model tests**

```bash
cd backend && uv run pytest tests/test_view_migration.py tests/test_output_recipe.py -v
```

Expected: all pass.

- [ ] **Step 8: Commit**

```bash
git add backend/models/schemas.py backend/tests/test_view_migration.py backend/tests/test_output_recipe.py
git commit -m "feat: introduce View model and migrate legacy render key
引入 View 模型并将旧版 render 键迁移到 view"
```

---

### Task 2: Backend renderer and animation use `view`

**Files:**
- Modify: `backend/services/renderer.py`
- Modify: `backend/services/animation_renderer.py`
- Test: `backend/tests/test_renderer.py`, `backend/tests/test_renderer_families.py`, `backend/tests/test_animation_renderer.py`

**Interfaces:**
- Consumes: `params.view`
- Produces: renders using view params from `view`

- [ ] **Step 1: Update `renderer.py`**

Replace every `params.render.` with `params.view.`:

```python
            zoom=params.view.zoom,
            offset_x=params.view.offset_x,
            offset_y=params.view.offset_y,
            gamma=params.view.gamma,
            exposure=params.view.exposure,
```

```python
    if params.view.splat_mode == "gaussian":
        hist = _gaussian_blur_histogram(hist)
```

```python
    normalized = np.power(normalized * params.view.exposure, 1.0 / params.view.gamma)
```

- [ ] **Step 2: Update `animation_renderer.py`**

In `_interpolate_keyframes`, rename the interpolated key:

```python
            view = p1["view"]
            view2 = p2["view"]
            base: dict[str, object] = {
                "view": {
                    "zoom": _lerp(view["zoom"], view2["zoom"], t_eased),
                    "offset_x": _lerp(view["offset_x"], view2["offset_x"], t_eased),
                    "offset_y": _lerp(view["offset_y"], view2["offset_y"], t_eased),
                    "gamma": _lerp(view["gamma"], view2["gamma"], t_eased),
                    "exposure": _lerp(view["exposure"], view2["exposure"], t_eased),
                },
                ...
            }
```

In `_build_frame_params`:

```python
    view_dict = animation.view.model_dump()
    interpolated_view = interpolated["view"]
    view_dict.update(
        {
            "zoom": interpolated_view["zoom"],
            "offset_x": interpolated_view["offset_x"],
            "offset_y": interpolated_view["offset_y"],
            "gamma": interpolated_view["gamma"],
            "exposure": interpolated_view["exposure"],
        }
    )
```

Pass `view=view_dict` to every `family_class(...)` constructor.

- [ ] **Step 3: Update tests**

In each affected test file, change `render={...}` to `view={...}` when constructing params/requests.

- [ ] **Step 4: Run tests**

```bash
cd backend && uv run pytest tests/test_renderer.py tests/test_renderer_families.py tests/test_animation_renderer.py tests/test_render.py -v
```

Expected: pass.

- [ ] **Step 5: Commit**

```bash
git add backend/services/renderer.py backend/services/animation_renderer.py backend/tests/test_renderer.py backend/tests/test_renderer_families.py backend/tests/test_animation_renderer.py backend/tests/test_render.py
git commit -m "feat: read view params from params.view in renderer and animation
渲染与动画服务从 params.view 读取视图参数"
```

---

### Task 3: Backend agent router uses `view`

**Files:**
- Modify: `backend/routers/agent.py`
- Test: `backend/tests/test_agent.py` (if assertions touch the prompt)

**Interfaces:**
- Consumes: `AnimationRequest`/`Timeline` shapes
- Produces: prompts and sanitization using `view`

- [ ] **Step 1: Update system prompt**

Replace the `render:` line in `_build_system_prompt` with:

```python
- view: {{"zoom": float [0.1,10], "offset_x": float, "offset_y": float, "gamma": float [0.1,5], "exposure": float [0.1,10]}}
```

Replace the example JSON block:

```python
        "view": {{"zoom": 1.0, "offset_x": 0, "offset_y": 0, "gamma": 1.0, "exposure": 1.0}},
```

- [ ] **Step 2: Update `_sanitize_timeline`**

```python
        view = params.get("view", {})
        view["zoom"] = _clamp(float(view.get("zoom", 1.0)), 0.1, 10.0)
        view["gamma"] = _clamp(float(view.get("gamma", 1.0)), 0.1, 5.0)
        view["exposure"] = _clamp(float(view.get("exposure", 1.0)), 0.1, 10.0)
```

Update the fallback `last_params` block:

```python
                "view": {"zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0, "gamma": 1.0, "exposure": 1.0},
```

- [ ] **Step 3: Run tests**

```bash
cd backend && uv run pytest tests/test_agent.py -v
```

Expected: pass.

- [ ] **Step 4: Commit**

```bash
git add backend/routers/agent.py backend/tests/test_agent.py
git commit -m "feat: agent router prompts and sanitization use view
Agent 路由的提示词与校验使用 view"
```

---

### Task 4: Update JSON schemas for all families

**Files:**
- Modify: `modules/clifford/schema.json`
- Modify: `modules/dejong/schema.json`
- Modify: `modules/svensson/schema.json`
- Modify: `modules/gumowskimira/schema.json`
- Modify: `modules/hopalong/schema.json`
- Modify: `modules/ikeda/schema.json`
- Modify: `modules/ifs/schema.json`
- Modify: `modules/lsystem/schema.json`

**Interfaces:**
- Produces: `view` object in each schema; `render` removed

- [ ] **Step 1: Rename `render` to `view` in each schema**

In every `modules/<family>/schema.json`:
- Rename the top-level property key `"render"` to `"view"`.
- Update `"required"` arrays from `"render"` to `"view"`.
- Keep all sub-properties (`zoom`, `offset_x`, `offset_y`, `gamma`, `exposure`, `splat_mode`) unchanged.
- For `lsystem/schema.json`, keep `splat_mode` out of `view` as before (no change to L-System's current omission).

- [ ] **Step 2: Validate all schemas**

```bash
for f in modules/*/schema.json; do python -m json.tool "$f" > /dev/null && echo "valid: $f"; done
```

Expected: all print valid.

- [ ] **Step 3: Commit**

```bash
git add modules/*/schema.json
git commit -m "feat: rename render to view in all family schemas
为所有家族 schema 将 render 重命名为 view"
```

---

### Task 5: Frontend `View` types

**Files:**
- Modify: `frontend/src/lib/types.ts`
- Test: `frontend/src/lib/types.test.ts` (create if missing)

**Interfaces:**
- Produces: `View` interface; `BaseParams.view`; family-specific `view`; backend `BackendView`; keyframe `view`

- [ ] **Step 1: Rename `RenderSettings` to `View`**

```typescript
export interface View {
  zoom: number;
  offsetX: number;
  offsetY: number;
  gamma: number;
  exposure: number;
  splatMode: 'gaussian' | 'binning';
}
```

- [ ] **Step 2: Update `BaseParams` and family interfaces**

```typescript
export interface BaseParams {
  version: '1.0.0';
  equations: AttractorEquations;
  view: View;
  outputRecipe: OutputRecipe;
  preview: PreviewSettings;
  color: ColorSettings;
}
```

Update `IFSSpecific` to use `view: View;` and `LSystemSpecific` to use `view: Omit<View, 'splatMode'>;`.

- [ ] **Step 3: Update `KeyframeParams`**

```typescript
export interface KeyframeParams {
  equations: AttractorEquations;
  view: Pick<View, 'zoom' | 'offsetX' | 'offsetY' | 'gamma' | 'exposure'>;
  color: Pick<ColorSettings, 'background' | 'foreground'>;
  ifsTransforms?: IFSTransform[];
  lsystemAngle?: number;
  lsystemStepLength?: number;
  lsystemRules?: LSystemRule[];
}
```

- [ ] **Step 4: Update backend payload types**

```typescript
export interface BackendView {
  zoom: number;
  offset_x: number;
  offset_y: number;
  gamma: number;
  exposure: number;
  splat_mode?: View['splatMode'];
}

export interface BackendKeyframeView {
  zoom: number;
  offset_x: number;
  offset_y: number;
  gamma: number;
  exposure: number;
}
```

Update `BackendAnimationRequest`:

```typescript
  view: BackendView;
```

Update `BackendKeyframeParams`:

```typescript
  view: BackendKeyframeView;
```

- [ ] **Step 5: Run type check**

```bash
cd frontend && pnpm exec tsc -b
```

Expected: many errors in downstream files (fixed in later tasks).

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/types.ts
git commit -m "feat: rename RenderSettings to View in frontend types
前端类型中将 RenderSettings 重命名为 View"
```

---

### Task 6: Frontend paramConvert bridge

**Files:**
- Modify: `frontend/src/lib/paramConvert.ts`
- Test: `frontend/src/lib/paramConvert.test.ts`

**Interfaces:**
- Consumes: frontend `CliffordParams` with `view`
- Produces: backend payload with `view` and legacy `render` fallback

- [ ] **Step 1: Update imports and `toBackendParams`**

Change the type import from `RenderSettings` to `View`.

```typescript
export function toBackendParams(params: CliffordParams): Record<string, unknown> {
  const v = params.view;
  const backendView: Record<string, unknown> = {
    zoom: v.zoom,
    gamma: v.gamma,
    exposure: v.exposure,
    offset_x: v.offsetX,
    offset_y: v.offsetY,
  };
  if (!isLSystemParams(params)) {
    backendView.splat_mode = (v as View).splatMode;
  }
  ...
```

Return `view: backendView` instead of `render: backendRender` in all branches.

- [ ] **Step 2: Update `fromBackendParams`**

```typescript
  const backendView = (raw['view'] ?? raw['render'] ?? {}) as Record<string, unknown>;
  const {
    offset_x,
    offset_y,
    splat_mode,
    ...viewRest
  } = backendView;

  const sharedView = {
    zoom: (viewRest['zoom'] as number) ?? 1.0,
    offsetX: (offset_x as number) ?? 0,
    offsetY: (offset_y as number) ?? 0,
    gamma: (viewRest['gamma'] as number) ?? 2.0,
    exposure: (viewRest['exposure'] as number) ?? 3.0,
    splatMode: (splat_mode as View['splatMode']) ?? 'gaussian',
  } as View;
```

Spread `view: sharedView` into every returned params object. For L-System, destructure `splatMode` out before spreading (as currently done with `sharedRender`).

- [ ] **Step 3: Update timeline conversion**

In `toBackendTimeline`:

```typescript
      const { view, color, equations, ifsTransforms, lsystemAngle, lsystemStepLength, lsystemRules } = kf.params;
      const backendView = {
        zoom: view.zoom,
        offset_x: view.offsetX,
        offset_y: view.offsetY,
        gamma: view.gamma,
        exposure: view.exposure,
      };

      const backendParams: Record<string, unknown> = {
        equations,
        view: backendView,
        color,
      };
```

In `fromBackendTimeline`:

```typescript
    const rawView = (rawParams['view'] ?? rawParams['render'] ?? {}) as Record<string, unknown>;

    const view = {
      zoom: (rawView['zoom'] as number) ?? 1.0,
      offsetX: (rawView['offset_x'] as number) ?? (rawView['offsetX'] as number) ?? 0,
      offsetY: (rawView['offset_y'] as number) ?? (rawView['offsetY'] as number) ?? 0,
      gamma: (rawView['gamma'] as number) ?? 2.0,
      exposure: (rawView['exposure'] as number) ?? 1.0,
    };

    const params: KeyframeParams = {
      equations: rawParams['equations'] as AttractorEquations,
      view,
      color,
    };
```

- [ ] **Step 4: Update paramConvert tests**

Change assertions from `render` to `view` and verify legacy `render` still loads.

- [ ] **Step 5: Run tests and type check**

```bash
cd frontend && pnpm exec tsc -b
cd frontend && pnpm test --run src/lib/paramConvert.test.ts
```

Expected: pass.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/paramConvert.ts frontend/src/lib/paramConvert.test.ts
git commit -m "feat: bridge view in paramConvert with legacy render fallback
在 paramConvert 中桥接 view 并兼容旧版 render"
```

---

### Task 7: Frontend defaults and helpers

**Files:**
- Modify: `frontend/src/lib/paramBridge.ts`
- Test: `frontend/src/lib/paramBridge.test.ts`

**Interfaces:**
- Produces: `DEFAULT_PARAMS.view`, `SENSORY_MAPPINGS` with `view.*`, per-family defaults

- [ ] **Step 1: Update `DEFAULT_PARAMS`**

```typescript
export const DEFAULT_PARAMS: CliffordSpecific = {
  family: 'clifford',
  version: '1.0.0',
  equations: { ... },
  view: {
    zoom: 2.5,
    offsetX: 0.0,
    offsetY: 0.0,
    gamma: 2.0,
    exposure: 3.0,
    splatMode: 'gaussian',
  },
  outputRecipe: { ... },
  preview: { ... },
  color: { ... },
};
```

- [ ] **Step 2: Update sensory mappings and transforms**

```typescript
  {
    name: 'gamma',
    label: '伽马值',
    min: 0,
    max: 100,
    step: 1,
    paramPath: 'view.gamma',
  },
  {
    name: 'exposure',
    label: '曝光度',
    min: 0,
    max: 100,
    step: 1,
    paramPath: 'view.exposure',
  },
```

```typescript
  'view.gamma': {
    toParam: (v) => 0.1 + (v / 100) * 2.9,
    toSlider: (v) => (v - 0.1) / 2.9 * 100,
  },
  'view.exposure': {
    toParam: (v) => 0.1 + (v / 100) * 9.9,
    toSlider: (v) => (v - 0.1) / 9.9 * 100,
  },
```

- [ ] **Step 3: Update `getDefaultParams` for every family**

Replace every occurrence of `render: { ...DEFAULT_PARAMS.render, ... }` with `view: { ...DEFAULT_PARAMS.view, ... }`.

- [ ] **Step 4: Update tests**

Update `paramBridge.test.ts` assertions to reference `view` and `view.gamma`/`view.exposure`.

- [ ] **Step 5: Run tests and type check**

```bash
cd frontend && pnpm exec tsc -b
cd frontend && pnpm test --run src/lib/paramBridge.test.ts
```

Expected: pass.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/paramBridge.ts frontend/src/lib/paramBridge.test.ts
git commit -m "feat: update defaults and sensory mappings to use view
更新默认值与感官映射以使用 view"
```

---

### Task 8: Frontend `switchFamily` uses `view`

**Files:**
- Modify: `frontend/src/lib/switchFamily.ts`
- Test: `frontend/src/lib/switchFamily.test.ts`

**Interfaces:**
- Consumes: `prev.view`
- Produces: switched params with preserved `view`

- [ ] **Step 1: Update `switchFamily`**

```typescript
import type { CliffordParams, View } from './types';

export function switchFamily(
  prev: CliffordParams,
  family: CliffordParams['family']
): CliffordParams {
  const defaults = getDefaultParams(family);
  const commonView = {
    zoom: prev.view.zoom,
    offsetX: prev.view.offsetX,
    offsetY: prev.view.offsetY,
    gamma: prev.view.gamma,
    exposure: prev.view.exposure,
  };
  const commonPreview = { ... };
  if (defaults.family === 'lsystem') {
    return {
      ...defaults,
      view: { ...defaults.view, ...commonView },
      color: prev.color,
      preview: commonPreview,
    };
  }
  return {
    ...defaults,
    view: { ...defaults.view, ...commonView } as View,
    color: prev.color,
    preview: commonPreview,
  };
}
```

- [ ] **Step 2: Update tests**

Update assertions from `render` to `view`.

- [ ] **Step 3: Run tests**

```bash
cd frontend && pnpm test --run src/lib/switchFamily.test.ts
```

Expected: pass.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/lib/switchFamily.ts frontend/src/lib/switchFamily.test.ts
git commit -m "fix: preserve view when switching families
切换家族时保留 view"
```

---

### Task 9: Frontend `ViewParamsPanel` edits `view`

**Files:**
- Modify: `frontend/src/components/panels/ViewParamsPanel.tsx`
- Test: `frontend/src/components/panels/ViewParamsPanel.test.tsx`

**Interfaces:**
- Consumes: `params.view`
- Produces: `onChange('view.width', value)` etc.

- [ ] **Step 1: Replace `render` references with `view`**

```typescript
export function ViewParamsPanel({ params, onChange }: ViewParamsPanelProps) {
  const view = params.view;
  const defaultView = DEFAULT_PARAMS.view;
  ...
  onChange={(value) => onChange('view.zoom', value)}
  ...
  onChange={(value) => onChange('view.splatMode', event.target.value as View['splatMode'])}
```

- [ ] **Step 2: Update tests**

Change selectors/assertions from `render` to `view`.

- [ ] **Step 3: Run tests**

```bash
cd frontend && pnpm test --run src/components/panels/ViewParamsPanel.test.tsx
```

Expected: pass.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/panels/ViewParamsPanel.tsx frontend/src/components/panels/ViewParamsPanel.test.tsx
git commit -m "feat: ViewParamsPanel edits view instead of render
视图参数面板改为编辑 view"
```

---

### Task 10: Frontend `WebGLCanvas` reads `view`

**Files:**
- Modify: `frontend/src/components/preview/WebGLCanvas.tsx`
- Test: `frontend/src/components/preview/WebGLCanvas.test.tsx`

**Interfaces:**
- Consumes: `params.view`
- Produces: WebGL uniforms from view params

- [ ] **Step 1: Replace `params.render.` with `params.view.`**

Update `getParamsSignature`, `drawLSystem`, both render loops, and fallback render loop. Keep uniform names (`u_zoom`, `u_offset`, etc.) unchanged.

- [ ] **Step 2: Update test data**

If `WebGLCanvas.test.tsx` constructs params, change `render` to `view`.

- [ ] **Step 3: Run tests and type check**

```bash
cd frontend && pnpm exec tsc -b
cd frontend && pnpm test --run src/components/preview/WebGLCanvas.test.tsx
```

Expected: pass.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/preview/WebGLCanvas.tsx frontend/src/components/preview/WebGLCanvas.test.tsx
git commit -m "feat: WebGLCanvas reads view params
WebGLCanvas 从 view 读取视图参数"
```

---

### Task 11: Frontend animation hooks and components use `view`

**Files:**
- Modify: `frontend/src/hooks/useTimeline.ts`
- Modify: `frontend/src/lib/interpolation.ts`
- Modify: `frontend/src/components/animation/KeyframeInspector.tsx`
- Modify: `frontend/src/lib/api.ts`
- Test: `frontend/src/hooks/useTimeline.test.ts`, `frontend/src/lib/interpolation.test.ts`, `frontend/src/components/animation/KeyframeInspector.test.tsx`, `frontend/src/lib/api.test.ts`

**Interfaces:**
- Consumes: `KeyframeParams.view`, `params.view`
- Produces: interpolated `view`, backend payload `view`

- [ ] **Step 1: Update `useTimeline.ts`**

```typescript
  const base: Keyframe['params'] = {
    equations: ...,
    view: {
      zoom: params.view.zoom,
      offsetX: params.view.offsetX,
      offsetY: params.view.offsetY,
      gamma: params.view.gamma,
      exposure: params.view.exposure,
    },
    color: ...,
  };
```

- [ ] **Step 2: Update `interpolation.ts`**

```typescript
    view: {
      zoom: lerp(a.view.zoom, b.view.zoom, eased),
      offsetX: lerp(a.view.offsetX, b.view.offsetX, eased),
      offsetY: lerp(a.view.offsetY, b.view.offsetY, eased),
      gamma: lerp(a.view.gamma, b.view.gamma, eased),
      exposure: lerp(a.view.exposure, b.view.exposure, eased),
    },
```

And in `paramsAtTime`:

```typescript
  const shared = {
    view: {
      ...baseParams.view,
      zoom: interpolated.view.zoom,
      offsetX: interpolated.view.offsetX,
      offsetY: interpolated.view.offsetY,
      gamma: interpolated.view.gamma,
      exposure: interpolated.view.exposure,
    },
    ...
  };
```

- [ ] **Step 3: Update `KeyframeInspector.tsx`**

```typescript
  const updateView = (key: keyof KeyframeParams['view'], value: number) => {
    onChange({ ...keyframeParams, view: { ...keyframeParams.view, [key]: value } });
  };
```

Replace all `keyframeParams.render.*` with `keyframeParams.view.*` and `updateRender` with `updateView`.

- [ ] **Step 4: Update `api.ts`**

```typescript
  const view: BackendView = {
    zoom: params.view.zoom,
    gamma: params.view.gamma,
    exposure: params.view.exposure,
    offset_x: params.view.offsetX,
    offset_y: params.view.offsetY,
  };
  if (!isLSystemParams(params)) {
    view.splat_mode = params.view.splatMode;
  }

  const baseRequest: BackendAnimationRequest = {
    ...
    view,
    ...
  };
```

- [ ] **Step 5: Update tests**

Update test data and assertions in all four test files.

- [ ] **Step 6: Run tests and type check**

```bash
cd frontend && pnpm exec tsc -b
cd frontend && pnpm test --run src/hooks/useTimeline.test.ts src/lib/interpolation.test.ts src/components/animation/KeyframeInspector.test.tsx src/lib/api.test.ts
```

Expected: pass.

- [ ] **Step 7: Commit per file group**

```bash
git add frontend/src/hooks/useTimeline.ts frontend/src/hooks/useTimeline.test.ts frontend/src/lib/interpolation.ts frontend/src/lib/interpolation.test.ts frontend/src/components/animation/KeyframeInspector.tsx frontend/src/components/animation/KeyframeInspector.test.tsx frontend/src/lib/api.ts frontend/src/lib/api.test.ts
git commit -m "feat: animation pipeline uses view instead of render
动画管线使用 view 替代 render"
```

---

### Task 12: Update remaining frontend references to `render`

**Files:**
- Modify: all remaining files found by `grep -n "\.render\." frontend/src`
- Typical targets: `frontend/src/hooks/useVisualAnchors.ts`, `frontend/src/components/panels/LeftPanel.test.tsx`, `frontend/src/components/animation/TimelineScrubber.test.tsx`

**Interfaces:**
- Consumes: `params.view`

- [ ] **Step 1: Find remaining references**

```bash
cd frontend && grep -rn "\.render\." src --include="*.ts" --include="*.tsx" | grep -v "\.test\.tsx\|node_modules"
```

- [ ] **Step 2: Update each reference**

Replace `params.render.*` with `params.view.*`, `render:` with `view:` in test fixtures, and type references `RenderSettings` with `View`.

- [ ] **Step 3: Run full frontend suite**

```bash
cd frontend && pnpm test --run
```

Expected: all pass.

- [ ] **Step 4: Run type check and build**

```bash
cd frontend && pnpm exec tsc -b
cd frontend && pnpm build
```

Expected: no errors.

- [ ] **Step 5: Commit per file group**

```bash
git add frontend/src/...
git commit -m "refactor: replace remaining render references with view
将剩余 render 引用替换为 view"
```

---

### Task 13: Backend full regression

**Files:** all backend files touched above

- [ ] **Step 1: Run full backend suite**

```bash
cd backend && uv run pytest --cov
```

Expected: coverage ≥ 85%, all tests pass.

- [ ] **Step 2: Fix any failures**

Commit fixes per file.

---

### Task 14: Documentation

**Files:**
- Create: `docs/adr/0004-render-to-view.md`
- Modify: `CONTEXT.md`

- [ ] **Step 1: Write ADR**

Explain the rename rationale, list affected fields, and note the legacy migration strategy (`render` key migrated to `view` and output fields to `output_recipe`).

- [ ] **Step 2: Update `CONTEXT.md`**

Remove or update the note at line 21 that says `render` is still used for view params. Update the `View` and `Render` ubiquitous language entries to reflect that `View` is now the canonical name.

- [ ] **Step 3: Commit**

```bash
git add docs/adr/0004-render-to-view.md CONTEXT.md
git commit -m "docs: add ADR for render-to-view rename and update context
添加 render 到 view 重命名的架构决策记录并更新上下文"
```

---

## Self-Review Checklist

- [ ] `View` model exists in backend and frontend.
- [ ] `RenderSettings` no longer exists.
- [ ] All family params carry `view`.
- [ ] Renderer, animation renderer, and agent router use `view`.
- [ ] Legacy payloads using `render` still load correctly.
- [ ] JSON schemas use `view`.
- [ ] Frontend components, hooks, interpolation, and API use `view`.
- [ ] Backend coverage ≥ 85%, frontend tests pass.
- [ ] No `TBD`/`TODO`/placeholders in plan.

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-07-07-render-to-view.md`.

Two execution options:

1. **Subagent-Driven (recommended)** - I dispatch a fresh subagent per task, review between tasks, fast iteration.
2. **Inline Execution** - Execute tasks in this session using executing-plans, batch execution with checkpoints.

Which approach?
