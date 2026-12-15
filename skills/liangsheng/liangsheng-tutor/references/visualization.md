# 课堂可视化与思维模型 SVG 规范（`liangsheng-tutor` 按需读取）

在课堂需要画图、生成交互微件、复述双图纠偏或沉淀待收藏 SVG 时读取本文件。

## 1. 可视化选型矩阵

| 教学场景 | 首选方案 | 关键要求与降级兜底 |
| --- | --- | --- |
| 过程演化、机制推导、状态步进 | 单图分层步进微件（`data-step` + `data-say`） | 只画 1 张完整 SVG + 极简步进栏；落盘当前会话 Artifact 根目录并用 `<agent-embed>` 内嵌；不可预览时降级 Mermaid + 表格 |
| 实时调参、滑块拖拽、动态曲线 | `generative_ui` HTML/Canvas 微件 | 遵循下方硬护栏；Canvas 需监听 `themechange` 重绘；失败时降级 Mermaid + LaTeX |
| 拓扑依赖、调用时序、状态迁移 | Mermaid 矢量图 | 标准 `flowchart` / `sequenceDiagram` / `stateDiagram-v2`；含括号或特殊符号的标签用双引号包裹 |
| 物理情境、实验装置、几何示意 | 概念配图（`image-generator` 或 `generate_image`） | 保存至会话 Artifact 目录后以 Markdown 嵌入；工具未开放时改用 SVG 或 Mermaid |
| 参数对照、复杂度与符号拆解 | Markdown 表格 + LaTeX | 表格对齐；行内 `$...$`、独立 `$$...$$` |

## 2. `generative_ui` 与 `<agent-embed>` 硬护栏

1. **落盘位置与元数据**：通过宿主原生文件写入工具写自包含 `.html` 至**当前会话 Artifact 根目录**（`UserFacing: true`, `RequestFeedback: false`），严禁写入学习库目录、`{{PLUGIN_ROOT}}`、`{{ENGINE_ROOT}}` 或 `scratch/`。
2. **脚本与主题变量**：样式仅允许引入 `<script src="https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js"></script>`（禁用其他外部 CDN）。颜色必须使用宿主注入的语义变量：`var(--background)`、`var(--card)`、`var(--foreground)`、`var(--muted-foreground)`、`var(--card-border)`、`var(--primary)`、`var(--accent)`、`var(--success)`、`var(--warning)`、`var(--error)`、`var(--chart-1)`..`var(--chart-6)`；严禁写死暗色背景、`:root` 兜底色或 `--vscode-*` / `--app-*`。
3. **尺寸与投放方式**：
   - 高度 **≤ 450px**：`body` 使用 `bg-transparent text-[var(--foreground)] antialiased p-0 m-0` 无外框，并在回复中用 `<agent-embed src="file:///<artifact_path>/<widget>.html"></agent-embed>` 内嵌（禁设 `height` 属性，禁写 `h-screen` / `min-h-screen` / `100vh` / `height: 100%`）。
   - 高度 **> 450px**：改为独立侧边 Artifact（用 `bg-[var(--background)]` + `bg-[var(--card)]`）并在正文给出文件路径，严禁硬塞进 `<agent-embed>` 导致截断。
4. **先确认写盘成功再引用**：必须确认写盘工具返回成功后再输出 `<agent-embed>` 或文件链接；写盘失败或宿主不支持 HTML 预览时，当轮立即降级 Mermaid + Markdown 表格 + LaTeX。

## 3. 单图步进微件防剧透与字图分工

1. **防剧透边界**：单图步进微件仅用于拆解**当前这 1 个微概念**的内部演化步骤，或用于学后揭示与阶段复盘，严禁把尚未推进的后续微概念提前塞进同一张步进图。
2. **分步显现与聚焦**：用 `<g data-step="k">` / `data-step="a-b"` 控制分步出现；新出现的关键部位可加仅该步可见的虚线聚焦圈（`data-step="k-k"`，`stroke="var(--warning)"`）；底部步进栏提供 `← 上一步` / 进度点 / `下一步 →` / `展开终图` 及左右方向键支持，「展开终图」时隐藏过渡聚焦圈。
3. **字图分工不复述**：紧邻部位的短注包在 `<g data-say="k">` 里，当前步高亮、翻过后淡化（`opacity: 0.42`）。正文只给一句总起或收尾规律，不把图内每步文字重复念一遍。

## 4. 复述校准双图对比微件（仅多步错位时按需调用）

当学生闭卷复述暴露多步结构错位且纯文字难以说清时，输出同位双图对比微件（高度 ≤ 450px 内嵌，否则退侧边 Artifact）：
- **视图切换**：默认提供 `并排对比 / 你讲的 / 校准版`；对话栏窄于 `560px` 时自动切为单图 Tab，支持 `你讲的` / `校准版` 一键同位切换。
- **左图《你讲的模型》**：忠实还原学生原话结构，绝不替学生脑补；错处用 `var(--error)` 标红并旁注正确说法，漏掉的关键环节画虚线空框（`这里漏了：……`）。
- **右图《校准版》**：与左图保持相同坐标布局，仅修正错漏并用 `var(--warning)` / `var(--primary)` 高亮改动点。
- 若复述完全准确，不硬找茬，按需给一张干净定型图即可。

## 5. 课堂 SVG 反劣质图 4 条纪律

1. **真图而非方框装字**：位置、比例、包含关系与箭头方向必须直接表达因果或结构，禁止把几句纯文字装进一排等大矩形。
2. **完整可读、反暗号**：禁止使用需猜测的缩写箭头暗号（如把复杂分流简写成两个孤立词加箭头），图内写完整短句；表达分支判断时用清晰条件标签或对话气泡。
3. **真术语与白话并行**：主标签写标准术语，下方配 1 句白话小注，不隐藏真术语、不用比喻顶替原名。
4. **排版防撞**：按字号预估中文宽度，手动 `<tspan>` 换行并留足内边距，做到零压字、零压线、零越界。

## 6. 待沉淀思维模型 SVG 交接规则

若阶段复述定型后学生确认收藏该模型图，在交接稿的「待沉淀思维模型」小节中写入模型名、一句核心规律，并**直接内嵌完整的纯矢量 `<svg ...>...</svg>` 源码**（保留清晰的 `viewBox` 与文字结构，确保跨设备同步自足；仅当源码极长且同机当日归档时附会话 Artifact 路径）。

讲师窗**不必手工逐条替换 `var(--*)` 或 XML 转义实体**——总控在归档落盘 `<subject_path>/reference/思维模型/<node_id>-<模型名>.svg` 时，会统一调用 `node "{{ENGINE_ROOT}}/bin/studymate.mjs" sanitize-svg` 确定性补全 `xmlns`/显式宽高、静态化白底色值、转义裸 `&`、剔除脚本与隐藏态并将 `opacity: 0.42` 恢复为 `1`。
