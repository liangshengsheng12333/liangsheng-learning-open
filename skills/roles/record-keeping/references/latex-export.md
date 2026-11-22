# 讲义排版与导图导出规范

本规范定义「离线阅读、试卷留白打印 PDF 与每日复盘 SVG 导图」的主流程与可选归档方式；不再依赖 Python 渲染脚本，也不再强制本机预装 XeLaTeX / LuaLaTeX。

## 主路径：离线 HTML 试卷留白打印（无需 TeX 环境）

1. **同源写入 Markdown**：课程正文、分步例题、练习与错题档案分别维护在 `<subject_path>/lessons/<NNNN>-<node_id>.md`、`<subject_path>/lessons/<NNNN>-<node_id>.quiz.json` 与 `<subject_path>/reference/`（`KNOWLEDGE_LIST.md`、`PLAN.md`、`错题本.md`）。
2. **一键离线导出**：运行本地 CLI（全局 `studymate export` 或 `node "<ENGINE_ROOT>/bin/studymate.mjs" export`），产物输出至 `<LEARN_WORKSPACE>/export/index.html`。
3. **双态阅读与留白打印**：
   - **紧凑交互态（默认）**：适合屏幕阅读、公式展示（离线 KaTeX）、题目锚点跳转与随堂自测。
   - **📄 试卷留白模式**：点击顶栏「📄 试卷留白模式」后，自动隐藏选项判分颜色、`why` 解析、主观题参考答案 `.smb-ref` 与 `.smb-review` 批改区，保留唯一手写思考/作答留白区，并在文末收整统一「参考答案与解析」核对区；随后按 `Ctrl+P` /「打印」或「另存为 PDF」即可获得 A4 纸质练习卷。
4. **参考资料直接预览与打印**：`reference/` 中的 `KNOWLEDGE_LIST.md`、`PLAN.md`、`错题本.md` 与 `.svg` 导图均在阅读端「参考资料」内直接解析排版与内联显示，可直接随页面打印或另存为 PDF。

## 每日复盘思维导图导出（SVG）

- 结构需符合 `<root>/schemas/summary-map.schema.json`（支持 1～6 个分支、`center_title` / `core` 别名及 `error_count` 校验）。
- 运行零 Python 依赖的本地 CLI 生成 2048×1180 矢量 `.svg` 至 `<subject_path>/reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg`（向下兼容根目录历史旧导图）：

```text
studymate summary-map "<输入.json>" "<subject_path>/reference/复盘导图/每日复盘导图-YYYY-MM-DD.svg"
```

## 错题本打印与复盘勾选约定

- `<subject_path>/reference/错题本.md` 按 `<root>/templates/reference/ERROR_BOOK.md` 维护（必须包含六要素、改条件变式重测题与五轮间隔复盘勾选框 `$\square$`）。
- 仅演示生成的记录必须显式标注 `[模拟]`，禁止混入 `progress.yaml`、`misconceptions.yaml` 或预勾选复盘框。

## 可选手动 LaTeX 归档（非必需）

仅当学习者主动要求可编译的 `.tex` 归档源码且本机自备 TeX 发行版时，可另行手动编写自包含 LaTeX 文档归档至 `reference/`，但**严禁以“缺少 XeLaTeX”为由阻塞课程交付或网页打印导出**。
