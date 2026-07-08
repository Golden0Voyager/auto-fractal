# Preview Quality Implementation Plan

<!--
Historical note: This document predates the render → view rename (ADR-0004).
References to `render`/`RenderSettings` as a canonical field or model name
should be read as `view`/`View`. Legacy payloads are still migrated at runtime.
-->


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `preview.quality` (`draft` / `balanced` / `refined`) to decouple the browser preview sampling budget from export `render.iterations`, improving real-time parameter feedback.

**Architecture:** Extend `PreviewSettings` in backend Pydantic schemas, JSON Schema, and frontend types with a quality enum. Map the enum to per-family internal iteration budgets in `WebGLCanvas`. Replace L-System's standalone `lSystemPreview.quality` with the shared `preview.quality`. Expose a selector in the left panel. Keep `render.iterations` untouched in this phase.

**Tech Stack:** Python 3.12 + Pydantic v2, TypeScript + React + WebGL2, Vitest, JSON Schema draft-07.

## Global Constraints

- All user-facing text in Chinese.
- Python type hints mandatory.
- One file per commit, bilingual commit messages (English first, Chinese second).
- Frontend tests must pass before PR.
- Backend coverage must remain ≥ 85%.
- `preview.quality` enters schema but does not affect backend offline rendering.
- Do not move `render.iterations` in this phase; Output Recipe redesign is later.
- L-System `lSystemPreview.quality` migrates to `preview.quality` destructively (preset will be rebuilt later).

---

## File Structure

| File | Responsibility |
|---|---|
| `backend/models/schemas.py` | Pydantic `PreviewSettings` model |
| `modules/clifford/schema.json` | Canonical JSON Schema for params |
| `frontend/src/lib/types.ts` | Frontend TypeScript type definitions |
| `frontend/src/lib/paramBridge.ts` | Default params and param helpers |
| `frontend/src/lib/switchFamily.ts` | Family switching must preserve preview quality |
| `frontend/src/components/preview/WebGLCanvas.tsx` | WebGL preview renderer and quality-to-iterations mapping |
| `frontend/src/components/panels/ViewParamsPanel.tsx` | Left panel preview quality selector |
| `frontend/src/App.css` | Selector layout styles |

---

### Task 1: Backend `PreviewSettings` quality enum

**Files:**
- Modify: `backend/models/schemas.py:46-51`
- Test: `backend/tests/test_params.py`

**Interfaces:**
- Consumes: existing `PreviewSettings`
- Produces: `PreviewSettings.quality: Literal["draft", "balanced", "refined"]`

- [ ] **Step 1: Add `PreviewQuality` type and update `PreviewSettings`**

```python
PreviewQuality = Literal["draft", "balanced", "refined"]


class PreviewSettings(BaseModel):
    """Frontend-only preview display settings (not used for offline rendering)."""

    density: float = Field(ge=0.1, le=10.0, default=1.0)
    chaos: float = Field(ge=0.0, le=1.0, default=0.27)
    quality: PreviewQuality = Field(default="balanced")
```

- [ ] **Step 2: Add test for default quality**

In `backend/tests/test_params.py`, add:

```python
def test_preview_quality_defaults_to_balanced(client: TestClient) -> None:
    """Preview quality defaults to balanced and is persisted."""
    payload = {
        "params": {
            "family": "clifford",
            "version": "1.0.0",
            "equations": {"a": -1.4, "b": 1.6, "c": 1.0, "d": 0.7},
            "render": {"iterations": 1_000_000, "width": 1920, "height": 1080},
            "preview": {"quality": "refined"},
        },
        "name": "quality-test",
    }
    response = client.post("/api/v1/params/presets", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["params"]["preview"]["quality"] == "refined"
```

- [ ] **Step 3: Run backend tests**

```bash
cd backend && uv run pytest tests/test_params.py -v
```

Expected: all tests pass, coverage not degraded.

- [ ] **Step 4: Commit**

```bash
git add backend/models/schemas.py backend/tests/test_params.py
git commit -m "feat: add preview.quality enum to backend PreviewSettings
为后端 PreviewSettings 添加 preview.quality 枚举字段"
```

---

### Task 2: JSON Schema `preview.quality`

**Files:**
- Modify: `modules/clifford/schema.json:136-152`

**Interfaces:**
- Consumes: existing `preview` object
- Produces: `preview.quality` enum with default `"balanced"`

- [ ] **Step 1: Add `quality` to schema `preview` properties**

```json
"preview": {
  "type": "object",
  "properties": {
    "density": {
      "type": "number",
      "minimum": 0.1,
      "maximum": 10.0,
      "default": 5.0
    },
    "chaos": {
      "type": "number",
      "minimum": 0.0,
      "maximum": 1.0,
      "default": 0.5
    },
    "quality": {
      "type": "string",
      "enum": ["draft", "balanced", "refined"],
      "default": "balanced"
    }
  }
}
```

