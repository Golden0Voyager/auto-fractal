# ADR-0001: Preview Quality 与 Render Iterations 分离

## 状态

Accepted

## 背景

在 auto_fractal 项目中，用户通过浏览器端 WebGL 实时预览调整分形参数，最终由后端 Python + Numba CPU 渲染器输出 8K TIFF 数字版画。

最初，`render.iterations` 同时被两件事消费：

1. 后端导出服务：需要 1M–100M 次迭代，追求画廊级密度
2. 前端 WebGL 预览：通过 `getPreviewIterations()` 被压缩到最多 200 次

这导致两个领域概念被混用在一个参数里，用户调整 export 迭代次数时预览几乎无变化，而预览的响应性又无法通过独立参数优化。

## 决策

将 `Preview` 与 `Render` 拆分为两个独立的领域概念：

- **Render**：仅指最终离线输出，由 `render.iterations` 等参数控制
- **Preview**：仅指浏览器实时预览，新增 `preview.quality` 参数控制

`preview.quality` 采用三档离散枚举：

| 档位 | 吸引子/IFS 预览迭代 | L-System 展开精度 | 使用场景 |
|---|---|---|---|
| `draft` | 200 | 低精度 | 用户拖动滑块时，保证 60fps |
| `balanced` | 2000 | 中精度 | 日常参数探索的默认档 |
| `refined` | 10000 | 高精度 | 用户停止交互后自动收敛的高保真预览 |

`preview.quality` 位于 `CliffordParams.preview` 对象中，与 `preview.density`、`preview.chaos` 并列。它随 params 一起被 preset、undo/redo、基因编辑器持久化。

## 自适应策略

1. **交互自适应（主）**：用户拖动参数时强制使用 `draft`，停止交互 300ms 后自动升到 `balanced`/`refined`
2. **设备自适应（兜底）**：若检测到 `EXT_color_buffer_float` 不可用或帧时间持续高于 33ms，将三档对应的实际采样预算整体下调

## 后果

### 正面

- 预览参数不再和导出参数耦合，用户可以独立优化探索体验
- 三档语义统一，L-System 原先的 `low/medium/high` 将迁移到 `draft/balanced/refined`
- 交互自适应显著改善