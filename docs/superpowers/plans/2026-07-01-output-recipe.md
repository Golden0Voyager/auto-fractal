# Output Recipe 导出配方实现计划

<!--
Historical note: This document predates the render → view rename (ADR-0004).
References to `render`/`RenderSettings` as a canonical field or model name
should be read as `view`/`View`. Legacy payloads are still migrated at runtime.
-->


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 将输出相关配置（尺寸、迭代次数、格式、DPI、色彩空间）从 `RenderSettings` 解耦为独立的 `OutputRecipe`，使最终印刷输出与观察/视图参数分离，符合 CONTEXT.md 中的领域模型。

**Architecture:** 后端新增 `OutputRecipe` Pydantic 模型，前端新增对应 TypeScript 类型；`RenderSettings` 保留视图参数（zoom/offset/gamma/exposure/splatMode），`FractalParams` 及其子类新增 `output_recipe` 字段。前后端转换层 `paramConvert.ts` 负责序列化/反序列化及老数据兼容。后端渲染服务优先读取 `output_recipe`，缺失时回退到旧 `render` 字段。所有家族 `schema.json` 同步更新。

**Tech Stack:** Python 3.12 + Pydantic v2, FastAPI, TypeScript + React + Vite, Vitest, JSON Schema draft-07.

## Global Constraints

- 所有用户可见文本使用中文。
- Python 必须带类型提示。
- TypeScript 禁止 `any`，类型必须显式。
- 后端覆盖率必须保持 ≥ 85%。
- 前端测试必须全部通过。
- 必须兼容数据库中已有的旧格式 preset（无 `output_recipe` 字段时从 `render` 回退）。
- 一文件一 commit，commit message 中英双语，使用 conventional commits。
- 不破坏现有 API 路径行为。

---

## File Structure Overview

| 文件 | 类型 | 职责 |
|------|------|------|
| `backend/models/schemas.py` | 修改 | 新增 `OutputRecipe`，修改 `RenderSettings`、所有 `*Params`、动画请求 |
| `backend/services/renderer.py` | 修改 | 渲染时从 `output_recipe` 读取尺寸/迭代次数 |
| `backend/services/exporter.py` | 修改 | 导出时从 `output_recipe` 读取格式 |
| `backend/services/animation_renderer.py` | 修改 | 动画帧构建时合并 `output_recipe` |
| `backend/routers/render.py` | 修改 | 输出路径使用 `output_recipe.format` |
| `modules/<family>/schema.json` | 修改 | 添加 `output_recipe` 对象，精简 `render` |
| `frontend/src/lib/types.ts` | 修改 | 新增 `OutputRecipe`，精简 `RenderSettings` |
| `frontend/src/lib/paramBridge.ts` | 修改 | 更新 `DEFAULT_PARAMS` 与 `getDefaultParams` |
| `frontend/src/lib/paramConvert.ts` | 修改 | 前后端 `output_recipe` 转换与兼容回填 |
| `frontend/src/components/panels/RightPanel.tsx` | 修改 | 输出控制面板编辑 `outputRecipe` |
| `frontend/src/components/panels/RightPanel.test.tsx` | 修改/新建 | 右侧面板测试 |
| `backend/tests/test_output_recipe.py` | 新建 | OutputRecipe 模型与兼容性测试 |

---

### Task 1: Backend `OutputRecipe` Pydantic model

**Files:**
- Modify: `backend/models/schemas.py:18-30` (`RenderSettings`)
- Modify: `backend/models/schemas.py:46-181` (所有 `*Params`)
- Modify: `backend/models/schemas.py:310` (`AnimationRequest`)
- Test: `backend/tests/test_output_recipe.py`

**Interfaces:**
- Consumes: existing `RenderSettings`
- Produces: `OutputRecipe` model; `RenderSettings` without `iterations`/`width`/`height`/`format`; all `*Params` with `output_recipe: OutputRecipe`

- [x] **Step 1: Add `OutputRecipe` and update `RenderSettings`**

