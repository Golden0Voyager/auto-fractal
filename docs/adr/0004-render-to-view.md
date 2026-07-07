# ADR-0004: Render 视图参数重命名为 View

## 状态

Accepted

## 背景

在 ADR-0002 中，我们将输出技术参数从 `RenderSettings` 剥离到独立的 `OutputRecipe`，`render` 对象仅保留视图/观察参数（`zoom`、`offset_x`、`offset_y`、`gamma`、`exposure`、`splat_mode`）。然而，`render` 这个词在领域语言中仍然被定义为“最终离线渲染输出”（见 `CONTEXT.md`），继续用 `render` 表示“观察参数”会造成以下问题：

1. **领域语言与代码不一致**：`CONTEXT.md` 明确区分 `Render`（最终离线输出）与 `View`（浏览器端预览的视图/观察参数），但代码里 observation 参数却放在 `render` 键下。
2. **概念负担重**：新开发者容易误以为 `render` 控制输出迭代次数、尺寸或格式，而这些字段已迁移到 `output_recipe`。
3. **前端类型与后端模型命名冲突**：前端需要同时表达“后端返回的 render 对象”和“领域上的 View 概念”，增加了沟通成本。

因此，有必要将剩余的 `render` 视图参数统一重命名为 `view`，使代码、schema、API 与领域语言完全一致。

## 决策

将所有 `render` 视图/观察参数统一重命名为 `view`，并引入独立的 `View` 模型：

- **后端**：`backend/models/schemas.py` 中 `RenderSettings` 重命名为 `View`；所有 `*Params` 使用 `view: View`；`AnimationRequest` 使用 `view: View`；关键帧使用 `KeyframeView`。
- **前端**：`frontend/src/lib/types.ts` 中 `RenderSettings` 重命名为 `View`；`BaseParams`、家族参数、关键帧参数均使用 `view`。
- **JSON Schema**：`modules/<family>/schema.json` 中将顶层属性 `render` 重命名为 `view`，`required` 数组同步更新。
- **渲染/动画服务**：`backend/services/renderer.py`、`backend/services/animation_renderer.py` 从 `params.view` 读取视图参数。
- **Agent 路由**：`backend/routers/agent.py` 的系统提示词与参数校验使用 `view`。
- **前端桥接与组件**：`paramConvert.ts`、`paramBridge.ts`、`switchFamily.ts`、插值、`useTimeline`、`ViewParamsPanel`、`WebGLCanvas`、`KeyframeInspector`、`api.ts` 全部使用 `view`。

### View 字段

| 字段 | 含义 | 默认值 | 取值范围 |
|---|---|---|---|
| `zoom` | 缩放 | 1.0 | 0.1 – 10.0 |
| `offset_x` | X 轴偏移 | 0.0 | 任意 float |
| `offset_y` | Y 轴偏移 | 0.0 | 任意 float |
| `gamma` | 伽马值 | 2.0 | 0.1 – 5.0 |
| `exposure` | 曝光度 | 3.0 | 0.1 – 10.0 |
| `splat_mode` | 分布模式 | `gaussian` | `gaussian` / `binning` |

L-System 家族不依赖 `splat_mode`，其 `view` 对象省略该字段，与原先 `render` 的处理保持一致。

## 老数据迁移策略

必须保证数据库、本地 preset 以及外部 API 调用中仍在使用旧 `render` 键的 payload 继续可用。

### 后端迁移

- 所有家族 `*Params` 与 `AnimationRequest` 注册 `_migrate_legacy_param_fields` validator（`mode="before"`）：
  1. 若 `view` 与 `render` 同时存在，优先保留 `view`，丢弃 `render`；
  2. 若只有 `render`，先将其中的 `iterations`、`width`、`height`、`format` 提取到 `output_recipe`（与 `output_recipe` 已有字段合并，新字段优先）；
  3. 清理后的 `render` 对象重命名为 `view`。
- `View` 模型自身注册 `_drop_legacy_output_fields` validator，在直接反序列化 `view` 对象时丢弃遗留的输出字段，避免 Pydantic 校验失败。

### Schema 与运行时校验的口径

所有家族 `schema.json` 已将 `view` 列为 `required`，并移除 `render`，作为规范化 preset 的权威约束：新创建或编辑的 preset 必须显式使用 `view`。然而，运行时 Pydantic 模型仍保留向后兼容迁移逻辑，以便旧 preset 被加载、导入或作为遗留 API 请求传入时自动迁移。也就是说：

- **Schema 是严格的**：用于校验新数据、生成文档、前端表单校验。
- **运行时是宽容的**：通过迁移 validator 保证旧数据不中断。

### 前端迁移

- `fromBackendParams` / `fromBackendTimeline` 读取后端响应时，优先使用 `view`；缺失时回退到旧 `render`。
- `toBackendParams` / `toBackendTimeline` 始终序列化为 `view`，不再发送 `render`。

## 后果

### 正面

- 代码、schema、API 与 `CONTEXT.md` 中的领域语言完全一致，`View` 成为 observation 参数的 canonical 名称。
- 消除了 `render` 一词同时表示“离线输出”和“观察参数”的歧义。
- 动画关键帧仅插值 `view` 字段，输出配方 `output_recipe` 保持全局不变，职责更清晰。
- 老 preset 和 API payload 无需手动迁移即可在新版本加载。

### 负面

- 后端、前端、八个家族 schema、渲染/动画服务、右侧面板 UI 等大量文件需要同步重命名，改动面较广。
- 老 preset 与 API payload 中的 `render` 字段在 Pydantic validator 层自动迁移到 `view` + `output_recipe`，无需保留 `RenderSettings` 别名。

### 风险与缓解

- **风险**：前端或后端残留 `render` 引用导致运行时错误。  
  **缓解**：全局搜索 `render` 关键字，确认仅保留在迁移 validator、legacy fallback 以及必要的类型别名中。
- **风险**：旧 `render` payload 中的输出字段在迁移时被错误丢弃。  
  **缓解**：`_migrate_legacy_param_fields` 明确提取 `iterations`/`width`/`height`/`format` 到 `output_recipe`，并补充单测覆盖。
