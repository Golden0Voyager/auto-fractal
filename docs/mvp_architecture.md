# MVP 架构文档

## 目标

MVP 验证一个完整的创作闭环：在浏览器中实时调整 Clifford 吸引子参数，导出符合画廊印刷标准的 8K TIFF 分形作品。

## 架构总览

```
┌─────────────────────────────────────────────────────────────┐
│                        浏览器前端                             │
│  React + TypeScript + Vite + 原生 WebGL                      │
│  ├─ 感官滑块（生命张力、混沌侵蚀、亮度脉动、缩放）            │
│  ├─ 基因编辑器（JSON 参数直接编辑）                           │
│  ├─ WebGL 实时预览                                            │
│  └─ 导出控制面板                                              │
└─────────────────────────────────────────────────────────────┘
                              │
                              │ HTTP / JSON
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                        FastAPI 后端                          │
│  ├─ 参数预设 CRUD（SQLite）                                   │
│  ├─ 离线渲染队列（内存）                                      │
│  ├─ Clifford CPU 渲染器（Numba / NumPy）                     │
│  └─ 16-bit TIFF 导出（tifffile）                              │
└─────────────────────────────────────────────────────────────┘
```

## 关键设计决策

### 双轨渲染

- **实时预览**：WebGL 片段着色器，每像素迭代 Clifford 方程，即时响应参数变化。
- **离线输出**：Python + NumPy/Numba 累积密度直方图，输出 16-bit TIFF。
- **共享契约**：前后端使用同一个 `modules/clifford/schema.json` 参数定义。

### 参数系统

- JSON Schema 是 canonical 格式。
- 感官滑块是 JSON 参数的映射层，双向可转换。
- 基因编辑器允许直接编辑完整 JSON。

### 模块结构

每个分形家族一个目录：

```
modules/<family>/
├── schema.json      # 参数契约
├── realtime.glsl.ts # WebGL 着色器
└── offline.py       # CPU 渲染器
```

## 已知限制与后续方向

- **Agent**：MVP 未包含 Agent，v1.1 加入最小文本转参数 Agent。
- **多家族**：MVP 仅实现 Clifford 吸引子，后续按同样接口扩展。
- **GPU 加速**：当前离线渲染为 CPU；Numba 在 `[dependency-groups.render]` 中可选安装。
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
cd backend && uv run pytest --cov
cd frontend && pnpm test --run
```
