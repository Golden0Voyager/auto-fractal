# Tracing / Alienation (溯源与异化) MVP 架构文档

## 目标

验证一个完整的跨媒介生成艺术创作闭环：在浏览器中实时调整并预览不同算法家族的分形参数，导出符合画廊印刷标准的 8K 16-bit TIFF 物理媒介数字版画。

## 架构总览

```
┌─────────────────────────────────────────────────────────────┐
│                        浏览器前端                             │
│  React + TypeScript + Vite + 原生 WebGL                      │
│  ├─ 技术参数滑块（粒子密度、混沌微扰、曝光度、伽马值、缩放）  │
│  ├─ 基因编辑器（JSON 参数直接编辑）                           │
│  ├─ WebGL 多 Program 实时预览与算法家族切换                   │
│  └─ 导出控制面板                                              │
└─────────────────────────────────────────────────────────────┘
                              │
                              │ HTTP / JSON
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                        FastAPI 后端                          │
│  ├─ 参数预设 CRUD（SQLite）                                   │
│  ├─ 离线渲染队列（内存）                                      │
│  ├─ 多算法 CPU 渲染器（Clifford / De Jong / Svensson）        │
│  └─ 16-bit TIFF 导出（tifffile）                              │
└─────────────────────────────────────────────────────────────┘
```

## 关键设计决策

### 多算法家族与动态派发

- **多态参数定义**：后端基于 Pydantic v2 `Union` 与 `discriminator="family"`，定义了多态参数校验模型 `FractalParams`。自动反序列化 SQLite 中的 JSON 参数到 `CliffordParams`、`DeJongParams` 或 `SvenssonParams`。
- **多 Program WebGL 编译**：前端原生 WebGLCanvas 在初始化时并行编译各个算法家族的 Shader 程序，并根据当前的 `family` 进行动态切换和 Uniform 绑定。
- **状态及残影清理**：引入基于 `family` 和参数的指纹计算机制，切换算法时自动重置 WebGL FBO 缓冲区，防止上一个分形轨道的残影污染当前预览。

### 双轨渲染

- **实时预览**：WebGL 片段着色器，每像素迭代吸引子方程，即时响应参数变化。
- **离线输出**：Python + NumPy/Numba CPU 高性能并发累积密度直方图，输出 16-bit TIFF，还原极其细腻的粒子质感。
- **共享契约**：前后端通过各家族模块下的 `schema.json` 共享参数的参数定义。

### 参数系统

- JSON Schema 是 canonical 格式。
- 技术滑块参数（粒子密度、混沌微扰、曝光度、伽马值）是物理参数的映射层，提供双向转换（`paramBridge.ts` & `paramConvert.ts`）。
- 基因编辑器允许直接编辑完整 JSON。

### 模块结构

每个分形家族一个目录：

```
modules/<family>/
├── schema.json      # 参数契约 (JSON Schema)
├── realtime.glsl.ts # WebGL 着色器 (GLSL source)
└── offline.py       # Numba / NumPy 离线渲染器
```

## 已知限制与后续方向

- **Agent**：MVP 未包含 Agent，计划 v1.1 加入最小文本转参数 Agent。
- **GPU 离线加速**：当前大尺寸离线渲染为 CPU 计算（由 Numba 优化），在 `[dependency-groups.render]` 中可选安装。
- **Adobe RGB ICC**：当前为可选外部文件；未提供时回退到 sRGB。
- **画笔与图片分析**：MVP 未实现，计划 v1.2 加入。

## 运行方式

```bash
# 后端
cd backend
uv run uvicorn main:app --reload --port 8000

# 前端
cd frontend
pnpm dev

# 测试
uv run pytest --cov
cd frontend && pnpm test --run
```
