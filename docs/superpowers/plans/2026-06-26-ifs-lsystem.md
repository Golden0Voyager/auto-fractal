<!--
Historical note: This document predates the render → view rename (ADR-0004).
References to `render`/`RenderSettings` as a canonical field or model name
should be read as `view`/`View`. Legacy payloads are still migrated at runtime.
-->

---
name: ifs-lsystem
---

# IFS & L-System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add IFS and L-System algorithm families with point cloud density (IFS) and line segment (L-System) rendering pipelines.

**Architecture:** Each family lives under `modules/<family>/` with schema + offline renderer. IFS reuses the existing density accumulation pipeline (Numba + WebGL); L-System adds a CPU-side turtle interpreter (Web Worker) + WebGL `gl.LINES` renderer. Frontend/backend extend their type systems and dispatchers.

**Tech Stack:** TypeScript + WebGL2 GLSL ES 1.0 + Python/Numba + Pillow

## Global Constraints

- alembrio 前端重构完成后才合并，此分支不破坏现有功能测试
- 线段硬上限 500K 段，L-System 代数硬上限 9
- IFS prob 自动归一化，prob 之和 ≠ 1 不崩溃
- WebGL 使用 GLSL ES 1.0 语法以兼容 WebGL2
- schema.json 保持 JSON Schema draft-07

---

### Task 1: Backend Pydantic models and schema files

**Files:**
- Create: `modules/ifs/schema.json`
- Create: `modules/lsystem/schema.json`
- Create: `modules/ifs/__init__.py`
- Create: `modules/lsystem/__init__.py`
- Modify: `backend/models/schemas.py`
- Modify: `backend/models/__init__.py`

**Interfaces:**
- Produces: `IFSParams(transforms: list[IFSTransform], render, color, ...)`, `LSystemParams(axiom, rules, ...)`, each added to the `FractalParams` discriminated union

- [ ] **Step 1: Create schema.json for IFS** (see design doc for full JSON)

```bash
mkdir -p modules/ifs modules/lsystem
```

Write `modules/ifs/schema.json` with `family: "ifs"`, `transforms[]`, and standard `render`, `color`, `preview` blocks.

- [ ] **Step 2: Create schema.json for L-System** (see design doc)

Write `modules/lsystem/schema.json` with `family: "lsystem"`, `axiom`, `rules[]`, `iterations` (max 9), plus `render`, `color` blocks (no `preview` or `splatMode` needed for L-System rendering, but schema keeps them for compatibility with the BaseParams pattern — they will be ignored by the renderer).

- [ ] **Step 3: Add Pydantic models to `schemas.py`**

```python
class IFSTransform(BaseModel):
    a: float = Field(default=0.0)
    b: float = Field(default=0.0)
    c: float = Field(default=0.0)
    d: float = Field(default=0.0)
    e: float = Field(default=0.0)
    f: float = Field(default=0.0)
    prob: float = Field(ge=0.0, le=1.0, default=0.25)


class IFSParams(BaseModel):
    family: Literal["ifs"] = "ifs"
    version: Literal["1.0.0"] = "1.0.0"
    transforms: list[IFSTransform] = Field(min_length=1)
    affine_mode: Literal["deterministic", "random"] = Field(default="random")
    iterations: int = Field(ge=1_000, le=500_000_000, default=1_000_000)
    initial_x: float = Field(default=0.0)
    initial_y: float = Field(default=0.0)
    color_by_transform: bool = Field(default=True)
    render: RenderSettings = Field(default_factory=RenderSettings)
    color: ColorSettings = Field(default_factory=ColorSettings)


class LSystemRule(BaseModel):
    symbol: str = Field(min_length=1, max_length=1)
    replacement: str = Field(min_length=1)


class LSystemTurnSymbols(BaseModel):
    left: str = Field(default="+", max_length=1)
    right: str = Field(default="-", max_length=1)


class LSystemParams(BaseModel):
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
    render: RenderSettings = Field(default_factory=RenderSettings)
    color: ColorSettings = Field(default_factory=ColorSettings)
```

Update `FractalParams` union to include `IFSParams | LSystemParams`.

- [ ] **Step 4: Run test suite to confirm no regressions**

```bash
cd backend && uv run pytest --cov -v --ignore=backend/tests/test_agent.py
```

- [ ] **Step 5: Commit**

---

### Task 2: IFS offline renderer (Numba)

**Files:**
- Create: `modules/ifs/offline.py`
- Create: `backend/tests/test_ifs.py`

**Interfaces:**
- Produces: `render_ifs(transforms, width, height, iterations=..., zoom=..., ...) -> np.ndarray[uint32]` — same density-histogram signature as existing families

- [ ] **Step 1: Implement `modules/ifs/offline.py`**

Follow `modules/clifford/offline.py` exactly:
- Numba `njit` accelerated functions when available
- NumPy fallback for each step variant
- `_seed_count_for_iterations()`, `_normalize_probs()`, warmup + accumulation loop
- IFS transform: `x' = a*x + b*y + e, y' = c*x + d*y + f`
- Random transform selection: generate `(0,1)` random, walk cumulative probability array