```python
class OutputRecipe(BaseModel):
    """Final output technical configuration (decoupled from view params)."""

    iterations: int = Field(ge=1_000, le=500_000_000, default=10_000_000)
    width: int = Field(ge=64, le=8192, default=1920)
    height: int = Field(ge=64, le=8192, default=1080)
    dpi: int = Field(ge=72, le=600, default=300)
    format: Literal["tiff", "png"] = Field(default="tiff")
    color_space: Literal["sRGB", "AdobeRGB", "DisplayP3"] = Field(default="sRGB")


class RenderSettings(BaseModel):
    """View/render parameters that affect how the fractal is observed."""

    zoom: float = Field(ge=0.1, le=10.0, default=1.0)
    offset_x: float = Field(default=0.0)
    offset_y: float = Field(default=0.0)
    gamma: float = Field(ge=0.1, le=5.0, default=2.0)
    exposure: float = Field(ge=0.1, le=10.0, default=3.0)
    splat_mode: Literal["gaussian", "binning"] = Field(default="gaussian")
```

- [x] **Step 2: Add `output_recipe` to all family params**

For each of `CliffordParams`, `DeJongParams`, `SvenssonParams`, `GumowskiMiraParams`, `HopalongParams`, `IkedaParams`, `IFSParams`, `LSystemParams`, add:

```python
output_recipe: OutputRecipe = Field(default_factory=OutputRecipe)
```

- [x] **Step 3: Update `AnimationRequest`**

```python
class AnimationRequest(BaseModel):
    """Canonical request body for rendering a parameter animation."""

    family: Literal[
        "clifford", "dejong", "svensson", "gumowskimira", "hopalong", "ikeda",
        "ifs", "lsystem",
    ] = Field(default="clifford")
    version: Literal["1.0.0"] = Field(default="1.0.0")
    timeline: Timeline
    render: RenderSettings
    output_recipe: OutputRecipe
    color: AnimationColorSettings
```

- [x] **Step 4: Write model tests**

```python
# backend/tests/test_output_recipe.py
import pytest
from models.schemas import CliffordParams, OutputRecipe, RenderSettings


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


def test_legacy_render_fields_migrated_to_output_recipe() -> None:
    """Old payload with render.width/height/iterations/format is accepted and migrated."""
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
    assert params.output_recipe.iterations == 5_000_000
    assert params.output_recipe.width == 3840
    assert params.output_recipe.height == 2160
    assert params.output_recipe.format == "png"
```

To make Step 4 pass, add a model validator on `RenderSettings` or a root validator on the base param classes that moves legacy fields into `output_recipe`. A minimal approach:

```python
from pydantic import model_validator


class RenderSettings(BaseModel):
    ...

    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_output_fields(cls, data: dict) -> dict:
        if not isinstance(data, dict):
            return data
        data = dict(data)
        for key in ("iterations", "width", "height", "format"):
            data.pop(key, None)
        return data
```

And on each `*Params` family class, add a `model_validator(mode="before")` that migrates the legacy `render.*` output fields into `output_recipe`:

```python
    @model_validator(mode="before")
    @classmethod
    def _migrate_output_recipe(cls, data: dict) -> dict:
        if not isinstance(data, dict):
            return data
        data = dict(data)
        render = data.get("render") or {}
        if not isinstance(render, dict):
            return data
        recipe = data.get("output_recipe") or {}
        if not isinstance(recipe, dict):
            recipe = {}
        migrated = {
            "iterations": render.pop("iterations", None),
            "width": render.pop("width", None),
            "height": render.pop("height", None),
            "format": render.pop("format", None),
        }
        merged = {k: v for k, v in migrated.items() if v is not None}
        # Existing output_recipe values take precedence.
        for k, v in recipe.items():
            if v is not None:
                merged[k] = v
        if merged:
            data["output_recipe"] = merged
        return data
```

- [x] **Step 5: Run backend model tests**

```bash
cd backend && uv run pytest tests/test_output_recipe.py -v
```

Expected: all pass.

- [x] **Step 6: Commit**