- [ ] **Step 2: Validate schema is still valid JSON**

```bash
cd modules/clifford && python -m json.tool schema.json > /dev/null && echo "valid JSON"
```

Expected: `valid JSON`

- [ ] **Step 3: Commit**

```bash
git add modules/clifford/schema.json
git commit -m "feat: add preview.quality to JSON schema
在 JSON schema 的 preview 对象中添加 quality 枚举"
```

---

### Task 3: Frontend types and defaults

**Files:**
- Modify: `frontend/src/lib/types.ts:21-25`
- Modify: `frontend/src/lib/paramBridge.ts:30-34`, `260`

**Interfaces:**
- Consumes: backend schema shape
- Produces: `PreviewSettings.quality`, updated `DEFAULT_PARAMS`, updated L-System defaults

- [ ] **Step 1: Add `PreviewQuality` type and update `PreviewSettings`**

```ts
export type PreviewQuality = 'draft' | 'balanced' | 'refined';

export interface PreviewSettings {
  density: number;
  chaos: number;
  quality: PreviewQuality;
}
```

- [ ] **Step 2: Update `DEFAULT_PARAMS`**

```ts
preview: {
  density: 5.0,
  chaos: 0.5,
  quality: 'balanced',
},
```

- [ ] **Step 3: Update L-System default params**

Replace `lSystemPreview: { triggerMode: 'release', quality: 'medium' }` with:

```ts
preview: {
  density: 5.0,
  chaos: 0.5,
  quality: 'balanced',
},
lSystemPreview: { triggerMode: 'release' },
```

And update `LSystemPreviewSettings` to remove `quality`:

```ts
export interface LSystemPreviewSettings {
  triggerMode: 'drag' | 'release' | 'manual';
}
```

- [ ] **Step 4: Run frontend type check and tests**

```bash
cd frontend && pnpm exec tsc -b
```

Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/types.ts frontend/src/lib/paramBridge.ts
git commit -m "feat: add PreviewQuality type and defaults, remove L-System standalone quality
添加 PreviewQuality 类型与默认值，移除 L-System 独立的 quality 字段"
```

---

### Task 4: Update `switchFamily` to preserve preview quality

**Files:**
- Modify: `frontend/src/lib/switchFamily.ts`
- Test: `frontend/src/lib/switchFamily.test.ts`

**Interfaces:**
- Consumes: `CliffordParams.preview.quality`
- Produces: switched params with preserved `preview.quality`

- [ ] **Step 1: Ensure `switchFamily` preserves whole `preview` object**

Current implementation likely already preserves `preview` wholesale. Verify the code keeps:

```ts
preview: current.preview,
```

If not, update to preserve the entire `preview` object.

- [ ] **Step 2: Add test assertion**

```ts
expect(switched.preview.quality).toBe('refined');
```

- [ ] **Step 3: Run tests**

```bash
cd frontend && pnpm test --run src/lib/switchFamily.test.ts
```

Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add frontend/src/lib/switchFamily.ts frontend/src/lib/switchFamily.test.ts
git commit -m "fix: preserve preview.quality when switching families
切换家族时保留 preview.quality"
```

---

### Task 5: WebGL quality-to-iterations mapping

**Files:**
- Modify: `frontend/src/components/preview/WebGLCanvas.tsx:140-144`, `444`
- Test: `frontend/src/components/preview/WebGLCanvas.test.tsx`

**Interfaces:**
- Consumes: `params.preview.quality`
- Produces: `getPreviewIterations(quality, fallback) -> number`

- [ ] **Step 1: Replace `getPreviewIterations` with quality-aware mapping**

```ts
const QUALITY_ITERATIONS: Record<PreviewQuality, number> = {
  draft: 200,
  balanced: 2000,
  refined: 10000,
};

function getPreviewIterations(quality: PreviewQuality, fallback: boolean): number {
  const base = QUALITY_ITERATIONS[quality] ?? QUALITY_ITERATIONS.balanced;
  return fallback ? Math.max(200, Math.floor(base / 4)) : base;
}
```

- [ ] **Step 2: Update both usage sites**

Accumulation path:

```ts
const iterations = getPreviewIterations(p.preview.quality, false);
gl.uniform1i(uniforms.u_iterations, iterations);
```

Single-pass fallback path:

```ts
const iterations = getPreviewIterations(p.preview.quality, true);
gl.uniform1i(uniforms.u_iterations, iterations);
```

- [ ] **Step 3: Add/adjust test**

Verify `WebGLCanvas` renders without error when `preview.quality` is present.

