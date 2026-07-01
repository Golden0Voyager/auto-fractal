# 动画模式交互优化与新算法家族参数编辑器设计

## 1. 目标与范围

把“动画模式”和“新算法家族（IFS / L-System）参数调整”这两块前端交互统一重做，解决用户反馈的“动画模式交互不友好”和“新家族前端参数调整交互逻辑需优化”问题。

核心目标：

- 动画：让关键帧的创建、查看、修改变成可视化的“点一下就知道在做什么”。
- IFS：把抽象的 7 个系数转换成“预设 + 几何语义 + 概率可视化”。
- L-System：把规则编辑器从抽屉里拿出来，并真正按用户选择的触发时机重算预览。

后端接口（`/api/v1/animation/render`、各家族 schema、`OutputRecipe`）**保持不变**，所有改动集中在前端组件与状态管理。

## 2. 动画模式重设计

### 2.1 信息架构调整

当前 `AnimationPanel` 从上到下是：AI 草稿 → 播放控制 → 时间轴 → 关键帧列表 → 导出。这会把最高频操作（时间轴、关键帧）和低频操作（AI 草稿）混排。

新布局：

1. **顶部工具条**：播放/暂停/停止、添加关键帧、循环模式、时长、FPS。
2. **可视化时间轴**：可拖拽播放头 + 关键帧标记 + 悬停显示时间。
3. **关键帧检查器**：点击关键帧后，右侧面板显示该关键帧的“参数快照”，可编辑。
4. **输出设置条**：动画模式下保留 `OutputRecipe` 的宽度/高度/迭代次数/DPI/格式/色彩空间快速入口。
5. **AI 草稿折叠区**：默认收起，减少视觉噪音。

### 2.2 组件拆分

新增/重命名组件：

- `TimelineScrubber`：保留但增强为可拖拽播放头；支持 `mousedown` 开始拖拽、`mousemove` 更新、`mouseup` 结束；点击轨道跳转。
- `KeyframeMarkers`：从时间轴中拆出，负责渲染关键帧标记并支持拖拽调整关键帧时间。
- `KeyframeInspector`：新增。选中关键帧时显示其 `KeyframeParams`，允许直接编辑该关键帧的 `equations`/`render`/`color`/IFS transforms/L-System rules；不修改基础 `params`。
- `AnimationToolbar`：新增。整合播放控制、时长/FPS、循环模式、添加关键帧。
- `AnimationOutputStrip`：新增。在动画模式下显示/编辑 `params.outputRecipe`，复用 `RightPanel` 中的输出设置输入控件，确保与探索模式编辑的是同一份状态。

### 2.3 状态与数据流

- `useTimeline` 新增 `selectedKeyframeIndex` 与 `updateKeyframeTime(index, time)`。
- `useAnimationPlayback` 播放时若用户正在拖拽播放头，自动暂停；拖拽结束后恢复播放（如果之前是播放状态）。
- `buildAnimationRequest` 继续从 `params.outputRecipe` 读取输出配置，解决“动画模式看不到输出设置”的问题。

### 2.4 交互细节

- 时间轴 `cursor` 改为播放头可拖拽；关键帧标记也支持左右拖拽改变时间。
- 关键帧列表不再只显示时间，而是显示一个“参数摘要徽章”（例如吸引子显示 `a=-1.4`，IFS 显示 `4 transforms`，L-System 显示 `it=4`）。
- 选中关键帧后，按 `Delete` 删除；`Ctrl/Cmd + D` 复制该关键帧到当前播放头位置。
- 导出前若关键帧少于 2 个，禁用导出按钮并提示。

## 3. IFS 参数编辑器重设计

### 3.1 当前问题

`IFSShapeEditor` 把每个变换的 7 个系数平铺成滑块，用户很难理解 `a/b/c/d/e/f` 的几何含义，也没有快速回到经典图形的方式。

### 3.2 改进方案

- **预设模板按钮**：新增 `IFS_PRESETS = [Barnsley Fern, Sierpinski Triangle, Dragon Curve]`，一键替换整个 `transforms` 数组。
- **变换卡片增强**：
  - 每个变换的 7 个滑块分组为“矩阵（a,b,c,d）”和“平移（e,f）”两列。
  - 显示该变换的“概率条”，直观展示权重占比。
  - 概率自动归一化开关（默认开启）：开启时拖动 `prob` 自动按比例调整其他变换概率，总和恒为 1。
- **概率分布条**：在卡片顶部用 CSS 条形图展示 6 个变换的概率分布。
- **变换操作**：保留添加/删除，新增“复制当前变换”。

### 3.3 组件调整