```bash
git add backend/models/schemas.py backend/tests/test_output_recipe.py
git commit -m "feat: add OutputRecipe model and migrate legacy render fields
新增 OutputRecipe 模型并迁移旧版 render 输出字段"
```

---

### Task 2: Backend renderer uses `output_recipe`

**Files:**
- Modify: `backend/services/renderer.py:61-151`
- Modify: `backend/services/renderer.py:153-156` (`get_output_path` signature)
- Test: `backend/tests/test_renderer.py`, `backend/tests/test_renderer_families.py`, `backend/tests/test_offline.py`

**Interfaces:**
- Consumes: `params.output_recipe`
- Produces: renders using `output_recipe.width/height/iterations`

- [x] **Step 1: Update `render_params` to read output dimensions/iterations from `output_recipe`**

Replace all usages of `params.render.width`, `params.render.height`, and `params.render.iterations` (for attractors) with `params.output_recipe.width`, `params.output_recipe.height`, `params.output_recipe.iterations`.

Key lines:

```python
# L-System branch
width=params.output_recipe.width,
height=params.output_recipe.height,

# Attractor / IFS branches
width=params.output_recipe.width,
height=params.output_recipe.height,
iterations=params.output_recipe.iterations,  # for attractors
iterations=params.iterations,                 # IFS keeps its own iterations

# Final normalization / zero array
return np.zeros((params.output_recipe.height, params.output_recipe.width), dtype=np.float32)
```

Note: `IFSParams` already has its own `iterations` field for transform count; keep using `params.iterations`.

- [x] **Step 2: Update `get_output_path` to accept format explicitly**

```python
def get_output_path(job_id: str, format: Literal["tiff", "png"] = "tiff") -> Path:
```

No logic change; signature already correct.

- [x] **Step 3: Run renderer tests**

```bash
cd backend && uv run pytest tests/test_renderer.py tests/test_renderer_families.py tests/test_offline.py tests/test_offline_new_families.py -v
```

Expected: pass. Update tests if they construct `RenderSettings` directly with old fields.

- [x] **Step 4: Commit**

```bash
git add backend/services/renderer.py backend/tests/test_renderer.py backend/tests/test_renderer_families.py backend/tests/test_offline.py backend/tests/test_offline_new_families.py
git commit -m "feat: use output_recipe for render dimensions and iterations
渲染服务从 output_recipe 读取尺寸与迭代次数"
```

---

### Task 3: Backend exporter and render router use `output_recipe`

**Files:**
- Modify: `backend/services/exporter.py:60-103`, `105-131`
- Modify: `backend/routers/render.py:28-34`
- Test: `backend/tests/test_exporter.py`, `backend/tests/test_render.py`

**Interfaces:**
- Consumes: `params.output_recipe.format`
- Produces: correct file extension and metadata

- [x] **Step 1: Update exporter signatures**

Change `export_tiff` and `export_png` to use `params.output_recipe.format` only for path decisions; the actual array shape is already controlled by renderer.

No code change required inside exporters for array dimensions, but update `DocumentName` metadata if desired:

```python
metadata: dict[str, object] = {
    "Software": "auto_fractal",
    "DocumentName": f"auto_fractal_{params.family}_{params.output_recipe.format}",
}
```

- [x] **Step 2: Update render router to use `output_recipe.format`**

```python
output_path = get_output_path(job_id, params.output_recipe.format)

if params.output_recipe.format == "png":
    export_png(intensity, params, output_path)
else:
    export_tiff(intensity, params, output_path)
```

- [x] **Step 3: Run exporter and render tests**

```bash
cd backend && uv run pytest tests/test_exporter.py tests/test_render.py tests/test_exporter_coverage.py -v
```

Expected: pass.

- [x] **Step 4: Commit**

```bash
git add backend/services/exporter.py backend/routers/render.py backend/tests/test_exporter.py backend/tests/test_render.py
git commit -m "feat: use output_recipe.format in export path
导出路径使用 output_recipe.format"
```

---

