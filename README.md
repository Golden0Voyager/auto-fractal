# auto_fractal

《溯源与异化》（Tracing & Alienation）跨媒介分形生成艺术项目。

## 简介

将严谨的数学决定论（分形算法）转化为有温度、有机的数字视觉生命。项目探讨在代码生成的绝对秩序中，如何通过参数的非线性映射、AI 智能体的语义介入以及物理空间的声场反馈，催生出具有“异化”特征的当代视觉美学。

## MVP 目标

验证端到端创作闭环：在浏览器中实时调整参数，导出符合画廊印刷标准的 8K TIFF 分形作品。

## 快速开始

```bash
# 安装后端依赖
uv sync

# 启动后端服务
cd backend && uv run uvicorn main:app --reload --port 8000

# 安装前端依赖
cd frontend && pnpm install

# 启动前端开发服务器
pnpm dev
```

## 测试

```bash
# 后端测试 + 覆盖率
cd backend && uv run pytest --cov

# 前端测试
cd frontend && pnpm test --run
```

## 项目结构

- `frontend/` — React + TypeScript + Vite + 原生 WebGL 实时预览
- `backend/` — FastAPI + Python/Numba 离线渲染服务
- `modules/` — 分形家族模块（schema + 着色器 + 离线渲染器）
- `outputs/` — 导出的 TIFF/PNG 作品（gitignored）
- `tests/` — 跨端确定性回归测试
- `docs/` — 设计文档

## 许可证

开放核心 + 闭源增值。详见 `CLAUDE.md`。
