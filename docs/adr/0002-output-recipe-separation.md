# ADR-0002: OutputRecipe 与视图/渲染参数分离

## 状态

Accepted

## 背景

在 auto_fractal 项目中，分形参数最初将“用户如何观察分形”与“最终输出成什么文件”两类概念混在同一个 `RenderSettings` 对象中。`render` 同时包含：

- **视图参数**：`zoom`、`offset_x`、`offset_y`、`gamma`、`exposure`、`splat_mode`——决定预览和最终画面怎么看；
- **输出技术参数**：`iterations`、`width`、`height`、`format`——决定离线渲染时生成多大的图像、跑多少次迭代、存成什么格式。

这带来三个问题：

1. **职责不清**：前端 WebGL 预览只需要视图参数，却不得不携带或忽略 `width`、`iterations` 等导出专用字段。
2. **动画与关键帧语义混乱**：动画关键帧只应插值视图参数，而输出尺寸、迭代次数不应随时间变化。
3. **领域模型与实现漂移**：根据 CONTEXT.md，最终印刷输出属于独立的“输出配方”概念，与观察参数应属不同聚合。

## 决策

将输出技术配置从 `RenderSettings` 中剥离，建立独立的 `OutputRecipe` 领域概念：

- **RenderSettings**：仅保留视图/观察参数（`zoom`、`offset_x`、`offset_y`、`gamma`、`exposure`、`splat_mode`）。
- **OutputRecipe**：承载最终离线输出的全部技术参数（`iterations`、`width`、`height`、`dpi`、`format`、`color_space`）。
- **FractalParams**：每个家族参数对象（`CliffordParams`、`DeJongParams`、…、`LSystemParams`）新增 `output_recipe: OutputRecipe` 字段。
- **AnimationRequest**：动画请求体新增 `output_recipe`，作为整个动画的全局输出配方，关键帧内只保留 `render` 视图参数。

### 移至 OutputRecipe 的字段

| 字段 | 含义 | 默认值 | 取值范围 |
|---|---|---|---|
| `iterations` | 离线渲染迭代次数 | 10 000 000 | 1 000 – 500 000 000 |
| `width` | 输出图像宽度（像素） | 1920 | 64 – 8192 |
| `height` | 输出图像高度（像素） | 1080 | 64 – 8192 |
| `dpi` | 印刷分辨率 | 300 | 72 – 600 |
| `format` | 文件格式 | `tiff` | `tiff` / `png` |
| `color_space` | 色彩空间 | `sRGB` | `sRGB` / `AdobeRGB` / `DisplayP3` |

### 前端类型映射

前端 TypeScript 类型新增 `OutputRecipe`，字段使用驼峰命名（`colorSpace`），后端使用蛇形命名（`color_space`）。转换层 `paramConvert.ts` 负责序列化与反序列化。

## 老数据迁移策略

必须保证数据库与本地 preset 中已有的旧格式 payload（`render` 内含 `iterations`/`width`/`height`/`format`）继续可用。

### 后端迁移

- 每个 `*Params` 家族模型与 `AnimationRequest` 均注册 `model_validator(mode="before")` `_migrate_output_recipe`：
  1. 若 `output_recipe` 已存在，其字段优先级最高；
  2. 否则将旧 `render.iterations`、`render.width`、`render.height`、`render.format` 移入 `output_recipe`；
  3. 清理后的 `render` 不再包含输出字段。
- `RenderSettings` 额外注册 `_migrate_legacy_output_fields`，在直接反序列化 `render` 对象时丢弃遗留的输出字段，避免 Pydantic 校验失败。

### 前端迁移

- `fromBackendParams` 读取后端响应时，优先使用 `output_recipe`；缺失时回退到旧 `render` 中的 `iterations`/`width`/`height`/`format`。
- `toBackendParams` 始终将 `outputRecipe` 序列化为 `output_recipe`，并确保 `render` 对象不再包含输出字段。

## 后果

### 正面

- 视图参数与输出技术参数职责清晰，前端预览、动画关键帧、离线渲染各自依赖正确的数据子集。
- 动画时间线不再携带不应插值的输出字段，关键帧模型更精简。
- 输出配方可在不改动观察视角的情况下独立保存和复用，例如同一组“视觉参数”可快速切换 4K/8K/印刷 DPI 输出。
- 老 preset 无需手动迁移即可在新版本加载。

### 负面

- 参数 schema 多出一层嵌套，preset 序列化体积略有增加。
- 需要同时更新后端 Pydantic、前端 TypeScript、八个家族 `schema.json`、渲染/导出/动画服务、右侧面板 UI，改动面较广。

### 风险与缓解

- **风险**：旧 preset 中 `render.width` 等字段若被忽略，用户可能误以为设置丢失。  
  **缓解**：后端迁移 validator 会自动提取旧字段到新位置，前端右侧面板统一读取 `params.outputRecipe.*`，UI 状态与持久化一致。