### Task 4: Backend animation renderer uses `output_recipe`

**Files:**
- Modify: `backend/services/animation_renderer.py:193-278`
- Modify: `backend/models/schemas.py` (`AnimationRequest` already updated in Task 1)
- Test: `backend/tests/test_animation_renderer.py`, `backend/tests/test_animation_api.py`

**Interfaces:**
- Consumes: `animation.output_recipe`
- Produces: frame params with `output_recipe` populated from animation request

- [x] **Step 1: Update `_build_frame_params`**

```python
render_dict = animation.render.model_dump()
recipe_dict = animation.output_recipe.model_dump()
interpolated_render = interpolated["render"]
render_dict.update(
    {
        "zoom": interpolated_render["zoom"],
        "offset_x": interpolated_render["offset_x"],
        "offset_y": interpolated_render["offset_y"],
        "gamma": interpolated_render["gamma"],
        "exposure": interpolated_render["exposure"],
    }
)

# IFS animation uses its own iterations field, not output_recipe.
recipe_dict["iterations"] = animation.output_recipe.iterations
```

Then pass `output_recipe=recipe_dict` to every `family_class(...)` constructor.

- [x] **Step 2: Update tests that construct `AnimationRequest`**

Add `output_recipe=OutputRecipe(...)` to test payloads where `AnimationRequest` is instantiated directly.

- [x] **Step 3: Run animation tests**

```bash
cd backend && uv run pytest tests/test_animation_renderer.py tests/test_animation_api.py -v
```

Expected: pass.

- [x] **Step 4: Commit**

```bash
git add backend/services/animation_renderer.py backend/tests/test_animation_renderer.py backend/tests/test_animation_api.py
git commit -m "feat: animation renderer uses output_recipe
动画渲染使用 output_recipe"
```

---

### Task 5: Update JSON schemas for all families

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
- Produces: `output_recipe` object in each schema; `render` object no longer contains output fields

- [x] **Step 1: Update `modules/clifford/schema.json`**

In `render.properties`, remove `iterations`, `width`, `height`, `format`.

Add top-level `output_recipe`:

```json
"output_recipe": {
  "type": "object",
  "properties": {
    "iterations": {
      "type": "integer",
      "minimum": 1000,
      "maximum": 500000000,
      "default": 10000000
    },
    "width": {
      "type": "integer",
      "minimum": 64,
      "maximum": 8192,
      "default": 1920
    },
    "height": {
      "type": "integer",
      "minimum": 64,
      "maximum": 8192,
      "default": 1080
    },
    "dpi": {
      "type": "integer",
      "minimum": 72,
      "maximum": 600,
      "default": 300
    },
    "format": {
      "type": "string",
      "enum": ["tiff", "png"],
      "default": "tiff"
    },
    "color_space": {
      "type": "string",
      "enum": ["sRGB", "AdobeRGB", "DisplayP3"],
      "default": "sRGB"
    }
  }
}
```

Update `required` if necessary.

- [x] **Step 2: Propagate identical changes to other families**

Apply the same `render` trim and `output_recipe` addition to all other `modules/<family>/schema.json` files. IFS and L-System schemas should also include `output_recipe`.

- [x] **Step 3: Validate all schemas**

```bash
for f in modules/*/schema.json; do python -m json.tool "$f" > /dev/null && echo "valid: $f"; done
```

Expected: all print valid.

- [x] **Step 4: Commit per family or in one batch**

```bash
git add modules/*/schema.json
git commit -m "feat: add output_recipe to all family schemas
为所有家族 schema 添加 output_recipe"
```

---

### Task 6: Frontend `OutputRecipe` types

**Files:**
- Modify: `frontend/src/lib/types.ts:8-19` (`RenderSettings`)
- Modify: `frontend/src/lib/types.ts:47-53` (`BaseParams`)
- Modify: `frontend/src/lib/types.ts:55-125` (family-specific interfaces)
- Modify: `frontend/src/lib/types.ts:127-135` (`CliffordParams` union)