```python
# Key Numba function signature (inner loop):
def _render_batch_numba(
    t_a, t_b, t_c, t_d, t_e, t_f, t_prob, n_t: int,
    width, height, base_iters, remainder, warmup,
    zoom, offset_x, offset_y,
    seeds, batch_start, batch_end, hist,
) -> None:
```

- [ ] **Step 2: Write test file `backend/tests/test_ifs.py`**

```python
def test_ifs_barnsley_fern_shape():
    transforms = [
        {"a": 0.0, "b": 0.0, "c": 0.0, "d": 0.16, "e": 0.0, "f": 0.0, "prob": 0.01},
        {"a": 0.85, "b": 0.04, "c": -0.04, "d": 0.85, "e": 0.0, "f": 1.6, "prob": 0.85},
        {"a": 0.2, "b": -0.26, "c": 0.23, "d": 0.22, "e": 0.0, "f": 1.6, "prob": 0.07},
        {"a": -0.15, "b": 0.28, "c": 0.26, "d": 0.24, "e": 0.0, "f": 0.44, "prob": 0.07},
    ]
    hist = render_ifs(transforms, width=128, height=128, iterations=50_000)
    assert hist.shape == (128, 128)
    assert hist.sum() > 0

def test_ifs_prob_auto_normalize():
    """Sum != 1 does not crash."""
    transforms = [{"a": 0.5, "b": 0, "c": 0, "d": 0.5, "e": 0, "f": 0, "prob": 0.5},
                  {"a": 0.5, "b": 0, "c": 0, "d": 0.5, "e": 0.5, "f": 1.0, "prob": 0.5}]
    hist = render_ifs(transforms, width=64, height=64, iterations=10_000)
    assert hist.sum() > 0
```

- [ ] **Step 3: Run tests**

```bash
cd backend && uv run pytest backend/tests/test_ifs.py -v
```

- [ ] **Step 4: Commit**

---

### Task 3: L-System offline renderer (Pillow)

**Files:**
- Create: `modules/lsystem/offline.py`
- Create: `backend/tests/test_lsystem.py`

**Interfaces:**
- Produces: `render_lsystem(axiom, rules, iterations, angle, ..., width, height, ...) -> np.ndarray[float32]` (RGB, not density)

- [ ] **Step 1: Implement `modules/lsystem/offline.py`**

Four internal functions:
1. `_expand_lsystem(axiom, rules, iterations, max_segments) -> str`
   - Repeated string rewriting, break when segment count exceeds budget.
2. `_turtle_walk(expanded, angle, step_length, ...) -> list[tuple[x1,y1,x2,y2]]`
   - Track position + heading; stack for push/pop; emit segments.
3. `_segments_to_image(segments, width, height, zoom, offset, gamma, exposure, color) -> np.ndarray`
   - Compute bounds, scale to pixel coords, draw with `PIL.ImageDraw.Draw.line()`.
4. `render_lsystem(...) -> np.ndarray` — orchestrator
   - Returns `(height, width, 3)` float32 array in `[0, 1]`.

- [ ] **Step 2: Write test file**

```python
def test_koch_4_iterations():
    """Koch at 4 iterations produces 256 segments."""
    expanded = _expand_lsystem("F", [{"symbol": "F", "replacement": "F+F--F+F"}], 4)
    assert expanded.count("F") == 256

def test_lsystem_small_render():
    img = render_lsystem(axiom="F", rules=[{"symbol": "F", "replacement": "F+F--F+F"}],
                         iterations=3, angle=60, width=128, height=128)
    assert img.shape == (128, 128, 3)

def test_lsystem_segment_limit():
    """Excessive growth is truncated, no crash."""
    img = render_lsystem(axiom="F", rules=[{"symbol": "F", "replacement": "FF"}],
                         iterations=20, width=64, height=64)
    assert img.shape == (64, 64, 3)
```

- [ ] **Step 3: Run tests**

```bash
cd backend && uv run pytest backend/tests/test_lsystem.py -v
```

- [ ] **Step 4: Commit**

---

### Task 4: Backend renderer dispatcher update

**Files:**
- Modify: `backend/services/renderer.py`

**Interfaces:**
- Consumes: `IFSParams` / `LSystemParams` from schemas
- Calls: `render_ifs()` and `render_lsystem()`

- [ ] **Step 1: Add dispatch branches to `render_params()`**

```python
from modules.ifs.offline import render_ifs
from modules.lsystem.offline import render_lsystem

# Top of render_params: handle L-System first (returns RGB, not density)
if params.family == "lsystem":
    return render_lsystem(
        axiom=params.axiom,
        rules=[r.model_dump() for r in params.rules],
        iterations=params.iterations,
        angle=params.angle,
        step_length=params.step_length,
        starting_angle=params.starting_angle,
        draw_symbols=params.draw_symbols,
        push_pop_symbols=params.push_pop_symbols,
        turn_symbols=params.turn_symbols.model_dump(),
        width=params.render.width,
        height=params.render.height,
        zoom=params.render.zoom,
        offset_x=params.render.offset_x,
        offset_y=params.render.offset_y,
        gamma=params.render.gamma,
        exposure=params.render.exposure,
        color=params.color.model_dump(),
        progress_callback=progress_callback,
    )
```

