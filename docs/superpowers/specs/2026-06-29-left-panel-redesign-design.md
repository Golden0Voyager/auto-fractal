# 左侧面板 UI 简化设计 — 稳定面板骨架 + 可折叠高级属性

<!--
Historical note: This document predates the render → view rename (ADR-0004).
References to `render`/`RenderSettings` as a canonical field or model name
should be read as `view`/`View`. Legacy payloads are still migrated at runtime.
-->


**日期**：2026-06-29  
**范围**：`frontend/src/components/panels/LeftPanel.tsx` 及其子组件  
**目标**：解决算法家族切换后界面结构剧变带来的学习和操作成本，同时保留用户对高级参数的自由折叠/展开控制权。

---

## 1. 现状问题

当前 `LeftPanel.tsx` 接近 500 行，集中承载以下内容：

- 算法家族选择器
- 技术参数（密度、混沌、伽马、曝光、缩放）感官滑块
- 方程参数 / IFS 仿射变换 / L-System 规则编辑器
- 视图参数
- 色彩参数
- 基因编辑器

主要问题：

1. **结构不稳定**：切换家族时，部分区块出现或消失。例如 L-System 完全隐藏“技术参数”区，IFS 则把“方程参数”替换为变换卡片。
2. **操作按钮分散**：撤销 / 重做 / 随机生成按钮挂在“方程参数”标题旁，与具体家族编辑器强耦合。
3. **信息密度不均**：IFS 多个变换卡片默认全部展开，L-System 规则表常驻，导致左侧面板过长。
4. **组件职责过重**：所有家族逻辑挤在单一文件，难以单独测试和维护。

---

## 2. 设计目标

1. **结构稳定**：无论切换到哪个家族，左侧面板的区块顺序和标题保持一致。
2. **渐进展开**：复杂编辑器默认折叠，用户可自由展开；简单参数始终可见。
3. **语义分组**：形态、视图、色彩、高级四层分离，不再混合。
4. **组件解耦**：每个区块拆分为独立组件，便于测试和后续扩展。
5. **切换平滑**：切换家族时保留通用参数（视图、色彩），仅重置家族专属形态参数。

---

## 3. 总体结构

左侧面板固定为 5 个区块，顺序不变：

```
┌─────────────────────────┐
│ 算法家族与快捷操作        │
│ [家族选择] [撤] [重] [随] │
├─────────────────────────┤
│ 形态参数（家族专属）      │
├─────────────────────────┤
│ 视图参数                 │
├─────────────────────────┤
│ 色彩参数                 │
├─────────────────────────┤
│ 基因编辑器               │
└─────────────────────────┘
```

### 3.1 算法家族与快捷操作

- 使用网格/下拉选择器展示 8 个家族：Clifford、de Jong、Svensson、Gumowski-Mira、Hopalong、Ikeda、IFS、L-System。
- 在该区块标题旁放置常驻快捷操作按钮：**撤销**、**重做**、**随机生成**。这些操作与当前参数状态绑定，且在所有家族下都可用。
- 切换时调用 `getDefaultParams(newFamily)`，但保留 `render` 和 `color` 中的通用字段。

### 3.2 形态参数（Shape Params）

唯一会根据家族切换内容的区块。每个家族拥有自己的子编辑器：

#### 吸引子家族

顶部显示该家族的预览控制（密度、混沌），下方显示 a/b/c/d 方程滑块：

```
形态参数
├── 密度 [────────●────]
├── 混沌 [──────●──────]
├── a    [────●────────]
├── b    [──────────●──]
├── c    [──────●──────]
└── d    [────────●────]
```

#### IFS 家族

顶部显示该家族的预览控制（密度、混沌），下方是每个变换的可折叠卡片：

```
形态参数
├── 密度 [────────●────]
├── 混沌 [──────●──────]
├── 摘要：3 个变换，权重和 1.00
├── ▼ 变换 1 (34%)  ← 默认展开第一个
├── ▶ 变换 2 (33%)
├── ▶ 变换 3 (33%)
└── [+ 添加变换]
```