**Interfaces:**
- Produces: `OutputRecipe` interface; `RenderSettings` without output fields; `outputRecipe` on every params type

- [x] **Step 1: Update `RenderSettings` and add `OutputRecipe`**

```typescript
export interface RenderSettings {
  zoom: number;
  offsetX: number;
  offsetY: number;
  gamma: number;
  exposure: number;
  splatMode: 'gaussian' | 'binning';
}

export interface OutputRecipe {
  iterations: number;
  width: number;
  height: number;
  dpi: number;
  format: 'tiff' | 'png';
  colorSpace: 'sRGB' | 'AdobeRGB' | 'DisplayP3';
}
```

- [x] **Step 2: Update `BaseParams` and family interfaces**

```typescript
export interface BaseParams {
  version: '1.0.0';
  equations: AttractorEquations;
  render: RenderSettings;
  outputRecipe: OutputRecipe;
  preview: PreviewSettings;
  color: ColorSettings;
}
```

For `IFSSpecific` and `LSystemSpecific`, add `outputRecipe: OutputRecipe;` next to `render`.

- [x] **Step 3: Run TypeScript check**

```bash
cd frontend && pnpm exec tsc -b
```

Expected: many errors because other files still reference `render.width` etc. This is expected; subsequent tasks fix them.

- [x] **Step 4: Commit**

```bash
git add frontend/src/lib/types.ts
git commit -m "feat: add OutputRecipe type and trim RenderSettings
添加 OutputRecipe 类型并精简 RenderSettings"
```

---

### Task 7: Frontend defaults and helpers

**Files:**
- Modify: `frontend/src/lib/paramBridge.ts:10-42` (`DEFAULT_PARAMS`)
- Modify: `frontend/src/lib/paramBridge.ts:229-317` (`getDefaultParams`)

**Interfaces:**
- Consumes: `OutputRecipe` type
- Produces: `DEFAULT_PARAMS.outputRecipe` and per-family `outputRecipe`

- [x] **Step 1: Update `DEFAULT_PARAMS`**

```typescript
export const DEFAULT_PARAMS: CliffordSpecific = {
  family: 'clifford',
  version: '1.0.0',
  equations: {
    a: -1.4,
    b: 1.6,
    c: 1.0,
    d: 0.7,
  },
  render: {
    zoom: 2.5,
    offsetX: 0.0,
    offsetY: 0.0,
    gamma: 2.0,
    exposure: 3.0,
    splatMode: 'gaussian',
  },
  outputRecipe: {
    iterations: 10_000_000,
    width: 1920,
    height: 1080,
    dpi: 300,
    format: 'tiff',
    colorSpace: 'sRGB',
  },
  preview: {
    density: 5.0,
    chaos: 0.5,
    quality: 'balanced',
  },
  color: {
    palette: 'inferno',
    background: [0.0, 0.0, 0.0],
    foreground: [1.0, 1.0, 1.0],
    blendMode: 'normal',
  },
};
```

- [x] **Step 2: Update `getDefaultParams` for every family**

For each family branch, spread `outputRecipe: { ...DEFAULT_PARAMS.outputRecipe }` (or override width/height/iterations as needed) and remove `width`/`height`/`iterations`/`format` from `render`.

For L-System, the `render` object currently keeps `width`/`height`/`zoom`; move `width`/`height` to `outputRecipe`.

Example for `dejong`:

```typescript
if (family === 'dejong') {
  return {
    family: 'dejong',
    version: '1.0.0',
    equations: { a: 1.4, b: -1.6, c: 1.0, d: 0.7 },
    render: { ...DEFAULT_PARAMS.render, zoom: 1.5 },
    outputRecipe: { ...DEFAULT_PARAMS.outputRecipe },
    preview: { ...DEFAULT_PARAMS.preview },
    color: { ...DEFAULT_PARAMS.color, palette: 'viridis' },
  };
}
```

- [x] **Step 3: Run frontend type check**

```bash
cd frontend && pnpm exec tsc -b
```

Expected: fewer errors, but still failing until `paramConvert` and components are updated.