For IFS, add an `elif params.family == "ifs"` branch in the existing chain that calls `render_ifs(transforms=[t.model_dump() for t in params.transforms], ...)`. IFS shares the same density-histogram return type, so it can use the same post-processing block.

- [ ] **Step 2: Run full test suite**

```bash
cd backend && uv run pytest --cov -v --ignore=backend/tests/test_agent.py
```

- [ ] **Step 3: Commit**

---

### Task 5: Frontend TypeScript types

**Files:**
- Modify: `frontend/src/lib/types.ts`

- [ ] **Step 1: Add new type definitions** (after `IkedaSpecific`):

```typescript
export interface IFSTransform {
  a: number; b: number; c: number;
  d: number; e: number; f: number;
  prob: number;
}

export interface IFSSpecific {
  family: 'ifs';
  version: '1.0.0';
  transforms: IFSTransform[];
  affineMode?: 'deterministic' | 'random';
  iterations?: number;
  initialX?: number;
  initialY?: number;
  colorByTransform?: boolean;
  render: RenderSettings;
  preview: PreviewSettings;
  color: ColorSettings;
}

export interface LSystemRule {
  symbol: string;
  replacement: string;
}

export interface LSystemSpecific {
  family: 'lsystem';
  version: '1.0.0';
  axiom: string;
  rules: LSystemRule[];
  iterations: number;       // 1-9
  angle: number;
  stepLength: number;
  startingAngle: number;
  drawSymbols: string;
  pushPopSymbols: string;
  turnSymbols: { left: string; right: string };
  render: Omit<RenderSettings, 'splatMode' | 'iterations'> & { iterations?: never };
  color: ColorSettings;
}
```

- [ ] **Step 2: Update `CliffordParams` union**

```typescript
export type CliffordParams =
  | CliffordSpecific
  | DeJongSpecific
  | SvenssonSpecific
  | GumowskiMiraSpecific
  | HopalongSpecific
  | IkedaSpecific
  | IFSSpecific
  | LSystemSpecific;
```

- [ ] **Step 3: Run TypeScript checks**

```bash
cd frontend && npx tsc --noEmit
```

- [ ] **Step 4: Run tests**

```bash
cd frontend && pnpm test --run
```

- [ ] **Step 5: Commit**

---

### Task 6: paramBridge defaults and hints

**Files:**
- Modify: `frontend/src/lib/paramBridge.ts`
- Modify: `frontend/src/lib/paramHints.ts`

- [ ] **Step 1: Add IFS defaults to `getDefaultParams()`**

```typescript
if (family === 'ifs') {
  return {
    family: 'ifs', version: '1.0.0',
    transforms: [
      { a: 0.0, b: 0.0, c: 0.0, d: 0.16, e: 0.0, f: 0.0, prob: 0.01 },
      { a: 0.85, b: 0.04, c: -0.04, d: 0.85, e: 0.0, f: 1.6, prob: 0.85 },
      { a: 0.2, b: -0.26, c: 0.23, d: 0.22, e: 0.0, f: 1.6, prob: 0.07 },
      { a: -0.15, b: 0.28, c: 0.26, d: 0.24, e: 0.0, f: 0.44, prob: 0.07 },
    ],
    affineMode: 'random', iterations: 1_000_000,
    initialX: 0, initialY: 0, colorByTransform: true,
    render: { ...DEFAULT_PARAMS.render, zoom: 2.0 },
    preview: { ...DEFAULT_PARAMS.preview },
    color: { ...DEFAULT_PARAMS.color, palette: 'viridis' },
  } as CliffordParams;
}
```

- [ ] **Step 2: Add L-System defaults**

```typescript
if (family === 'lsystem') {
  return {
    family: 'lsystem', version: '1.0.0',
    axiom: 'F',
    rules: [{ symbol: 'F', replacement: 'F+F--F+F' }],
    iterations: 4, angle: 60, stepLength: 10, startingAngle: 0,
    drawSymbols: 'F', pushPopSymbols: '[]',
    turnSymbols: { left: '+', right: '-' },
    render: { ...DEFAULT_PARAMS.render, width: 1920, height: 1080, zoom: 1.0 },
    color: { ...DEFAULT_PARAMS.color, palette: 'viridis' },
  } as CliffordParams;
}
```

- [ ] **Step 3: Update function signature**

```typescript
export function getDefaultParams(
  family: 'clifford' | 'dejong' | 'svensson' | 'gumowskimira' | 'hopalong' | 'ikeda' | 'ifs' | 'lsystem'
): CliffordParams {
```