- 默认只展开第一个变换卡片，其余折叠。
- 每个卡片内包含 a/b/c/d/e/f/prob 七个滑块。
- 权重偏离 1.0 时显示提示。

#### L-System 家族

顶部显示最常用几何参数，中间是预览设置，底部是规则抽屉：

```
形态参数
├── 代数      [────●──────]
├── 转角      [──────●────]
├── 步长      [────●──────]
├── 初始角    [────────●──]
├── 重算时机  [松手时 ▼]
├── 预览精度  [中 ▼]
└── ▶ 展开公理与重写规则
```

- 规则表默认折叠，减少初次视觉冲击。
- 预览设置（triggerMode / quality）不再作为独立区块，而是嵌入形态参数区，保持结构一致。

### 3.3 视图参数

固定包含：

- 缩放
- 水平偏移
- 垂直偏移
- 伽马值
- 曝光度
- 分布模式（仅非 L-System 时显示）

> 说明：原“技术参数”区块被取消，其中的 `density`/`chaos` 并入形态参数区，`gamma`/`exposure` 归入视图参数区，重复的感官 `zoom` 滑块移除，仅保留视图参数中的原始缩放。

### 3.4 色彩参数

固定包含：

- 调色板
- 混合模式
- 背景色
- 粒子色

### 3.5 基因编辑器

承载：

- JSON 直接编辑

该区块为高级功能，默认折叠。撤销 / 重做 / 随机生成按钮已迁移到“算法家族与快捷操作”区块，确保始终可访问。

---

## 4. 可折叠区块设计

用户应能自由折叠/展开任意区块。实现方式：

- 每个 `*Panel` 区块组件支持 `defaultExpanded?: boolean` 和受控 `expanded?: boolean`。
- 使用 `<details>` / `<summary>` 或自定义折叠头实现，保持无 JS 依赖的降级能力。
- 折叠状态持久化到 `localStorage`，key：`auto_fractal:left_panel_sections`，结构：

```ts
{
  family: true,
  shape: true,
  view: true,
  color: true,
  gene: false, // 基因编辑器默认折叠
}
```

- 持久化按家族维度可选：未来可考虑为不同家族记忆形态参数区的展开状态，但 MVP 阶段先使用全局折叠状态。

---

## 5. 组件拆分

将 `LeftPanel.tsx` 拆分为以下组件：

| 组件 | 路径 | 职责 |
|------|------|------|
| `FamilySelector` | `components/panels/FamilySelector.tsx` | 家族选择 + 撤销/重做/随机生成工具栏 |
| `ShapeParamsPanel` | `components/panels/ShapeParamsPanel.tsx` | 形态参数容器，按家族分发 |
| `AttractorShapeEditor` | `components/panels/AttractorShapeEditor.tsx` | 吸引子方程滑块 + 感官滑块 |
| `IFSShapeEditor` | `components/panels/IFSShapeEditor.tsx` | IFS 变换列表 |
| `LSystemShapeEditor` | `components/panels/LSystemShapeEditor.tsx` | L-System 规则与几何参数 |
| `ViewParamsPanel` | `components/panels/ViewParamsPanel.tsx` | 缩放/偏移/分布模式 |
| `ColorParamsPanel` | `components/panels/ColorParamsPanel.tsx` | 调色板/混合/颜色 |
| `GeneEditor` | `components/ui/GeneEditor.tsx` | JSON 直接编辑 |

`LeftPanel.tsx` 变为组合层，只负责：

1. 接收 `params` 和 `onChange`
2. 管理折叠状态（或委托给各区块）
3. 按顺序渲染 5 个区块组件

---

## 6. 数据流与状态管理

### 6.1 参数更新

