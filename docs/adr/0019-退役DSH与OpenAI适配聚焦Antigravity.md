# 退役 DSH 与 OpenAI 适配，聚焦 Antigravity 底座

决定正式退役本仓库中的 **DSH 宿主运行时与预设（包 C）**、**OpenAI / Codex 插件适配（包 B）** 以及 **旧 Python 复盘导图脚本（包 A）**，将仓库全面收敛为面向 **Google Antigravity 双窗学习体系**、**离线交互式阅读网页与试卷留白导出** 以及 **`studymate` 确定性 CLI** 的精简工程底座。

## 为什么退役这三组模块

1. **已完成脱离上游独立维护**：[ADR-0018](0018-脱离上游独立维护.md) 已将本仓库定位为独立演进的凉笙学习体系，不再向 DSH 宿主合并上游特性，也不再需要维护与 DSH 宿主同步的运行时插件契约。
2. **三包模块的现状与负累**：
   - **包 A（旧 Python 导图脚本）**：每日 2048×1180 SVG 复盘导图已由纯 TypeScript 模块 [`lib/export/summary-map.ts`](../../lib/export/summary-map.ts) 与 `studymate summary-map` CLI 接管，保留旧 Python 脚本及其依赖清单只会导致口径分叉与维护噪音；
   - **包 B（OpenAI / Codex 插件适配）**：OpenAI / Codex 侧的支持早已停留在历史版本，不再随 `2.x` 双窗与多学科演练场特性演进，却仍占用独立构建入口、技能改写脚本、交互断点脚本与文档维护面；
   - **包 C（DSH 宿主运行时、原生工具与预设）**：凉笙学习在 Google Antigravity 中以双顶层 Skill + 5 个原生后台子代理 + 离线导出页面运作，完全不运行 DSH 的 Cordis 插件、原生工具注册、HTTP 路由、SSE 监听、持久任务与内置答疑会话，但这批模块占据了 `lib/`、`bin/`、`skills/` 与 `scripts/tests/` 超过一半的源码与门禁体积。

## 删除边界与保留底座

### 退役删除范围

- **包 A（旧 Python 导图脚本）**：移除 `scripts/good-learning/{render_summary_map.py,requirements.txt}`。
- **包 B（OpenAI / Codex 适配）**：移除 `bin/openai/**`、`skills/platforms/openai/**`、OpenAI 专属回归测试，以及 `docs/使用/{Codex与ChatGPT.md}`。
- **包 C（DSH 运行时、预设与纯 DSH 测试）**：
  - `lib/{lab,host,reach,ask,routes,tools,tasks,watch}/**`、`lib/export/{task.ts}`、`lib/data/{preset.ts}`；
  - `bin/{dsh-plugin.ts,dsh-plugin.mjs,learning-preset.mjs,qa-preset.mjs}`、`skills/dsh/**`、`cordis.patch.yml`；
  - 纯 DSH 宿主/安装器/预设/路由/原生工具/任务/监听/问答测试套件与相关 npm 脚本（`test:dsh*`、`test:installer`、`test:openai`、`build:plugin`）。

### 保留的核心底座

- **Antigravity 双窗多智能体 Skill 体系**：`skills/liangsheng/**`（教务总控与专场带学双顶层入口）、`skills/roles/**`（12 个标准化角色与协议技能）、`skills/platforms/antigravity/**`（插件清单与分流规则）以及 `bin/antigravity/**`、`bin/shared/**`。
- **离线交互式阅读端与试卷留白导出**：[`lib/client.js`](../../lib/client.js)（离线阅读器本体与「📄 试卷留白模式」）、`lib/katex/`（离线 KaTeX 排版资源）与 [`lib/export/`](../../lib/export/)（自包含静态网页导出、泄漏守卫与 2048×1180 SVG 导图生成）。
- **确定性本地引擎与 CLI**：[`bin/studymate.mjs`](../../bin/studymate.mjs)（`build-antigravity`、`export`、`summary-map` 等子命令）、[`lib/core/`](../../lib/core/)（纯函数内容格式解析、锚点对账、规则与 schema 子集校验）、[`lib/util/`](../../lib/util/) 与 [`lib/data/`](../../lib/data/)（工作区/科目/资料/作答/交接读取）。
- **工作区数据契约与模板**：`schemas/`、`templates/`（全学科三类演练场、档案与参考资料骨架、人设库）以及 `MIT` [`LICENSE`](../../LICENSE) 与上游 StudyMate 致谢。

## Considered Options

- **继续把 DSH 与 OpenAI 适配留在仓内但不主动维护**：代码会随 Antigravity 主线演进迅速腐化，每次改规则、改数据层或跑门禁都要继续为无人使用的宿主契约与测试付出同步成本。
- **连同 `lib/client.js` 与 `lib/export/` 一并裁剪**：会丧失离线自包含阅读体验、离线 KaTeX 公式排版、一键试卷留白打印模式以及 2048×1180 SVG 导图导出等核心能力，不可接受。

## Consequences

- **目录与架构域显著收敛**：
  - `lib/` 收敛为 5 个域目录（`core/`、`util/`、`data/`、`export/`、`katex/`）加根入口 `client.js`；
  - `bin/` 收敛为 `studymate.mjs`、`antigravity/` 与 `shared/`；
  - `skills/` 收敛为 `liangsheng/`、`roles/` 与 `platforms/antigravity/`。
- **门禁与日常校验更聚焦**：`npm test` 与 CI 不再跑 DSH 安装器、OpenAI 插件或宿主契约测试，集中守护 TypeScript 类型、核心纯函数与数据层、离线导出与泄漏守卫、Antigravity 插件构建、技能规则与文档引用完整性。
- **历史 ADR 与文档口吻**：此前围绕 DSH 宿主机制立项的 ADR（如 [ADR-0003](0003-阅读端只嵌DSH.md)、[ADR-0010](0010-阅读端可直接写参考资料.md)、[ADR-0012](0012-答疑会话.md)）作为历史记录保留，不再作为当前工程实现的约束；现行工程边界以本文档与 [工程约束](../规范/工程约束.md) 为准。