- `IFSShapeEditor` 接收 `params: IFSSpecific` 和 `onChange` 不变。
- 内部新增 `normalizeProbs` 辅助函数。
- 新增 `IFSPresetBar` 子组件。
- 新增 `TransformProbabilityBar` 子组件。

## 4. L-System 参数编辑器重设计

### 4.1 当前问题

- 规则编辑器折叠在 `details` 里，公理和规则不直观。
- `triggerMode` 只是存储，没有真正控制预览重算时机。
- 缺少经典预设（Koch、Hilbert、Plant 等）。

### 4.2 改进方案

- **预设模板按钮**：新增 `LSYSTEM_PRESETS = [Koch Curve, Sierpinski Arrowhead, Fractal Plant, Hilbert Curve, Dragon Curve]`，一键设置 axiom/rules/angle/iterations。
- **规则编辑器外置**：把“公理 + 规则列表”从抽屉移到主编辑区，规则用两列表格展示。
- **触发模式真正生效**：
  - `drag`：拖动滑块时实时重算（适合低代数）。
  - `release`：松手后重算（默认）。
  - `manual`：显示“重算预览”按钮，点击后才重算。
- **预览精度选择**：低（降 2 代、截断 5 万段）/ 中（降 1 代）/ 高（按设置代数），仅影响前端预览，不影响导出。
- **未定义符号高亮**：在规则输入框失去焦点时校验，未定义符号标红。

### 4.3 组件调整

- `LSystemShapeEditor` 增加 `onChange` 对 `lSystemPreview.precision` 的支持。
- `WebGLCanvas` 读取 `params.lSystemPreview.triggerMode` 和 `params.lSystemPreview.precision`：
  - `triggerMode` 为 `drag` 时，使用 `useDeferredValue` 降低优先级重算；
  - `release` 时监听 `pointerup` 后重算；
  - `manual` 时仅点击“重算预览”按钮后重算。
  - `precision` 决定预览实际使用的迭代次数（`low = max(1, iterations - 2)`，`medium = max(1, iterations - 1)`，`high = iterations`），并保留 50 万段上限。
- 新增 `LSystemPresetBar` 子组件。

## 5. 共享改动

### 5.1 类型扩展

`LSystemPreviewSettings` 增加 `precision`：

```ts
export interface LSystemPreviewSettings {
  triggerMode: 'drag' | 'release' | 'manual';
  precision: 'low' | 'medium' | 'high';
}
```

`paramBridge.ts` 默认值同步更新为 `{ triggerMode: 'release', precision: 'medium' }`。

### 5.2 预设数据结构

新增 `frontend/src/lib/familyPresets.ts`：

```ts
export const IFS_PRESETS: Record<string, { name: string; transforms: IFSTransform[] }>;
export const LSYSTEM_PRESETS: Record<string, { name: string; axiom: string; rules: LSystemRule[]; angle: number; iterations: number }>;
```

### 5.3 样式

- 统一使用现有 CSS 变量，不引入新设计系统。
- 关键帧选中态使用 `--accent` 边框高亮。
- 新增 `.animation-toolbar`、`.keyframe-inspector`、`.preset-bar` 等最小样式类。

## 6. 错误处理

- 关键帧时间冲突：允许同一时间存在多个关键帧，插值时按索引顺序处理（与现有逻辑一致）。
- IFS 概率归一化：开启自动归一化时保证总和为 1；关闭时保留现有警告。
- L-System 规则校验：符号长度限制 1，replacement 非空；未定义符号在预览时跳过并控制台警告。
- L-System 大字符串防护：预览时根据 `precision` 降低代数，并在 turtle 行走阶段保留 50 万段硬上限，避免主线程冻结。

## 7. 测试策略

- 单元测试：
  - `useTimeline` 新增/删除/选择/复制关键帧。
  - `TimelineScrubber` 拖拽事件正确计算时间。
  - `IFSShapeEditor` 概率归一化逻辑。
  - `LSystemShapeEditor` 触发模式与精度切换。
- 集成测试：
  - 动画模式下单切到探索模式再返回，时间轴状态不丢失。
  - 从 IFS/L-System 预设切换到自定义编辑，参数同步更新。
- 类型检查：`pnpm exec tsc -b`。
- 端到端：手动验证动画导出仍使用 `params.outputRecipe`。

## 8. 非目标

- 不修改后端 API、schema、渲染管线。
- 不引入新的图表库或 UI 组件库（继续使用原生 React + CSS）。
- 不做动画曲线可视化（超出当前范围，仅保留 easing 选择）。
- 不做 L-System 的 Web Worker（当前已在主线程运行，本次仅优化触发时机与精度）。