保持现有 `App.tsx` 的 `useState` + `onChange` 模式。各子组件通过 `setParamValue` 或自定义 updater 生成新 `params`。

### 6.2 家族切换

切换家族时：

```ts
function switchFamily(prev: CliffordParams, family: CliffordParams['family']): CliffordParams {
  const defaults = getDefaultParams(family);
  return {
    ...defaults,
    render: {
      ...defaults.render,
      zoom: prev.render.zoom,
      offsetX: prev.render.offsetX,
      offsetY: prev.render.offsetY,
      gamma: prev.render.gamma,
      exposure: prev.render.exposure,
    },
    color: prev.color,
  };
}
```

保留字段：zoom、offsetX、offsetY、gamma、exposure、palette、background、foreground、blendMode。  
重置字段：equations、transforms、axiom、rules、iterations、angle、stepLength、startingAngle 等家族专属字段。

### 6.3 折叠状态

建议由 `LeftPanel` 统一管理，通过 props 下发给各区块：

```ts
const [sections, setSections] = useState<SectionState>(() => loadSectionState());
```

每个区块组件接收 `expanded: boolean` 和 `onToggle: () => void`。

---

## 7. 交互细节

1. **默认折叠策略**
   - 算法家族：展开
   - 形态参数：展开
   - 视图参数：展开
   - 色彩参数：展开
   - 基因编辑器：折叠（高级功能）
   - IFS 变换卡片：只展开第一个
   - L-System 规则表：折叠

2. **撤销/重做/随机生成**
   - 迁移到“算法家族与快捷操作”区块，始终可见。
   - 键盘快捷键（Ctrl/Cmd + Z/Y）保留，由 `LeftPanel` 监听并分发。

3. **提示信息**
   - 方程滑块保留 `PARAM_HINTS` tooltip/hint。
   - IFS 权重偏离提示保留在变换列表顶部。

---

## 8. 样式与主题

- 继续使用现有 CSS 变量和主题系统。
- 折叠头使用与 section header 一致的样式，增加 chevron 图标指示展开状态。
- 折叠内容使用细微的缩进或背景色区分层级。

---

## 9. 测试策略

1. **组件挂载测试**
   - 每个区块组件独立渲染，不依赖完整 `LeftPanel`。
   - 验证切换家族后各区块标题存在。

2. **折叠交互测试**
   - 点击折叠头切换内容可见性。
   - 验证 `localStorage` 持久化。

3. **家族切换测试**
   - 验证通用参数保留。
   - 验证家族专属参数重置。

4. **数据流测试**
   - 各编辑器调用 `onChange` 生成正确的新 `params`。

---

## 10. 迁移计划

1. 创建新组件文件，复制现有逻辑。
2. 逐步替换 `LeftPanel.tsx` 中的内联 JSX。
3. 调整 `SENSORY_MAPPINGS`：移除重复的 `zoom`，保留 `density`/`chaos` 供形态参数区使用。
4. 添加折叠状态管理和持久化。
5. 调整家族切换逻辑，保留通用参数。
6. 更新测试文件，从测试 `LeftPanel` 转向测试各子组件。
7. 删除旧的 `IFSEditor.tsx`、`LSystemEditor.tsx`、`LSysPreviewSettings.tsx`（或合并进新组件）。

---

## 11. 风险与回退

| 风险 | 缓解 |
|------|------|
| 折叠状态持久化与旧版本不兼容 | 使用新的 localStorage key，读取失败时回退到默认展开 |
| 用户习惯现有布局 | 默认全部展开，用户自行折叠；基因编辑器默认折叠减少冲击 |
| 组件拆分导致 props drilling | 使用 context 或保持 `params`/`onChange` 透传，必要时引入小范围 context |

---

## 12. 后续可扩展

- 为不同家族记忆形态参数区的展开状态。
- 添加“工作区布局预设”（探索布局 / 动画布局 / 极简布局）。
- 将折叠状态同步到用户账户（后端）。
