# ADR-0003: Preset 拆分为 VisualAnchor 与 CreationSnapshot

## 状态

Accepted

## 背景

auto_fractal 中长期混用 `Preset` 一词描述两类截然不同的东西：

1. **系统内置视觉模板**：`backend/models/presets.py` 中的 `DEFAULT_PRESETS`，是一组只读的分形参数起点，用于快速生成某种经典效果（如 Clifford 经典、Barnsley 蕨叶等）。
2. **用户保存的创作检查点**：数据库 `presets` 表与前端"保存为预设"功能，记录的是用户在某个时刻的全部创作状态，包括参数、动画时间线等。

此外，前端 IFS / L-System 编辑器内部还有一类局部形状模板，也被命名为 `IFSPreset` / `LSystemPreset`，进一步加剧了概念混淆。

这种混用导致：

- 领域语言与代码实现不一致，`Preset` 既指"系统模板"又指"用户数据"。
- 数据库表、API 路径、前端类型难以表达真实语义。
- 动画检查点与静态检查点需要区分 `is_animation` 字段，而时间线本身已能自然表达动画属性。

根据 `CONTEXT.md` 的领域模型，应将 `Preset` 拆分为三个独立概念：`VisualAnchor`（视觉锚点）、`CreationSnapshot`（创作快照）和已独立实现的 `OutputRecipe`（输出配方）。

## 决策

彻底弃用 `Preset` 概念，按以下方式重新建模：

### VisualAnchor（视觉锚点）

- **定义**：系统内置、只读的参数模板，聚焦生成效果，作为创作起点。
- **结构**：
  ```ts
  interface VisualAnchor {
    id: string;            // 如 "clifford_classic"
    family: FractalFamily;
    name: string;          // 显示名称
    params: FractalParams; // 完整生成 + 视图 + OutputRecipe 参数
  }
  ```
- **持久化**：纯代码/JSON 配置，不进入数据库；后端启动时直接加载到内存。
- **行为**：前端可浏览、搜索、加载为当前创作；加载后生成可编辑的 `FractalParams`，不会反向修改 Anchor。

### CreationSnapshot（创作快照）

- **定义**：用户主动保存的创作检查点，可包含动画时间线。
- **结构**：
  ```ts
  interface CreationSnapshot {
    id: string;
    name: string;
    family: FractalFamily;
    params: FractalParams;
    timeline: Timeline | null; // null 表示静态快照
    createdAt: string;
  }
  ```
- **持久化**：数据库表 `creation_snapshots`。
- **行为**：支持创建、列表、按 ID 读取、删除、回滚（加载为当前创作）。

### 局部形状模板

IFS / L-System 编辑器中的 `IFSPreset` / `LSystemPreset` 仅包含该家族内部的局部形状参数，不属于跨家族 `Preset` 体系。本期将其重命名为 `IFSShapeTemplate` / `LSystemShapeTemplate`，避免与旧概念混淆。

### 与旧概念的映射

| 旧概念 | 新概念 |
|---|---|
| `Preset`（用户保存） | `CreationSnapshot` |
| `AnimationPreset` | `CreationSnapshot` with `timeline !== null` |
| `DEFAULT_PRESETS` / 内置 preset | `VisualAnchor` |
| `IFSPreset` / `LSystemPreset` | `IFSShapeTemplate` / `LSystemShapeTemplate` |

## 后端变更

- **模型模块重命名**：`backend/models/presets.py` → `backend/models/visual_anchors.py`。
  - `DEFAULT_PRESETS` → `VISUAL_ANCHORS`。
  - `get_preset(name)` → `get_visual_anchor(id)`。
  - `list_presets()` → `list_visual_anchors()`。
- **数据库表替换**：`presets` 表 → `creation_snapshots` 表。
  - 新增字段 `timeline: JSON | null`，移除 `is_animation` 字段。
  - DAO 函数：`create_snapshot` / `get_snapshot_by_id` / `list_snapshots` / `delete_snapshot`。
- **API 路由调整**：
  - 删除 `/api/v1/params/presets` 旧端点。
  - 新增 `GET /api/v1/visual-anchors`、`GET /api/v1/visual-anchors/{id}`。
  - 新增 `GET /api/v1/snapshots`、`POST /api/v1/snapshots`、`GET /api/v1/snapshots/{id}`、`DELETE /api/v1/snapshots/{id}`。
- **启动迁移**：`init_database()` 中调用 `_migrate_presets_to_snapshots(session)`，将旧 `presets` 表数据读入 `creation_snapshots` 后删除旧表，迁移幂等。

## 前端变更

- **类型更新**：`frontend/src/lib/types.ts` 删除 `Preset` / `AnimationPreset` / `AnyPreset`，新增 `VisualAnchor` 与 `CreationSnapshot`。
- **API 模块更新**：`frontend/src/lib/api.ts` 删除旧 preset API，新增 `listVisualAnchors` / `getVisualAnchor` / `listSnapshots` / `createSnapshot` / `deleteSnapshot`。
- **Hooks 拆分**：`usePresets.ts` 拆分为 `useVisualAnchors.ts` 与 `useCreationSnapshots.ts`。
- **UI 调整**：
  - 左侧面板新增 VisualAnchor 选择入口。
  - 右侧面板"保存为预设"改为"保存快照"，"服务端预设"改为"我的快照"。
- **局部模板重命名**：`familyPresets.ts` → `familyShapeTemplates.ts`，`IFSPresetBar` / `LSystemPresetBar` → `IFSShapeTemplateBar` / `LSystemShapeTemplateBar`。

## 老数据迁移策略

项目目前没有 Alembic，迁移放在后端启动流程中：

1. 如果存在旧表 `presets` 且有数据：
   - 反射读取旧表记录；
   - 将每条记录写入 `creation_snapshots`，`timeline` 非空即视为动画快照；
   - 迁移完成后删除旧表 `presets`。
2. 如果不存在旧表，按新 schema 创建 `creation_snapshots`。

迁移是幂等的：若 `creation_snapshots` 已有数据且 `presets` 仍存在，直接删除旧表，避免重复迁移。

## 后果

### 正面

- 领域语言与代码实现一致，`VisualAnchor`、`CreationSnapshot`、`OutputRecipe` 三个概念职责清晰。
- 用户创作检查点与系统内置模板分离，避免误操作修改系统模板。
- 动画与静态快照统一由 `timeline` 是否存在表达，无需额外的 `is_animation` 字段。
- 一次性彻底替换旧 `Preset`，后续无需再维护两套概念。

### 负面

- 是一次性破坏性变更，旧 `/api/v1/params/presets` 端点直接 404，外部调用方需要迁移。
- 改动面覆盖后端模型、数据库、API、前端类型、API 层、Hooks、组件和测试，集成成本较高。

### 风险与缓解

- **风险**：迁移脚本误删旧表导致数据丢失。
  **缓解**：迁移前自动备份原 SQLite 文件；单测覆盖空表、有数据表、重复运行三种场景。
- **风险**：前端残留 `Preset` 引用导致编译或运行错误。
  **缓解**：全局搜索 `Preset`、`AnimationPreset`、`AnyPreset`、`savePreset`、`serverPresets`、`usePresets` 等关键词，确保全部替换或确认为合法遗留迁移代码。