- [ ] **Step 4: Add IFS randomization to `randomizeParams()`**

```typescript
if (params.family === 'ifs') {
  const n = 2 + Math.floor(Math.random() * 4);
  result.transforms = Array.from({ length: n }, () => ({
    a: randomInRange(-2, 2), b: randomInRange(-2, 2),
    c: randomInRange(-2, 2), d: randomInRange(-2, 2),
    e: randomInRange(-1, 1), f: randomInRange(-1, 1),
    prob: 1 / n,
  }));
  return result as CliffordParams;
}
```

- [ ] **Step 5: Update `paramHints.ts`**

```typescript
ifs: {
  a: '水平缩放 — 控制仿射变换在 X 方向的拉伸/收缩',
  b: '垂直斜切 — 控制仿射变换在 Y 方向受 X 的影响',
  c: '水平斜切 — 控制仿射变换在 X 方向受 Y 的影响',
  d: '垂直缩放 — 控制仿射变换在 Y 方向的拉伸/收缩',
},
lsystem: {
  a: '转角 — 控制每次旋转的角度（度）',
  b: '步长 — turtle 每一步前进的距离',
  c: '初始角 — turtle 的初始朝向',
  d: '代数 — 重写迭代次数（1-9）',
},
```

- [ ] **Step 6: Run tests**

```bash
cd frontend && pnpm test --run
```

- [ ] **Step 7: Commit**

---

### Task 7: IFS WebGL fragment shader

**Files:**
- Create: `frontend/src/lib/webgl/ifs.glsl.ts`

- [ ] **Step 1: Write the IFS GLSL shader**

Follow `clifford.glsl.ts` pattern exactly. Use GLSL ES 1.0 syntax (no `#version`, use `attribute`/`varying`/`gl_FragColor`) to match the existing 6 families.

Key differences:
- IFS uses affine transforms, so uniforms are `u_t0_a..f` ~ `u_t5_a..f` (6 transforms max)
- Add cumulative probability uniforms `u_t0_p` ~ `u_t5_p`
- Add `u_numTransforms` uniform
- Share `VERTEX_SHADER` from `clifford.glsl.ts` (do not redefine)

```typescript
// frontend/src/lib/webgl/ifs.glsl.ts
// eslint-disable-next-line
import { GLSL_HASH, GLSL_ORBIT_TO_SCREEN, GLSL_PALETTES, GLSL_BLEND } from './common.glsl';

const FORMULA_GLSL = `
vec2 ifs_transform(vec2 p, int idx) {
  float a, b, c, d, e, f;
  if (idx == 0) { a=u_t0_a; b=u_t0_b; c=u_t0_c; d=u_t0_d; e=u_t0_e; f=u_t0_f; }
  else if (idx == 1) { a=u_t1_a; b=u_t1_b; c=u_t1_c; d=u_t1_d; e=u_t1_e; f=u_t1_f; }
  else if (idx == 2) { a=u_t2_a; b=u_t2_b; c=u_t2_c; d=u_t2_d; e=u_t2_e; f=u_t2_f; }
  else if (idx == 3) { a=u_t3_a; b=u_t3_b; c=u_t3_c; d=u_t3_d; e=u_t3_e; f=u_t3_f; }
  else if (idx == 4) { a=u_t4_a; b=u_t4_b; c=u_t4_c; d=u_t4_d; e=u_t4_e; f=u_t4_f; }
  else { a=u_t5_a; b=u_t5_b; c=u_t5_c; d=u_t5_d; e=u_t5_e; f=u_t5_f; }
  return vec2(a*p.x + b*p.y + e, c*p.x + d*p.y + f);
}
`;

export const ACCUMULATION_FRAGMENT_SHADER = `
precision highp float;

varying vec2 v_uv;

uniform vec2 u_resolution;
uniform float u_zoom;
uniform vec2 u_offset;
uniform int u_frame;
uniform int u_iterations;
uniform float u_chaos;
uniform float u_density;
uniform int u_splatMode;

uniform int u_numTransforms;
uniform float u_t0_a, u_t0_b, u_t0_c, u_t0_d, u_t0_e, u_t0_f, u_t0_p;
uniform float u_t1_a, u_t1_b, u_t1_c, u_t1_d, u_t1_e, u_t1_f, u_t1_p;
uniform float u_t2_a, u_t2_b, u_t2_c, u_t2_d, u_t2_e, u_t2_f, u_t2_p;
uniform float u_t3_a, u_t3_b, u_t3_c, u_t3_d, u_t3_e, u_t3_f, u_t3_p;
uniform float u_t4_a, u_t4_b, u_t4_c, u_t4_d, u_t4_e, u_t4_f, u_t4_p;
uniform float u_t5_a, u_t5_b, u_t5_c, u_t5_d, u_t5_e, u_t5_f, u_t5_p;

const int SAMPLES = 4;
const int WARMUP = 20;
const int MAX_ITERATIONS = 200;

