# Tracing / Alienation (《溯源与异化》)

中文 | [English](README.md)

> **《Tracing / Alienation》（溯源与异化）** 是一个探讨数理决定论秩序与数字生命异化特征的跨媒介生成艺术项目。
> 
> 本项目将数学公式的决定论轨迹，转化为具有生命感与感官张力的数字视觉实体。作品以经典 Clifford 吸引子方程为逻辑起点（溯源），在确定性的代码轨道中引入微观混沌微扰与光影的色调映射，诱发绝对的规则向朦胧、多维的有机形态演变（异化）。项目在**“瞬时的数字流动”与“极限的确定性沉淀”**的相互交织中，探讨在算法边界之上，代码如何脱离其最初的逻辑指令，自我分裂并凝聚成超越创作者控制的异化视觉纪念碑。

---

## 核心特性

- **双轨渲染架构**：原生 WebGL 片段着色器提供流畅（60fps）的网页端实时预览交互，配合后台多线程 JIT 编译的 Numba CPU 离线计算，捕获极致高分辨率的分形细节。
- **共享参数契约**：基于各家族目录下的 `modules/<family>/schema.json` 规范契约，支持 Clifford、Peter de Jong 和 Svensson 三大算法家族，统一约束前后端所有的数理表现。
- **直观的技术映射**：交互式滑块直接作用于数学/渲染指标（如粒子密度、混沌微扰、曝光度及伽马值），无需复杂的底层计算推演即可调谐艺术视觉。
- **双向同步预设**：后台 SQLite 数据库持久化存储与前端本地“候选方案”建立双向同步，保护创作灵感。

## 快速开始

```bash
# 1. 安装后端与核心依赖
uv sync

# 2. 启动 FastAPI 后端服务 (端口 8000)
cd backend && uv run uvicorn main:app --reload --port 8000

# 3. 安装前端依赖
cd ../frontend && pnpm install

# 4. 启动前端 Vite 开发服务器
pnpm dev
```

## 运行测试

```bash
# 运行后端单元测试与覆盖率统计
cd backend && uv run pytest --cov

# 运行前端 Vitest 单元测试
cd frontend && pnpm test --run
```

## 项目目录结构

- `frontend/` — React + TS + Vite + 原生 WebGL 渐进累加与单通道画布。
- `backend/` — FastAPI + SQLite 预设管理与离线渲染后台。
- `modules/` — 分形数学家族模块，解耦了参数契约（JSON Schema）与 CPU 渲染核。
- `tests/` — 跨端像素级确定性回归测试，确保同参数及随机种子下的图像二进制一致性。
