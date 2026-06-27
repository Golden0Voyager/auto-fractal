# CLAUDE.md - auto_fractal 项目级规范

本文件为 Claude Code 在 `auto_fractal` 项目操作的最高规范，继承并细化 `/Users/hainingyu/Code/CLAUDE.md` 的核心准则。

## 项目概述

《溯源与异化》（Tracing / Alienation）是一个跨媒介分形生成艺术项目。MVP 阶段聚焦 Clifford 吸引子的端到端创作闭环：浏览器实时预览参数 → 导出 8K TIFF 画廊级数字版画。

## 核心约束

1. **双轨渲染**：浏览器端原生 WebGL 实时预览，后端 Python + Numba CPU 离线渲染。两者根据当前算法家族分别消费对应的 `modules/<family>/schema.json` 参数契约，支持 Clifford、Peter de Jong 及 Svensson 吸引子家族。
2. **参数即真相源**：所有分形参数以 JSON Schema 为 canonical 格式，感官滑块只是其映射层。
3. **原生 WebGL**：前端不使用 Three.js 等重型 3D 框架，保持 bundle 精简和渲染管线完全可控。
4. **本地优先**：MVP 纯本地运行，数据存在 SQLite 与文件系统；云端渲染（Colab / 服务器）仅作弹性 fallback。
5. **MVP 无 Agent**：v1.1 再加入最小文本转参数 Agent；MVP 优先验证视觉输出与印刷闭环。

## 目录结构

```
auto_fractal/
├── frontend/           # React + TypeScript + Vite + 原生 WebGL
├── backend/            # FastAPI + 离线渲染服务
├── modules/            # 分形家族模块（schema + 着色器 + 离线渲染器）
├── tests/              # 跨端确定性回归测试
├── outputs/            # gitignored：导出的 TIFF/PNG
└── docs/               # 设计文档
```

## 常用命令

```bash
# 后端
uv sync
cd backend && uv run uvicorn main:app --reload --port 8000

# 后端测试
cd backend && uv run pytest --cov

# 前端
cd frontend && pnpm install
pnpm dev
pnpm test --run
pnpm build
```

## 命名规范

- Python：PEP 8，模块名小写，类名 PascalCase，函数/变量 snake_case，强制 Type Hints。
- TypeScript：PascalCase 组件，camelCase 函数/变量，类型名以 `Type` 或接口名区分。
- 文件：React 组件用 PascalCase，其他用 camelCase 或 snake_case 保持一致。

## 测试要求

- 后端逻辑覆盖率不低于 85%（`pyproject.toml` 已配置）。
- 渲染器必须通过确定性回归测试：相同参数产生相同像素输出。
- 前端审美/视觉不做自动化测试，但参数桥接、组件挂载、API 调用需覆盖。

## Git 提交

- 一文件一 commit，中英双语（英文在前，中文在后）。
- 使用 conventional commits：`feat:`, `fix:`, `docs:`, `refactor:`, `test:`。
- 不主动提交，等待用户指令。

## RTK 指令

```bash
rtk uv sync
rtk uv run pytest --cov
rtk pnpm install
rtk pnpm dev
```

## Agent skills

### Issue tracker

Issues are tracked as GitHub issues with local scratch notes under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage labels use their default names. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context — one `CONTEXT.md` at the repo root with `docs/adr/` for architecture decisions. See `docs/agents/domain.md`.
