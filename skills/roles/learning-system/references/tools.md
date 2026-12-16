# Google Antigravity 本地操作手册

`<root>` 是只读插件目录，`<ENGINE_ROOT>` 是本机引擎源码目录。先按宿主约定确定 `<LEARN_WORKSPACE>`，从 `.learning/MEMORY.yaml`、科目进度与最近记录恢复上下文。命令中的路径均替换为本机实际路径。优先使用 `.learning/local-env.yaml` 配置的 CLI，其次使用下列本地入口，最后才用已链接的 `studymate`。

## 工作区命令

始终显式传 `--workspace`。交接文件位于目标科目的 `handoffs/` 根目录。只检查时只运行第一条，报告结果即停，不改动账本。以下命令按需单独运行。

```powershell
node "<ENGINE_ROOT>/bin/studymate.mjs" handoff-check --workspace "<LEARN_WORKSPACE>" --file "<末片或full交接稿.md>" --json
node "<ENGINE_ROOT>/bin/studymate.mjs" export --workspace "<LEARN_WORKSPACE>"
node "<ENGINE_ROOT>/bin/studymate.mjs" handoff-apply --workspace "<LEARN_WORKSPACE>" --file "<末片或full交接稿.md>" --json
```

1. 单片用 `full`，多片保留同一 `handoff_batch` 的前序稿，集齐后检查末片。断点只供续学和结转。检查失败保留文件，按 `errors` 说明缺口，按 `downgrades` 回退对应前置到「学习中」，需要跨日验证时安排复验。严禁继续入账或归档。
2. 通过且已请求入账时，由总控核对真实证据、更新正式记录和双轨错题本，按需清洗 SVG、生成导图，再导出网页。独立刷新网页也用 `export`，可追加 `--subject "<slug>"`。默认从 `<LEARN_WORKSPACE>/export/index.html` 打开。离线自测仅提供即时反馈，正式作答证据由授课窗交接。
3. 前序步骤成功后才执行 `handoff-apply`，核对 `ok` 与 `archived` 再报告归档结果。任一步失败都停下保留现场，如实报告已完成步骤与错误。

## 文件与构建命令

按输入、输出路径调用，不传 `--workspace`。构建输入来自本地引擎，显式指定输出目录。构建仅用于维护插件。

```powershell
node "<ENGINE_ROOT>/bin/studymate.mjs" summary-map "<输入.json>" "<subject_path>/reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg"
node "<ENGINE_ROOT>/bin/studymate.mjs" sanitize-svg "<输入.svg>" "<subject_path>/reference/思维模型/<node_id>-<模型名>.svg" --json
node "<ENGINE_ROOT>/bin/studymate.mjs" build-antigravity --output "<构建输出目录>"
```

导图输入按 `<root>/schemas/summary-map.schema.json` 核对。模型名先去除非法路径字符。清洗失败时不发布原图。构建后检查输出目录里的 `studymate/` 与 `studymate-antigravity.zip`。

## 子代理交付与自查

- `.stage/…/deliver/` 按 [Agent 交接协议](../../../../docs/规范/Agent交接协议.md) 核对清单、路径、角色和文件，阻断时原样退回。两条 `handoff-` 命令只处理授课窗交接稿。
- 大纲与进度按 `<root>/schemas/` 逐项核对，检查依赖、实验前置与来源覆盖。节点顺序改变时先列出文件名映射，核对受影响节点再重排。
- 逐条核实资料链接和图片索引。按 [课件内容格式](../../../../docs/规范/课件内容格式.md) 对账，只有无题锚点才逐字补入出题人交回的 `empty_reason`。核对题库键、图片和公式，问题按文件与行号打回。
- 自查与实际运行结果分开记录。实验验收使用真实作答与运行输出，不凭口头确认放行。