- [x] **Step 4: Commit**

```bash
git add frontend/src/lib/paramBridge.ts
git commit -m "feat: update default params with OutputRecipe
更新默认参数以包含 OutputRecipe"
```

---

### Task 8: Frontend paramConvert bridge

**Files:**
- Modify: `frontend/src/lib/paramConvert.ts`
- Test: `frontend/src/lib/paramConvert.test.ts` (create if missing)

**Interfaces:**
- Consumes: frontend `CliffordParams` with `outputRecipe`
- Produces: backend payload with `output_recipe` and trimmed `render`; backwards-compatible loading

- [x] **Step 1: Update `toBackendParams`**

```typescript
export function toBackendParams(params: CliffordParams): Record<string, unknown> {
  const r = params.render;
  const backendRender = {
    zoom: r.zoom,
    gamma: r.gamma,
    exposure: r.exposure,
    offset_x: r.offsetX,
    offset_y: r.offsetY,
    splat_mode: r.splatMode,
  };
  const outputRecipe = { ...params.outputRecipe };
  const color = toBackendColor(params.color);
  const preview = toBackendPreview(params.preview);

  if (isIFSParams(params)) {
    return {
      family: 'ifs',
      version: params.version,
      transforms: params.transforms.map((t) => ({ ...t })),
      affine_mode: params.affineMode ?? 'random',
      iterations: params.iterations ?? 1_000_000,
      initial_x: params.initialX ?? 0,
      initial_y: params.initialY ?? 0,
      color_by_transform: params.colorByTransform ?? true,
      render: backendRender,
      output_recipe: outputRecipe,
      color,
      preview,
    };
  }

  if (isLSystemParams(params)) {
    return {
      family: 'lsystem',
      version: params.version,
      axiom: params.axiom,
      rules: params.rules.map((rule) => ({ ...rule })),
      iterations: params.iterations,
      angle: params.angle,
      step_length: params.stepLength,
      starting_angle: params.startingAngle,
      draw_symbols: params.drawSymbols,
      push_pop_symbols: params.pushPopSymbols,
      turn_symbols: { ...params.turnSymbols },
      render: backendRender,
      output_recipe: outputRecipe,
      color,
      preview,
    };
  }

  return {
    family: params.family,
    version: params.version,
    equations: params.equations,
    render: backendRender,
    output_recipe: outputRecipe,
    color,
    preview,
  };
}
```

- [x] **Step 2: Update `fromBackendParams`**

After extracting `sharedRender`, build `sharedOutputRecipe` from `raw['output_recipe']`, falling back to legacy `render` fields:

```typescript
const backendRecipe = (raw['output_recipe'] ?? {}) as Record<string, unknown>;
const backendRender = raw['render'] ?? {};
const { offset_x, offset_y, splat_mode, ...renderRest } = backendRender as Record<string, unknown>;

const sharedRender = {
  zoom: (renderRest['zoom'] as number) ?? 1.0,
  offsetX: (offset_x as number) ?? 0,
  offsetY: (offset_y as number) ?? 0,
  gamma: (renderRest['gamma'] as number) ?? 2.0,
  exposure: (renderRest['exposure'] as number) ?? 3.0,
  splatMode: (splat_mode as RenderSettings['splatMode']) ?? 'gaussian',
} as RenderSettings;

const DEFAULT_OUTPUT_RECIPE: OutputRecipe = {
  iterations: 10_000_000,
  width: 1920,
  height: 1080,
  dpi: 300,
  format: 'tiff',
  colorSpace: 'sRGB',
};

const sharedOutputRecipe = {
  iterations: (backendRecipe['iterations'] as number) ?? (renderRest['iterations'] as number) ?? DEFAULT_OUTPUT_RECIPE.iterations,
  width: (backendRecipe['width'] as number) ?? (renderRest['width'] as number) ?? DEFAULT_OUTPUT_RECIPE.width,
  height: (backendRecipe['height'] as number) ?? (renderRest['height'] as number) ?? DEFAULT_OUTPUT_RECIPE.height,
  dpi: (backendRecipe['dpi'] as number) ?? DEFAULT_OUTPUT_RECIPE.dpi,
  format: (backendRecipe['format'] as OutputRecipe['format']) ?? (renderRest['format'] as OutputRecipe['format']) ?? DEFAULT_OUTPUT_RECIPE.format,
  colorSpace: (backendRecipe['color_space'] as OutputRecipe['colorSpace']) ?? DEFAULT_OUTPUT_RECIPE.colorSpace,
} as OutputRecipe;
```

