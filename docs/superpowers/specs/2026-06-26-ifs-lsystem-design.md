# IFS & L-System 模块扩展设计文档

## 概述

为 auto_fractal 新增两类全新算法家族：**迭代函数系统（IFS）** 和 **L-System 形状语法**。与现有 6 个吸引子家族并列，分别新增 `modules/ifs/` 和 `modules/lsystem/`。

## 渲染模式区分

现有吸引子（Clifford、de Jong 等）与 IFS 同为**点云密度累积**；L-System 为**线段路径渲染**。

| 类别 | 渲染模式 | 管线复用 |
|:---|:---|:---|
| IFS | 点云密度累积 | 复用现有 WebGL + Numba 管线，仅换迭代公式 |
| L-System | 线段路径 | 新增线渲染管线；CPU 端 turtle 解释器生成线段数组 |

## IFS

### 参数模型（schema.json）

- `transforms`：仿射变换数组 `[a, b, c, d, e, f, prob]`
- `affineMode`：`"deterministic"` / `"random"`（默认随机）
- `iterations`：迭代次数（默认 1,000,000）
- `initialX`、`initialY`：初始坐标（默认 0）
- `colorByTransform`：按变换着色（默认 `true`）

### 渲染

- **前端**：`webgl/ifs.glsl.ts` — 随机游走迭代，复用点云累积管线
- **后端**：`modules/ifs/offline.py` — Numba 加速，输出密度矩阵，统一后处理

### 内建预设

Barnsley fern（4 变换）、Sierpinski triangle（3 变换）、Dragon curve（2 变换）

### 前端 UI 改动

现有 `GeneEditor` 基础上，新增折叠卡片式变换编辑器（每项 6 个滑条 + 1 个概率滑块），支持新增/删除变换。

## L-System

### 参数模型（schema.json）

- `axiom`：初始字符串（默认 `"F"`）
- `rules`：重写规则列表 `[{symbol, replacement}]`
- `iterations`：代数（默认 4，硬上限 9）
- `angle`：转角度数（默认 25）
- `stepLength`：步长（默认 10）
- `startingAngle`：初始方向角（默认 90）
- `drawSymbols`：绘制符号（默认 `"F"`）
- `pushPopSymbols`：推弹栈符号（默认 `"[]"`）
- `turnSymbols`：`{left: "+", right: "-"}`

### 渲染流程

```
用户调整参数松手
       ↓
Web Worker (turtle 解释器) → 流式展开字符串 + 行走
       ↓
线段数组 {x1, y1, x2, y2, color?}[]
       ↓
WebGL LINES 绘制 → 屏幕
```

- **前端**：`frontend/src/lib/lsystemTurtle.ts` — CPU 端 turtle 解释器（Worker 内运行）
- **WebGL**：`webgl/lsystem.glsl.ts` + `webgl/lsystemRenderer.ts` — `gl.LINES` 绘制
- **后端**：`modules/lsystem/offline.py` — Python turtle → Pillow → TIFF（不依赖 Numba）

### 线段上限与防卡死策略

- **代数硬上限**：schema 中 `iterations.maximum = 9`
- **线段预算**：turtle 行走过程中 ≥ 50 万段立即停止，显示部分结果并提示
- **Web Worker**：字符串重写 + 行走在 Worker 线程执行，主线程不冻结
- **超时熔断**：Worker 内 3000ms 超时未完成 → 使用上一帧有效结果

### 内建预设

Koch curve、Sierpinski arrowhead、Fractal plant、Hilbert curve、Dragon curve（L-System 版）

### 预览设置（L-System 专属，其他家族不显示）

**触发方式**：拖动时 / 松手时（默认）/ 手动
**预览精度**：低 / 中 / 高（默认）

- 低精度自动降 2 代（最低 1 代）、截断 5 万段；中精度降 1 代；高精度以用户设置的代数运行
- 预览设置面板放在 `LeftPanel` 中，仅当 `family === 'lsystem'` 时条件渲染

## 新增文件清单

```
modules/
├── ifs/
│   ├── __init__.py
│   ├── schema.json
│   └── offline.py
└── lsystem/
    ├── __init__.py
    ├── schema.json
    └── offline.py

frontend/src/webgl/
├── ifs.glsl.ts
├── lsystem.glsl.ts
└── lsystemRenderer.ts

frontend/src/lib/
└── lsystemTurtle.ts
```

## 集成改动（现有文件）

| 文件 | 改动 |
|:---|:---|
| `frontend/src/lib/types.ts` | `AttractorFamily` 联合类型扩展 `\| 'ifs' \| 'lsystem'` |
| `frontend/src/webgl/renderer.ts` | 新增 `lsystem` 分支 → 走线渲染管线 |
| `backend/services/renderer.py` | dispatcher 注册 `ifs`、`lsystem` |
| `frontend/src/lib/paramBridge.ts` | 由 schema 驱动，无需硬编码（确认） |

## 测试策略

### IFS

- 确定性回归：相同参数输出相同密度矩阵
- Numba import 分支：不可用时回退 CPython
- 概率收敛：迭代统计分布接近各变换的 `prob` 权重
- 预设加载：Barnsley fern 等 schema 校验

### L-System

- Turtle 行走正确性：已知符号序列 + 初始位置 → 验证终点
- 字符串展开：Koch 4 代 = 256 段
- 线段上限截断：超量规则验证截断不崩溃
- 前端 Worker 通信：验证线段数组正确回传
- 触发/精度模式：验证 `onChange` / `onChangeCommitted` 正确分派
- 离线渲染：Pillow 输出与预设 snapshot 匹配

## 错误处理

| 场景 | 处理 |
|:---|:---|
| L-System 含未定义符号 | turtle 跳过符号，有警告；前端校验标红 |
| IFS prob 之和 ≠ 1 | 前端提示，后端自动归一化 |
| L-System 字符串 > 100MB | Worker 超时熔断，保留上一帧 + 错误提示 |
| Numba 不可用 | IFS 已有 fallback；L-System 不依赖 Numba |
| WebGL 不支持 | `gl.LINES` 是 WebGL 1.0 基本特性，无兼容问题 |
| 自定义规则无限循环 | 代数硬上限阻止 |