${GLSL_HASH}
${FORMULA_GLSL}
${GLSL_ORBIT_TO_SCREEN}

void main() {
  vec2 fragPos = v_uv * u_resolution;
  float density = 0.0;
  int effectiveIterations = u_iterations > 0 ? u_iterations : 1;

  for (int s = 0; s < SAMPLES; s++) {
    vec2 pos = fragPos + vec2(float(s), 0.0);
    // Warmup
    for (int w = 0; w < WARMUP; w++) {
      float r = hash(pos + float(w) * 0.123456);
      int ti = int(r * float(u_numTransforms));
      ti = clamp(ti, 0, u_numTransforms - 1);
      pos = ifs_transform(pos, ti);
    }
    // Accumulation
    for (int i = 0; i < MAX_ITERATIONS; i++) {
      if (i >= effectiveIterations) break;
      float r = hash(pos + float(i) * 0.789012);
      int ti = int(r * float(u_numTransforms));
      ti = clamp(ti, 0, u_numTransforms - 1);
      pos = ifs_transform(pos, ti);
      vec2 screen = orbitToScreen(pos);
      if (screen.x >= 0.0 && screen.x < u_resolution.x && screen.y >= 0.0 && screen.y < u_resolution.y) {
        density += 1.0;
      }
    }
  }

  float finalDensity = density * u_density / float(SAMPLES * effectiveIterations);
  gl_FragColor = vec4(0.0, 0.0, 0.0, finalDensity);
}
`;

export const SINGLE_PASS_FRAGMENT_SHADER = `
precision highp float;

varying vec2 v_uv;

uniform vec2 u_resolution;
uniform float u_zoom;
uniform vec2 u_offset;
uniform float u_gamma;
uniform float u_exposure;
uniform vec3 u_background;
uniform vec3 u_foreground;
uniform int u_palette;
uniform int u_iterations;
uniform float u_chaos;
uniform float u_density;
uniform int u_blendMode;
uniform int u_splatMode;

uniform int u_numTransforms;
uniform float u_t0_a, u_t0_b, u_t0_c, u_t0_d, u_t0_e, u_t0_f, u_t0_p;
uniform float u_t1_a, u_t1_b, u_t1_c, u_t1_d, u_t1_e, u_t1_f, u_t1_p;
uniform float u_t2_a, u_t2_b, u_t2_c, u_t2_d, u_t2_e, u_t2_f, u_t2_p;
uniform float u_t3_a, u_t3_b, u_t3_c, u_t3_d, u_t3_e, u_t3_f, u_t3_p;
uniform float u_t4_a, u_t4_b, u_t4_c, u_t4_d, u_t4_e, u_t4_f, u_t4_p;
uniform float u_t5_a, u_t5_b, u_t5_c, u_t5_d, u_t5_e, u_t5_f, u_t5_p;

${GLSL_HASH}
${FORMULA_GLSL}
${GLSL_ORBIT_TO_SCREEN}
${GLSL_PALETTES}
${GLSL_BLEND}

void main() {
  vec2 fragPos = v_uv * u_resolution;
  float density = 0.0;
  int effectiveIterations = u_iterations > 0 ? u_iterations : 1;

  for (int s = 0; s < SAMPLES; s++) {
    vec2 pos = fragPos + vec2(float(s), 0.0);
    for (int w = 0; w < WARMUP; w++) {
      float r = hash(pos + float(w) * 0.123456);
      int ti = int(r * float(u_numTransforms));
      ti = clamp(ti, 0, u_numTransforms - 1);
      pos = ifs_transform(pos, ti);
    }
    for (int i = 0; i < MAX_ITERATIONS; i++) {
      if (i >= effectiveIterations) break;
      float r = hash(pos + float(i) * 0.789012);
      int ti = int(r * float(u_numTransforms));
      ti = clamp(ti, 0, u_numTransforms - 1);
      pos = ifs_transform(pos, ti);
      vec2 screen = orbitToScreen(pos);
      if (screen.x >= 0.0 && screen.x < u_resolution.x && screen.y >= 0.0 && screen.y < u_resolution.y) {
        density += 1.0;
      }
    }
  }

  float t = density / (density + 1.0);
  t = pow(t, 1.0 / u_gamma);
  t = t * u_exposure;
  vec3 color = applyPalette(clamp(t, 0.0, 1.0), u_palette);
  color = blendLayer(u_foreground * color, u_background, u_blendMode);
  gl_FragColor = vec4(color, 1.0);
}
`;
```

- [ ] **Step 2: Commit**

---

### Task 8: L-System turtle interpreter + Web Worker

**Files:**
- Create: `frontend/src/lib/lsystemTurtle.ts`

**Interfaces:**
- Produces: `expandLSystem(axiom, rules, iterations, maxSegments) -> string`
- Produces: `turtleWalk(expanded, angle, stepLength, ...) -> Segment[]`
- Produces: `runLSystem(params) -> Segment[]` (entry point)
- Type: `Segment = { x1, y1, x2, y2, color? }`