Then spread `outputRecipe: sharedOutputRecipe` into every returned params object.

- [x] **Step 3: Add/update tests**

```typescript
// frontend/src/lib/paramConvert.test.ts (create if missing)
import { describe, it, expect } from 'vitest';
import { toBackendParams, fromBackendParams } from './paramConvert';
import { DEFAULT_PARAMS } from './paramBridge';

describe('paramConvert outputRecipe', () => {
  it('serializes outputRecipe separately from render', () => {
    const payload = toBackendParams(DEFAULT_PARAMS);
    expect(payload.output_recipe).toEqual(DEFAULT_PARAMS.outputRecipe);
    expect(payload.render).not.toHaveProperty('width');
    expect(payload.render).not.toHaveProperty('iterations');
  });

  it('migrates legacy render fields into outputRecipe', () => {
    const backend = {
      family: 'clifford',
      version: '1.0.0',
      equations: { a: -1.4, b: 1.6, c: 1.0, d: 0.7 },
      render: {
        zoom: 2.5,
        offset_x: 0,
        offset_y: 0,
        gamma: 2,
        exposure: 3,
        splat_mode: 'gaussian',
        iterations: 7_000_000,
        width: 4096,
        height: 2160,
        format: 'png',
      },
      color: { palette: 'inferno', background: [0, 0, 0], foreground: [1, 1, 1], blend_mode: 'normal' },
      preview: { density: 5, chaos: 0.5, quality: 'balanced' },
    };
    const params = fromBackendParams(backend);
    expect(params.outputRecipe.iterations).toBe(7_000_000);
    expect(params.outputRecipe.width).toBe(4096);
    expect(params.outputRecipe.format).toBe('png');
    expect(params.render).not.toHaveProperty('width');
  });
});
```

- [x] **Step 4: Run tests and type check**

```bash
cd frontend && pnpm exec tsc -b
cd frontend && pnpm test --run src/lib/paramConvert.test.ts
```

Expected: pass.

- [x] **Step 5: Commit**

```bash
git add frontend/src/lib/paramConvert.ts frontend/src/lib/paramConvert.test.ts
git commit -m "feat: bridge OutputRecipe in paramConvert with legacy fallback
在 paramConvert 中桥接 OutputRecipe 并兼容旧数据"
```

---

### Task 9: Frontend RightPanel edits `outputRecipe`

**Files:**
- Modify: `frontend/src/components/panels/RightPanel.tsx`
- Test: `frontend/src/components/panels/RightPanel.test.tsx`

**Interfaces:**
- Consumes: `params.outputRecipe`
- Produces: `onChange('outputRecipe.width', value)` etc.

- [x] **Step 1: Replace render output fields with outputRecipe fields**

Update the four setting rows to use `params.outputRecipe.*` and `DEFAULT_PARAMS.outputRecipe.*`:

```tsx
<div className="setting-row" onDoubleClick={() => updateParam('outputRecipe.width', DEFAULT_PARAMS.outputRecipe.width)}>
  <label htmlFor="output-width">宽度</label>
  <input
    id="output-width"
    type="number"
    min={64}
    max={8192}
    step={1}
    value={params.outputRecipe.width}
    onChange={(event) => updateParam('outputRecipe.width', Number(event.target.value))}
    className="setting-input"
  />
</div>
```

Do the same for `height`, `iterations`, `format`. Optionally add `dpi` and `colorSpace` rows.

- [x] **Step 2: Update `formatLabel` and download link text**