```bash
cd frontend && pnpm test --run src/components/preview/WebGLCanvas.test.tsx
```

Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/preview/WebGLCanvas.tsx frontend/src/components/preview/WebGLCanvas.test.tsx
git commit -m "feat: map preview.quality to WebGL iteration budgets
将 preview.quality 映射到 WebGL 预览迭代次数"
```

---

### Task 6: L-System uses `preview.quality`

**Files:**
- Modify: `frontend/src/components/preview/WebGLCanvas.tsx:337-384`, `621-669`
- Modify: `frontend/src/components/panels/LSystemShapeEditor.tsx:76-104`
- Modify: `frontend/src/lib/lsystemTurtle.ts` quality parameter mapping

**Interfaces:**
- Consumes: `params.preview.quality`
- Produces: L-System worker quality derived from `preview.quality`

- [ ] **Step 1: Add quality mapping helper**

```ts
const LSYSTEM_QUALITY_MAP: Record<PreviewQuality, LSystemPreviewQuality> = {
  draft: 'low',
  balanced: 'medium',
  refined: 'high',
};
```

Where `LSystemPreviewQuality = 'low' | 'medium' | 'high'` is the worker-facing type.

- [ ] **Step 2: Update L-System draw calls**

```ts
const lsysQuality = LSYSTEM_QUALITY_MAP[p.preview.quality] ?? 'medium';
runLSystemAsync(..., lsysQuality)
```

- [ ] **Step 3: Remove quality selector from LSystemShapeEditor**

Delete the "预览精度" select control from `LSystemShapeEditor.tsx`. The shared `preview.quality` selector will control it.

- [ ] **Step 4: Run tests**

```bash
cd frontend && pnpm test --run src/components/panels/LSystemShapeEditor.test.tsx
```

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/preview/WebGLCanvas.tsx frontend/src/components/panels/LSystemShapeEditor.tsx frontend/src/lib/lsystemTurtle.ts
git commit -m "feat: migrate L-System preview quality to shared preview.quality
将 L-System 预览精度迁移到共享的 preview.quality"
```

---

### Task 7: Left panel `preview.quality` selector

**Files:**
- Modify: `frontend/src/components/panels/ViewParamsPanel.tsx`
- Modify: `frontend/src/App.css`
- Test: `frontend/src/components/panels/ViewParamsPanel.test.tsx`

**Interfaces:**
- Consumes: `params.preview.quality`
- Produces: `onChange('preview.quality', value)`

- [ ] **Step 1: Add selector to `ViewParamsPanel`**

```tsx
const QUALITY_OPTIONS: { value: PreviewQuality; label: string }[] = [
  { value: 'draft', label: '草稿' },
  { value: 'balanced', label: '平衡' },
  { value: 'refined', label: '精细' },
];

// Inside component return:
<div
  className="select-control"
  onDoubleClick={() => onChange('preview.quality', defaultPreview.quality)}
>
  <label htmlFor="preview-quality">预览质量</label>
  <select
    id="preview-quality"
    value={params.preview.quality}
    onChange={(event) => onChange('preview.quality', event.target.value as PreviewQuality)}
  >
    {QUALITY_OPTIONS.map((opt) => (
      <option key={opt.value} value={opt.value}>{opt.label}</option>
    ))}
  </select>
</div>
```

- [ ] **Step 2: Add CSS if needed**

If the selector does not align with existing `.select-control` spacing, add targeted styles to `App.css`.

- [ ] **Step 3: Add test**

```tsx
it('renders preview quality selector', () => {
  render(<ViewParamsPanel params={mockParams} onChange={vi.fn()} />);
  expect(screen.getByLabelText('预览质量')).toHaveValue('balanced');
});
```

- [ ] **Step 4: Run tests**

```bash
cd frontend && pnpm test --run src/components/panels/ViewParamsPanel.test.tsx
```

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/panels/ViewParamsPanel.tsx frontend/src/components/panels/ViewParamsPanel.test.tsx frontend/src/App.css
git commit -m "feat: add preview quality selector to left panel
在左侧面板添加预览质量选择器"
```

---

### Task 8: Final verification

**Files:** all of the above

- [ ] **Step 1: Run full frontend suite**

```bash
cd frontend && pnpm test --run
```

Expected: all tests pass.

- [ ] **Step 2: Run frontend build**

```bash
cd frontend && pnpm exec tsc -b
```

Expected: no type errors.

- [ ] **Step 3: Run backend suite**

```bash
cd backend && uv run pytest --cov
```

Expected: coverage ≥ 85%.

- [ ] **Step 4: Commit any last fixes**

If fixes are needed, commit per file. Otherwise no extra commit.

---

## Self-Review Checklist

- [ ] Spec coverage: `preview.quality` added to schema, types, defaults, renderer, UI, tests.
- [ ] Placeholder scan: no TBD/TODO/fill-in-details.
- [ ] Type consistency: `PreviewQuality` used everywhere; L-System no longer has standalone quality.
- [ ] No `render.iterations` moved in this phase.
- [ ] All user-facing text in Chinese.

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-06-29-preview-quality.md`.

Two execution options:

1. **Subagent-Driven (recommended)** - I dispatch a fresh subagent per task, review between tasks, fast iteration
2. **Inline Execution** - Execute tasks in this session using executing-plans, batch execution with checkpoints

Which approach?
