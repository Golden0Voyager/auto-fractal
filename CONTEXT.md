# Context: auto_fractal

## Ubiquitous Language

### Render

最终离线渲染输出，面向印刷级数字版画（如 8K TIFF）。由后端 Python + Numba CPU 渲染器执行，追求最高质量，不考虑实时性。

### View

浏览器端预览与最终离线渲染共同使用的视图/观察参数，控制用户如何观察分形，不影响生成算法本身。`View` 是 observation 参数的 canonical 名称；旧版 `render` 键已被 `view` 取代。

相关参数：

- `view.zoom`：缩放
- `view.offsetX` / `view.offsetY`：偏移
- `view.gamma`：伽马值
- `view.exposure`：曝光度
- `view.splatMode`：分布模式

### Preview

浏览器端实时 WebGL 预览，用于参数探索与感官调校。必须在性能和视觉保真之间取得平衡，不要求与最终输出像素级一致，但必须足够快地反映参数变化。

相关参数：

- `preview.density`：感官滑块，控制预览密度。
- `preview.chaos`：感官滑块，控制预览扰动/弥散程度。
- `preview.quality`：预览质量档位，取值为 `draft` / `balanced` / `refined`。每个家族渲染器根据当前性能预算将其翻译成合适的内部采样策略。

### Output Recipe

负责最终印刷输出的技术配置，与生成效果解耦。包含输出尺寸、DPI、色彩空间、迭代次数、文件格式等。一个 Snapshot 可以引用一个 Output Recipe，但 Output Recipe 本身不决定画面长什么样。

相关参数：

- `outputRecipe.iterations`：最终输出迭代次数
- `outputRecipe.width` / `outputRecipe.height`：输出尺寸
- `outputRecipe.dpi`：打印 DPI
- `outputRecipe.format`：输出格式
- `outputRecipe.colorSpace`：色彩空间

### Family

算法家族，指一组共享相同参数契约与渲染管线的分形类型。当前包括 Clifford、Peter de Jong、Svensson、Gumowski-Mira、Hopalong、Ikeda、IFS、L-System。

### Params

分形参数的 canonical JSON 表示，以 JSON Schema 为唯一真相源。前端感官滑块和后端渲染器都是其映射层。

### Visual Anchor

算法家族下的内置参数模板，聚焦生成效果（如某个家族的 a/b/c/d 组合）。用户加载后可以继续微调，作为创作起点。Visual Anchor 是只读或可复制的模板，不保存用户修改。

### Creation Snapshot

用户在某一刻保存的创作检查点，包含当前生成参数、预览画面（缩略图）以及可选的输出配方引用。Snapshot 支持回滚、对比和版本管理。

## Decisions

- Preview 与 Render 是独立的领域概念，不共享迭代次数参数。
- Preview quality 采用统一的三档枚举 `draft` / `balanced` / `refined`，所有家族一致。
- 交互自适应：拖动参数时用 `draft`，静止后自动升档。
- 设备自适应：性能不足时整体降低采样预算。
- Preset 拆分为三个独立概念：Visual Anchor、Creation Snapshot、Output Recipe。
- 参数结构分层：`CliffordParams` 只包含生成参数，`Snapshot` 是更高层对象，引用 `params` 和 `OutputRecipe`。
- `view` 对象承载所有视图/观察参数；旧 `render` 键不再使用，运行时通过迁移策略兼容老数据。
- `OutputRecipe` 承载最终输出技术参数（含 `iterations`），与 `View` 职责分离。

详见 [ADR-0001: Preview Quality 与 Render Iterations 分离](./docs/adr/0001-preview-quality-separate-from-render-iterations.md)。