- [ ] **Step 1: Implement `lsystemTurtle.ts`**

```typescript
export interface LSystemParams {
  axiom: string;
  rules: Array<{ symbol: string; replacement: string }>;
  iterations: number;
  angle: number;
  stepLength: number;
  startingAngle: number;
  drawSymbols: string;
  pushPopSymbols: string;
  turnSymbols: { left: string; right: string };
}

export interface Segment {
  x1: number; y1: number; x2: number; y2: number;
}

const MAX_SEGMENTS = 500_000;
const MAX_STRING_LENGTH = 10_000_000; // ~10MB safety limit

export function expandLSystem(params: LSystemParams): string {
  const { axiom, rules, iterations } = params;
  const ruleMap = new Map(rules.map(r => [r.symbol, r.replacement]));
  let current = axiom;

  for (let i = 0; i < iterations; i++) {
    let next = '';
    for (const ch of current) {
      const replacement = ruleMap.get(ch);
      next += replacement ?? ch;
      if (next.length > MAX_STRING_LENGTH) break;
    }
    current = next;
    if (current.length > MAX_STRING_LENGTH) break;
  }

  return current;
}

export function turtleWalk(
  expanded: string,
  params: LSystemParams,
  maxSegments = MAX_SEGMENTS,
): Segment[] {
  const { angle, stepLength, startingAngle, drawSymbols, pushPopSymbols, turnSymbols } = params;
  const drawSet = new Set(drawSymbols);
  const pushCh = pushPopSymbols[0] ?? '[';
  const popCh = pushPopSymbols[1] ?? ']';
  const rad = angle * Math.PI / 180;

  let x = 0, y = 0;
  let heading = startingAngle;
  const stack: Array<[number, number, number]> = [];
  const segments: Segment[] = [];

  for (const ch of expanded) {
    if (ch === turnSymbols.left) {
      heading += angle;
    } else if (ch === turnSymbols.right) {
      heading -= angle;
    } else if (ch === pushCh) {
      stack.push([x, y, heading]);
    } else if (ch === popCh && stack.length > 0) {
      [x, y, heading] = stack.pop()!;
    } else if (drawSet.has(ch)) {
      const radH = heading * Math.PI / 180;
      const nx = x + stepLength * Math.cos(radH);
      const ny = y + stepLength * Math.sin(radH);
      segments.push({ x1: x, y1: y, x2: nx, y2: ny });
      x = nx; y = ny;
      if (segments.length >= maxSegments) break;
    }
  }

  return segments;
}

export function runLSystem(params: LSystemParams): Segment[] {
  const expanded = expandLSystem(params);
  return turtleWalk(expanded, params);
}
```

- [ ] **Step 2: Write test `frontend/src/lib/lsystemTurtle.test.ts`**

```typescript
import { describe, it, expect } from 'vitest';
import { expandLSystem, turtleWalk, runLSystem } from './lsystemTurtle';

describe('expandLSystem', () => {
  it('Koch 4 iterations produces 256 F symbols', () => {
    const result = expandLSystem({
      axiom: 'F', rules: [{ symbol: 'F', replacement: 'F+F--F+F' }],
      iterations: 4, angle: 60, stepLength: 10, startingAngle: 0,
      drawSymbols: 'F', pushPopSymbols: '[]', turnSymbols: { left: '+', right: '-' },
    });
    expect(result.match(/F/g)!.length).toBe(256);
  });
});

describe('turtleWalk', () => {
  it('a single step produces one segment', () => {
    const segments = turtleWalk('F', {
      axiom: 'F', rules: [], iterations: 1,
      angle: 0, stepLength: 10, startingAngle: 0,
      drawSymbols: 'F', pushPopSymbols: '[]', turnSymbols: { left: '+', right: '-' },
    });
    expect(segments).toHaveLength(1);
    expect(segments[0].x1).toBe(0);
    expect(segments[0].y1).toBe(0);
  });

  it('push/pop works with branching', () => {
    const segments = turtleWalk('F[F]F', {
      axiom: 'F', rules: [], iterations: 1,
      angle: 0, stepLength: 10, startingAngle: 0,
      drawSymbols: 'F', pushPopSymbols: '[]', turnSymbols: { left: '+', right: '-' },
    });
    expect(segments).toHaveLength(3);
  });
});
```

- [ ] **Step 3: Run tests**

```bash
cd frontend && pnpm test --run src/lib/lsystemTurtle.test.ts
```

- [ ] **Step 4: Commit**

---

### Task 9: L-System WebGL line renderer

**Files:**
- Create: `frontend/src/lib/webgl/lsystem.glsl.ts`
- Create: `frontend/src/lib/webgl/lsystemRenderer.ts`

**Interfaces:**
- Consumes: `Segment[]` from lsystemTurtle
- Produces: WebGL program that draws segments using `gl.LINES`

- [ ] **Step 1: Create `lsystem.glsl.ts` — minimal shader for line rendering**

