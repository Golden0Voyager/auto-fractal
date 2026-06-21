# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

本仓库是 `auto_fractal` 项目的前端子仓库（React + TypeScript + Vite + 原生 WebGL2），继承 `/Users/hainingyu/Code/auto_fractal/CLAUDE.md` 与 `/Users/hainingyu/Code/CLAUDE.md` 的全局规范。

## 常用命令

```bash
# 安装依赖
pnpm install

# 开发服务器（Vite，默认 127.0.0.1:5173）
pnpm dev

# 生产构建（先 tsc -b 类型检查，再 vite build）
pnpm build

# 代码检查
pnpm lint

# 运行全部测试（一次性）
pnpm test --run

# 运行单个测试文件
pnpm test --run src/lib/paramBridge.test.ts
pnpm test --run src/components/preview/WebGLCanvas.test.tsx

# 按用例名运行单个测试
pnpm test --run -t "renders project title"

# 交互式测试监视
pnpm test
```

## 架构 overview

### 参数契约与状态

- 唯一的参数类型是 `src/lib/types.ts` 中的 `CliffordParams`；其 canonical schema 位于仓库根同级目录 `modules/clifford/schema.json`。
- `src/lib/paramBridge.ts` 维护 `DEFAULT_PARAMS`、`SENSORY_MAPPINGS` 与 `TRANSFORMS`，把左侧面板的 0–100 感官滑块映射到低层参数（如 `preview.density`、`render.gamma`）。
- `App.tsx` 持有 `params` 状态，通过 `onChange` 下发给三个面板；所有修改都通过 `setParamValue` 生成不可变副本。
- 注意：schema 中渲染偏移使用 `offset_x` / `offset_y`，但前端 TS 类型与运行时目前使用 `offsetX` / `offsetY`。向后端提交参数前如需严格校验，应做字段转换。

### 渲染管线

- `src/components/preview/WebGLCanvas.tsx` 是核心预览器，优先使用 **累积渲染路径**：
  1. `ACCUMULATION_FRAGMENT_SHADER` 每帧把轨道密度写入 `RGBA32F` FBO（`src/lib/webgl/accumulation.ts`）。
  2. `DISPLAY_FRAGMENT_SHADER` 读取 FBO，做 Reinhard 色调映射、调色板映射、混合模式，再合成背景色。
- 若设备不支持浮点 FBO，则自动降级到 `SINGLE_PASS_FRAGMENT_SHADER` 单通道预览。
- 预览分辨率被 `MAX_PREVIEW_PIXELS = 1024` 限制，避免大屏上 fallback 单通道着色器过慢。
- 所有 GLSL 使用 GLSL ES 1.0 语法以兼容 WebGL2；例如不能使用 `max(int, int)`，需用三元表达式。

### 着色器关键参数

- `u_density`：控制最终密度输出，影响画面浓淡。
- `u_chaos`：同时控制轨道扰动幅度与高斯溅射半径，产生“侵蚀/弥散”效果。
- `u_exposure` / `u_gamma`：色调映射 `t = x/(x+1)` 后 `pow(t, gamma)`，分别控制整体亮度与对比度。
- `u_foreground` / `u_background` / `u_blendMode`：粒子色、背景色与图层混合（normal / multiply / screen / lighten / darken / invert）。

### 界面组织

- `LeftPanel`：感官滑块、方程参数（a/b/c/d）+ 随机生成/撤销、视图参数（zoom/offset）、色彩参数（palette/blend/背景色/粒子色）以及基因编辑器。
- `CenterPanel`：实时预览画布。
- `RightPanel`：输出尺寸/迭代次数、导出 TIFF、`useExport` 任务状态、候选方案收藏（存 `localStorage`）。
- `GeneEditor`：直接编辑 JSON，失焦时解析并回写状态。

### 导出流程

- `src/hooks/useExport.ts` 向后端 `POST /api/v1/render` 提交参数，轮询 `GET /api/v1/render/:jobId`，完成后提供下载链接。
- API 基础地址通过 `VITE_API_BASE_URL` 环境变量覆盖，默认 `http://localhost:8000`。

### 测试

- 使用 Vitest + jsdom + `@testing-library/react`；`src/setupTests.ts` 引入 `@testing-library/jest-dom/vitest`。
- 测试重点：组件挂载（标题、滑块、按钮、候选区）、参数桥接的滑块双向转换与随机化。
- 视觉/审美不纳入自动化测试，依赖人工刷新浏览器验证。

## 周边约定

- 未发现 `.cursorrules`、`.cursor/rules/` 或 `.github/copilot-instructions.md`。
- `README.md` 是 Vite 默认模板，无项目特定说明。