```tsx
const formatLabel = params.outputRecipe.format === 'png' ? 'PNG' : 'TIFF';
```

- [x] **Step 3: Update tests**

Change selectors and assertions to read from `outputRecipe`.

- [x] **Step 4: Run tests**

```bash
cd frontend && pnpm test --run src/components/panels/RightPanel.test.tsx
```

Expected: pass.

- [x] **Step 5: Commit**

```bash
git add frontend/src/components/panels/RightPanel.tsx frontend/src/components/panels/RightPanel.test.tsx
git commit -m "feat: RightPanel edits outputRecipe instead of render
右侧面板改为编辑 outputRecipe"
```

---

### Task 10: Update remaining frontend references to `render.width/height/iterations/format`

**Files:**
- Modify: all files found by `grep -n "render\.\(width\|height\|iterations\|format\)" frontend/src`
- Typical targets: `frontend/src/components/preview/WebGLCanvas.tsx`, `frontend/src/hooks/useExport.ts`, `frontend/src/lib/interpolation.ts`, tests.

**Interfaces:**
- Consumes: `params.outputRecipe` for output dimensions

- [x] **Step 1: Find all references**

```bash
cd frontend && grep -rn "render\.\(width\|height\|iterations\|format\)" src --include="*.ts" --include="*.tsx"
```

- [x] **Step 2: Update each reference**

- Preview canvas should still use canvas pixel size, not `render.width`; likely no change needed unless it reads `render.width`.
- `useExport.ts` passes `params` to backend via `toBackendParams`; no direct change needed if `paramConvert` is correct.
- Interpolation logic for animation keyframes: if keyframes interpolate output dimensions, update to `outputRecipe`.

- [x] **Step 3: Run full frontend suite**

```bash
cd frontend && pnpm test --run
```

Expected: all pass.

- [x] **Step 4: Run frontend type check and build**

```bash
cd frontend && pnpm exec tsc -b
cd frontend && pnpm build
```

Expected: no errors.

- [x] **Step 5: Commit per file group**

```bash
git add frontend/src/...
git commit -m "refactor: replace remaining render output field references with outputRecipe
将剩余 render 输出字段引用替换为 outputRecipe"
```

---

### Task 11: Backend full regression

**Files:** all backend files touched above

- [x] **Step 1: Run full backend suite**

```bash
cd backend && uv run pytest --cov
```

Expected: coverage ≥ 85%, all tests pass.

- [x] **Step 2: Fix any failures**

Commit fixes per file.

---

### Task 12: Update ADR

**Files:**
- Create: `docs/adr/0002-output-recipe-separation.md`

- [x] **Step 1: Document the decision**

Explain why output technical config is separated from view/render params, list affected fields, and note legacy migration strategy.

- [x] **Step 2: Commit**

```bash
git add docs/adr/0002-output-recipe-separation.md
git commit -m "docs: add ADR for OutputRecipe separation
添加 OutputRecipe 分离的架构决策记录"
```

---

## Self-Review Checklist

- [x] `OutputRecipe` model exists in backend and frontend.
- [x] `RenderSettings` no longer contains output-only fields.
- [x] All family params carry `output_recipe`/`outputRecipe`.
- [x] Renderer/exporter/router/animation use `output_recipe`.
- [x] Legacy preset payloads without `output_recipe` still load correctly.
- [x] RightPanel edits `outputRecipe`.
- [x] All schema.json files updated.
- [x] Backend coverage ≥ 85%, frontend tests pass.
- [x] No `TBD`/`TODO`/placeholders in plan.

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-07-01-output-recipe.md`.

Two execution options:

1. **Subagent-Driven (recommended)** - I dispatch a fresh subagent per task, review between tasks, fast iteration.
2. **Inline Execution** - Execute tasks in this session using executing-plans, batch execution with checkpoints.

Subagent-Driven is recommended because this plan touches backend models, services, schemas, frontend types, and UI components across 20+ files; per-task subagents limit context bleed and keep reviews focused.