```typescript
export const LINE_VERTEX_SHADER = `
attribute vec2 a_position;
attribute vec3 a_color;
uniform vec2 u_resolution;
uniform vec2 u_offset;
uniform float u_zoom;
varying vec3 v_color;

void main() {
  vec2 pos = a_position * u_zoom + u_offset;
  pos.x = pos.x / (u_resolution.x / 2.0);
  pos.y = pos.y / (u_resolution.y / 2.0);
  gl_Position = vec4(pos, 0.0, 1.0);
  v_color = a_color;
}
`;

export const LINE_FRAGMENT_SHADER = `
precision highp float;
varying vec3 v_color;
uniform vec3 u_background;
uniform int u_blendMode;

${GLSL_BLEND}

void main() {
  gl_FragColor = vec4(blendLayer(v_color, u_background, u_blendMode), 1.0);
}
`;
```

- [ ] **Step 2: Create `lsystemRenderer.ts`**

```typescript
import type { Segment } from '../lsystemTurtle';
import { createProgram, getUniformLocation } from './renderer';
import {
  LINE_VERTEX_SHADER,
  LINE_FRAGMENT_SHADER,
} from './lsystem.glsl';

export interface LSystemRenderer {
  setSegments(segments: Segment[]): void;
  draw(gl: WebGL2RenderingContext): void;
  resize(width: number, height: number): void;
  free(): void;
}

interface ColoredVertex {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
}

export function createLSystemRenderer(
  gl: WebGL2RenderingContext,
  foreground: [number, number, number],
  background: [number, number, number],
  blendMode: number,
  zoom: number,
  offset: [number, number],
): LSystemRenderer {
  const { program } = createProgram(gl, LINE_VERTEX_SHADER, LINE_FRAGMENT_SHADER, {
    a_position: 0,
    a_color: 1,
  });

  const uResolution = getUniformLocation(gl, program, 'u_resolution');
  const uOffset = getUniformLocation(gl, program, 'u_offset');
  const uZoom = getUniformLocation(gl, program, 'u_zoom');
  const uBackground = getUniformLocation(gl, program, 'u_background');
  const uBlendMode = getUniformLocation(gl, program, 'u_blendMode');

  // Vertex buffer: interleaved position (2 floats) + color (3 floats)
  const buffer = gl.createBuffer()!;
  let vertexCount = 0;
  let resolution: [number, number] = [0, 0];

  return {
    setSegments(segments: Segment[]) {
      const vertices: ColoredVertex[] = [];
      for (const seg of segments) {
        vertices.push(
          { x: seg.x1, y: seg.y1, r: foreground[0], g: foreground[1], b: foreground[2] },
          { x: seg.x2, y: seg.y2, r: foreground[0], g: foreground[1], b: foreground[2] },
        );
      }

      vertexCount = vertices.length;
      const floats = new Float32Array(vertexCount * 5);
      for (let i = 0; i < vertexCount; i++) {
        const v = vertices[i];
        floats[i * 5] = v.x;
        floats[i * 5 + 1] = v.y;
        floats[i * 5 + 2] = v.r;
        floats[i * 5 + 3] = v.g;
        floats[i * 5 + 4] = v.b;
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, floats, gl.DYNAMIC_DRAW);
    },

    draw(gl: WebGL2RenderingContext) {
      if (vertexCount === 0) return;

      gl.useProgram(program);
      gl.uniform2f(uResolution, resolution[0], resolution[1]);
      gl.uniform2f(uOffset, offset[0], offset[1]);
      gl.uniform1f(uZoom, zoom);
      gl.uniform3f(uBackground, background[0], background[1], background[2]);
      gl.uniform1i(uBlendMode, blendMode);

      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0); // position offset 0, stride 20
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8); // color offset 8, stride 20

      gl.drawArrays(gl.LINES, 0, vertexCount);
    },

    resize(width: number, height: number) {
      resolution = [width, height];
    },

    free() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
```

- [ ] **Step 3: Commit**

---

### Task 10: WebGLCanvas + LeftPanel integration

**Files:**
- Modify: `frontend/src/components/preview/WebGLCanvas.tsx`
- Modify: `frontend/src/components/panels/LeftPanel.tsx`
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: Update `WebGLCanvas.tsx`**

Changes needed:
- Import IFS and L-System shaders
- Add `'ifs'` and `'lsystem'` to the `families` arrays (in both accumulation and fallback paths)
- For IFS: add `u_t0_a..u_t5_f.p`, `u_numTransforms` uniforms to both uniform dicts
- For IFS: on uniform upload, extract transforms from `params.transforms` and upload up to 6 transforms
- For L-System: detect `family === 'lsystem'` and skip the accumulation/display pipeline
- For L-System: create `LSystemRenderer`, call `setSegments()` when params change, call `draw()` in render loop
- Add `lsystemRenderer` ref and a separate `lsystemSegments` state/ref

The L-System branch in the render loop:

```typescript
// At the top of the render function:
if (p.family === 'lsystem') {
  // Use L-System renderer instead of accumulation
  const lsRenderer = lsystemRendererRef.current;
  if (lsRenderer) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(p.color.background[0], p.color.background[1], p.color.background[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    lsRenderer.draw(gl);
  }
  animationRef.current = requestAnimationFrame(render);
  return;
}
```

L-System segment update:

```typescript
// When params change and family is lsystem, recalculate segments
// (on release or drag, based on trigger mode)
useEffect(() => {
  if (params.family !== 'lsystem') return;
  const segments = runLSystem(/* convert params */);
  lsystemRenderer.current?.setSegments(segments);
}, [/* params that affect L-System */]);
```

For the IFS uniform upload, after the existing `u_density`/`u_chaos` lines:

```typescript
if (p.family === 'ifs') {
  const ifsParams = p as IFSSpecific;
  const numT = Math.min(ifsParams.transforms.length, 6);
  gl.uniform1i(uniforms.u_numTransforms, numT);
  for (let i = 0; i < numT; i++) {
    const t = ifsParams.transforms[i];
    const base = `u_t${i}_`;
    gl.uniform1f(uniforms[`${base}a`], t.a);
    gl.uniform1f(uniforms[`${base}b`], t.b);
    gl.uniform1f(uniforms[`${base}c`], t.c);
    gl.uniform1f(uniforms[`${base}d`], t.d);
    gl.uniform1f(uniforms[`${base}e`], t.e);
    gl.uniform1f(uniforms[`${base}f`], t.f);
    gl.uniform1f(uniforms[`${base}p`], t.prob);
  }
}
```

- [ ] **Step 2: Update `LeftPanel.tsx`**

Changes:
- Add `'ifs'` and `'lsystem'` to the family `<select>` options
- For IFS: render `<IFSEditor>` component instead of equation sliders when `params.family === 'ifs'`
- For L-System: render `<LSystemEditor>` + `<LSysPreviewSettings>` when `params.family === 'lsystem'`
- IFS editor: `transforms` array editor with add/remove transform buttons
- L-System editor: `axiom` text input, `rules` table, `iterations` slider, `angle` slider, etc.
- Show `preview` sensory sliders ONLY for non-L-System families (IFS shows them)
- Update `EQUATION_CONFIGS` to ignore IFS/LSystem (they use their own editors)

```typescript
// In the equation parameters section:
{params.family === 'ifs' ? (
  <IFSEditor transforms={params.transforms} onChange={...} />
) : params.family === 'lsystem' ? (
  <LSystemEditor params={params} onChange={...} />
) : (
  // existing equation sliders
)}
```

- [ ] **Step 3: Commit**

---

### Task 11: IFS and LSystem editor components

**Files:**
- Create: `frontend/src/components/panels/IFSEditor.tsx`
- Create: `frontend/src/components/panels/LSystemEditor.tsx`
- Create: `frontend/src/components/panels/LSysPreviewSettings.tsx`

- [ ] **Step 1: `IFSEditor.tsx` — Collapsible transform card editor**

Each transform card shows 6 number sliders (a-f) + 1 prob slider. Support add/remove transform.

```typescript
interface IFSEditorProps {
  transforms: IFSTransform[];
  onChange: (transforms: IFSTransform[]) => void;
}
```

One `<details>`/`<summary>` element per transform. Prob bar shows normalized percentage at card bottom. Warning bar if prob sum != 1.

- [ ] **Step 2: `LSystemEditor.tsx` — Axiom + rules + sliders**

```typescript
interface LSystemEditorProps {
  params: LSystemSpecific;
  onChange: (path: string, value: unknown) => void;
}
```

Fields: `axiom` text input, `rules` table (symbol + replacement text inputs + add/remove row), `iterations` slider (1-9), `angle` slider, `stepLength` slider, `startingAngle` slider.

- [ ] **Step 3: `LSysPreviewSettings.tsx` — Trigger mode + quality**

```typescript
interface LSysPreviewSettingsProps {
  triggerMode: LSystemPreviewSettings['triggerMode'];
  quality: LSystemPreviewSettings['quality'];
  onChange: (key: 'triggerMode' | 'quality', value: string) => void;
}
```

Radio buttons or dropdown for: 触发方式（拖动时/松手时/手动），预览精度（低/中/高）。

- [ ] **Step 4: Commit**

---

### Task 12: Integration tests

**Files:** (see individual tasks above for per-task tests)

- [ ] **Step 1: Verify backend coverage**

```bash
cd backend && uv run pytest --cov --cov-report=term-missing --ignore=backend/tests/test_agent.py
```

Ensure >85% coverage on new files.

- [ ] **Step 2: Verify frontend tests**

```bash
cd frontend && pnpm test --run
```

- [ ] **Step 3: Verify TypeScript**

```bash
cd frontend && npx tsc --noEmit
```

- [ ] **Step 4: Final commit**

```bash
git add -A && git commit -m "chore: add test coverage for IFS and L-System

完善 IFS 和 L-System 的前后端测试覆盖"
```
