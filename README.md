<p align="center"><img src="docs/images/logo.png" width="120" alt="凉笙学习 · Liangsheng Learning"></p>

<h1 align="center">凉笙学习 · Liangsheng Learning（开源纯净版）</h1>

<p align="center"><b>StudyMate × Good-Learning 融合增强版 · 全学科自学与备考双窗 Agent Skill 体系</b></p>

<p align="center">
<img src="https://img.shields.io/badge/Agent%20Skill-Antigravity%202.0-blue.svg" alt="Antigravity 2.0">
<img src="https://img.shields.io/badge/Version-v2.0.4%20%7C%20v3.1%20Engine-green.svg" alt="Version 2.0.4 | v3.1 Engine">
<img src="https://img.shields.io/badge/Architecture-Multi--Agent%20DAG-orange.svg" alt="Multi-Agent DAG">
<img src="https://img.shields.io/badge/Workspace-~%2FStudyMate-1c5a40" alt="Default Workspace">
<img src="https://img.shields.io/badge/Persona-Neutral%20LearnLM%20Template-6f42c1" alt="Neutral LearnLM Template">
<img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="MIT License">
</p>

<p align="center"><sub>“拓扑筑基，四步破题；双轨纠偏，纸墨复盘。” —— 告别散装聊天的虚假掌握，学透、练通、考过每一门学科。</sub></p>

<p align="center">简体中文 · <a href="README.en.md">English</a></p>

<p align="center"><a href="#-系统概览与设计哲学">系统概览</a> · <a href="#-核心演进特性">核心特性</a> · <a href="#-系统架构与工作流">系统架构</a> · <a href="#-可选讲师人格插槽与-learnlm-初始模板">导师模板与插槽</a> · <a href="#-学习资产与工作区布局">工作区布局</a> · <a href="#️-源码仓目录一页速查">源码仓速查</a> · <a href="#-快速开始与部署">快速开始</a> · <a href="#适用边界兼容范围与数据权限">适用边界与权限</a> · <a href="#-常见问题-faq">常见问题</a></p>

<p align="center"><img src="docs/images/taitou.png" width="860" alt="凉笙学习看板与学科覆盖"></p>

---

## 📖 系统概览与设计哲学

传统的大语言模型辅导学习往往陷入四大顽疾：
1. **单次会话黑洞**：每次新开聊天都要重新交代水平与偏好，学完不留痕迹，聊完即忘；
2. **“伪掌握”与断崖式做题**：AI 讲得头头是道，学生一动手全都不会；缺少从“完全看懂”到“独立造出”的渐进梯度；
3. **盲目刷课与备考失焦**：缺少清晰的倒计时时间表、间隔复做机制与错题回溯，面对真实考核无从下手；
4. **学科适应不良**：传统学习工具常局限于纯 Python/JS 代码执行，数理推导、证明与人文社科案例分析无处安放。

**`liangsheng-learning`（凉笙学习）** 旨在打破这些局限。本项目深度熔炼了 **StudyMate**（基于拓扑知识依赖图谱与 5 大后台子代理并发协同的工业级课程引擎）与 **Good-Learning**（专注于科学备考、四步例题拆解、双轨人类错题本与留白试卷打印的实战学习法），并随 [ADR-0019](docs/adr/0019-退役DSH与OpenAI适配聚焦Antigravity.md) 聚焦 **Google Antigravity** 与 **v3.1 大师教学引擎 + 确定性本地 CLI**，构建出一套**全学科、高保真、可沉淀、真证据**的自主学习操作系统。

> **✨ 开源版说明**：本开源仓库已完成彻底脱敏，**不包含任何私人角色卡或个人学习数据**，默认工作区设为通用的 `~/StudyMate`，并随仓附带一套基于 **v3.1 通用大师教学动作手册（`teaching-playbook.md`）× Google LearnLM 教育原则** 的中立通用初始导师模板，真正做到安全、纯净、开箱即用。

---

## ✨ 核心演进特性

### 1. 🎯 双模学习驱动（自学深耕 vs 考前冲刺）
- **日常深耕模式**：以 `curriculum.yaml` 知识依赖有向无环图（DAG）与 `reference/KNOWLEDGE_LIST.md` 知识清单为驱动，按前置依赖自动解锁后续课程，遵循“读懂 → 改对 → 查错 → 造出”的稳健认知阶梯。
- **考前冲刺模式**：面向有明确考试/面试截止日期的突击需求，在共用大纲节点的基础上叠加 `reference/PLAN.md` 智能排程，精确计算每日知识负荷，规划多轮间隔复做（Spaced Repetition）与机动缓冲日。

### 2. 🧠 v3.1 通用大师教学引擎（`teaching-playbook.md`）
- **先讲懂再追问，废除零基础盲猜**：坚持“痛点先于定义（3B1B 造墙再递梯）”，学生明确求助时立即正面讲清，不设铺垫陷阱；
- **三阶渐隐示范 + 四步误解手术 + 四级帮助强度**：打通“听懂原理”到“独立解题”的断崖，用极端边界/利益账本自爆旧直觉，并在同一卡点限制 2 轮补救后平滑收口；
- **费曼禁词反讲 + 人文社科高阶思辨**：内建禁词白话反讲、桑德尔式两难追问、钢铁人辩护与一手/二手史料核验，并支持边讲边画的单图分层步进微件与双图对比校准。

### 3. 🪜 四步例题法 × 四层练习深度 × 全学科三类演练场
- 课件讲解与配套题目严格采用「完整分步例题 → 同构填步题 → 改条件变式题 → 跨单元综合题」四阶认知模型；
- 内置三套覆盖全学科的实验骨架，统一遵循 `check.sh` 仅依据真实运行证据报告事实的硬核契约：
  - **`0000-示例`（代码工程场）**：面向编程与计算机科目，支持代码自动化单元测试与留白任务检验；
  - **`0001-数理备考示例`（数理推导场）**：面向高等数学、线代、概率论等，支持分步公式推导与主观解题过程检验；
  - **`0002-人文案例示例`（人文社科场）**：面向文史哲法与商业案例，支持论证框架拆解、反例辩驳与材料事实核查。

### 4. 📓 双轨错题本机制与确定性交接 CLI
- **机器跟踪轨（`misconceptions.yaml`）+ 人类复盘轨（`reference/错题本.md`）**：结构化追踪根因与处置状态，同步维护含 5 轮复做标记框（`☐`）的人类复盘账本，排障示例严格隔离标注 `[模拟]`；
- **确定性 CLI 门禁（先验后档、原子归档、SVG 清洗）**：内置 `studymate handoff-check` / `handoff-apply` 校验跨设备批次、多切片合批、前置延迟复验日期与断点结转，内置 `studymate sanitize-svg` 确定性清洗思维模型静态 SVG（落盘 `reference/思维模型/`）。

### 5. 📄 离线交互式课件网页 +「📄 试卷留白打印模式」
- 本地 CLI 一键导出自包含静态网页（`<工作区>/export/index.html`），内置离线 KaTeX 高清数学公式渲染、参考资料子目录分组折叠与代码语法高亮，**完全无需联网，双击即可流畅阅读**；
- 页面顶栏内建 **「📄 试卷留白模式」**：一键隐藏参考答案与判分高亮、展开手写答题留白区域并将答案折叠汇总至文末，按 `Ctrl+P` 即可直接另存或打印标准 A4 纸质复习卷。

### 6. 🗺️ 2048×1180 高清复盘思维导图与思维模型沉淀（SVG）
- 自动提取核心概念、前置推导与易错边界，生成符合 `2048×1180` 规格的矢量复盘导图（`reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg`，向下兼容根目录历史旧导图）；
- 课堂定型思维模型经 `sanitize-svg` 清洗后沉淀至 `reference/思维模型/<node_id>-<模型名>.svg`，可在离线阅读器“参考资料”面板中分组内联平滑缩放预览。

---

## 🏛️ 系统架构与工作流

在 Google Antigravity 中，凉笙学习的 npm 包版本为 `2.0.4`。教学引擎 **v3.1** 按单课或切片交接，采用 **双顶层协同入口 + 5 大专属后台子代理编委 + `handoffs/` 沙箱交接** 的物理分窗架构：

```mermaid
flowchart TD
    User["学生 (用户)"] <-->|"教务盘问 / 图解快闪 / 归档 / 导图 / 同步"| LL["教务总控窗 (liangsheng-learning)"]
    User <-->|"1 窗 = 1 课或 1 个切片，按派单带学与交接"| LT["专场授课窗 (liangsheng-tutor)"]

    subgraph Subagents ["Antigravity 后台编委子代理 (agents/*.md)"]
        RS["资料收集角色 (resource-scout)"]
        IS["专业采图角色 (image-scout)"]
        CD["课程设计角色 (curriculum-designer)"]
        LC["课件讲解角色 (learning-coach)"]
        PE["出题与评估角色 (practice-evaluator)"]
    end

    LL -->|"1. 提炼目标与本地资料"| RS
    RS -->|"RESOURCES.md (资料清单与Gaps)"| LL
    LL -->|"2. 并发派发 (invoke_subagent)"| IS
    LL -->|"2. 并发派发 (invoke_subagent)"| CD
    IS -->|"图片池与 7 列表头索引 pool.md"| LL
    CD -->|"知识依赖拓扑大纲 curriculum.yaml"| LL
    LL -->|"3. 书面口吻提示 + 撰写正文与锚点"| LC
    LC -->|"课件 Markdown (lessons/)"| LL
    LL -->|"4. 配套四层题库与 Lab 演练场"| PE
    PE -->|"quiz.json & lab/ 任务包"| LL
    LL -->|"5. .stage/ 门禁校验 + 导出"| Dispatch["签发 handoffs/dispatch-*.md"]
    Dispatch -.->|"切窗调用 /liangsheng-tutor"| LT
    LT -->|"写入 handoffs/*-handoff.md 或 checkpoint.md"| LL
    LL -->|"6. handoff-check/apply + 错题本 + 清洗 SVG"| Export["<学习库>/export/index.html\n(含试卷留白、思维模型与 2048x1180 SVG 导图)"]
```

- **双窗隔离纪律**：教务总控窗（`liangsheng-learning`）负责意图路由、图解快闪、课程编排、5 子代理调度、切窗派单、`handoff-check`/`handoff-apply` 归档与口令同步；专场授课窗（`liangsheng-tutor`）专注 1 课或 1 个切片一对一带学，仅允许写入 `<subject_path>/handoffs/` 沙箱，不直接修改正式学习档案或运行 Git；
- **三层语态隔离**：总控窗仅按需读 `controller_voice_hint`、书面讲义仅注 `written_tone_hint`、专场授课窗按需加载 Tier 1 运行时人格卡且永不读 `lore/`；
- **门禁纪律**：子代理交付物暂存至 `.stage/<角色>/deliver/`，经自查与锚点对账后原子合并入盘，**交付前 `.stage/` 必定清空**。

---

## 🎭 可选讲师人格插槽与 LearnLM 初始模板

本开源版**不包含任何私人角色卡**，同时完整保留了可扩展的讲师人格插槽架构：

- **默认零配置中性运行**：当你的学习工作区尚未建立 `.learning/personas/` 时，系统会自动优雅降级为**严谨、耐心、实事求是的默认私教口吻**，绝不虚构任何人设或阻塞正常上课流程。
- **内置 LearnLM 启发式通用导师初始模板**：仓库自带对齐 v3.1 运行时卡范式的中立模板 [templates/personas/mentor.md](templates/personas/mentor.md) 与注册表 [templates/personas/registry.yaml](templates/personas/registry.yaml)，包含：
  - **六段式结构化声纹卡**（`核心声纹锚`、`出身与治学本能`、`情境触发表`、`正向语言边界`、`对话短交换样例`、`回位短锚`），支持长对话每约 15 轮或事件触发防漂移保鲜；
  - **v3.1 教法协同**（与 `teaching-playbook.md` 对齐：痛点先于定义、先讲懂再追问、求助即时正面讲清、极值边界证伪与实操禁代写）；
  - **三层语态字段隔离**（`written_tone_hint` 管讲义学风、`controller_voice_hint` 管教务口吻、运行时卡专管课堂互动）。
- **按需扩展多学科导师**：如果你想为不同科目配置专属风格（如严谨算法竞赛教练、耐心的高数助教等），只需把模板复制到 `<工作区>/.learning/personas/<讲师名>.md` 并登记到 `<工作区>/.learning/personas/registry.yaml` 即可启用。

---

## 📂 学习资产与工作区布局

所有课程资料、个人笔记、做题证据与共享记忆均默认保存在本地专用工作区（默认优先级：显式 `--workspace` → `LIANGSHENG_STUDY_WORKSPACE` → `STUDYMATE_WORKSPACE` → `LEARN_WORKSPACE` → 当前目录 `cwd`（含 `.learning/subjects/` 目录时）→ 默认 `~/StudyMate`；工作区判定均以 `.learning/subjects/` 目录为准）：

```text
~/StudyMate/
├── .learning/
│   ├── MEMORY.yaml                  # 跨科目、跨会话共享记忆（我是谁/教学偏好/学习习惯/积累）
│   ├── local-env.yaml               # 单机隔离环境表（列入 .gitignore，各设备独立维护不进 Git）
│   ├── personas/                    # （可选）讲师人格资产：registry.yaml 与自定义导师设定卡
│   └── subjects/                    # 各学科独立知识库
│       └── <subject-slug>/
│           ├── subject.yaml         # 科目档案与状态
│           ├── MISSION.md           # 科目使命（Why / Success / Constraints / Out of scope）
│           ├── MEMORY.yaml          # 本科目专属做法与事实积累
│           ├── RESOURCES.md         # 权威教材与官方文档来源清单
│           ├── GLOSSARY.md          # 本科目核心术语表
│           ├── curriculum.yaml      # 课程大纲 DAG（节点拓扑、课型、里程碑）
│           ├── progress.yaml        # 实时学习进度（节点状态、项目进度）
│           ├── misconceptions.yaml  # 结构化误解与根因档案（机器跟踪）
│           ├── handoffs/            # 派单与交接沙箱（dispatch-*.md / *-handoff.md / *-checkpoint.md / archive/）
│           ├── learning-records/    # 客观学习与实验验收记录
│           ├── reference/           # 人类友好资料库
│           │   ├── KNOWLEDGE_LIST.md# 知识清单驱动骨架
│           │   ├── PLAN.md          # 倒计时备考排程表
│           │   ├── 错题本.md        # 人类友好错题本（含 5 轮复做标记框）
│           │   ├── 复盘导图/        # 2048×1180 高清复盘导图（每日复盘导图-<YYYY-MM-DD>.svg）
│           │   └── 思维模型/        # 课堂沉淀的心智模型矢量图（<node_id>-<模型名>.svg）
│           ├── assets/img/pool/     # 图片库与 pool.md 索引
│           ├── lessons/             # 课件内容正文（.md）与伴随四层练习题库（.quiz.json）
│           ├── lab/                 # 实操与实验任务包
│           └── attempts/            # 学生真实作答与提交证据记录
└── export/                          # 本地离线交互网页
    ├── index.html                   # 自包含离线学习主页（内建「📄 试卷留白打印模式」）
    └── ...                          # 离线样式、KaTeX 字体与前端渲染脚本
```

---

## 🗂️ 源码仓目录一页速查

> 💡 **给学习者的定心丸**：
> 本仓库（`<仓库根目录>`）是这套系统的**底层代码工厂（机房底座）**，负责提供 Agent Skill 的执行逻辑与自动化工具。
> **平时学习、复习、记笔记、查看课件，完全不需要进入源码目录，更不需要在此处新建学习文件！**
> 您的日常自学书房默认在 [~/StudyMate](#-学习资产与工作区布局)（也可通过环境变量 `LIANGSHENG_STUDY_WORKSPACE` 自定义到任意目录）。平时只需在 Antigravity 聊天窗口中说一句话（如“开启凉笙学习”），或双击学习库里的 `export/index.html` 即可。

遵循 [ADR-0018](docs/adr/0018-脱离上游独立维护.md) 与 [ADR-0019](docs/adr/0019-退役DSH与OpenAI适配聚焦Antigravity.md)，本仓库已收敛聚焦 **Google Antigravity** 与本地离线导出 CLI：

| 目录 / 文件 | 作用与通俗解释 | 平时是否需要动？ |
| --- | --- | --- |
| `skills/` | **技能本体与平台适配总根**：集中存放 `liangsheng/`（教务总控、带学讲师双顶层入口与 `references/` 手册）、`roles/`（12 个角色与协议技能）与 `platforms/antigravity/`（Antigravity 插件清单与双入口分流规则）。 | ✏️ 仅调整提示词或二开时维护；安装副本在 `~/.gemini/config`，勿手改 |
| `bin/` | **命令行工具箱**：包含 CLI 入口 `studymate.mjs` 及 `antigravity/`、`shared/` 构建辅助模块，提供 `build-antigravity`、`export`、`summary-map`、`sanitize-svg`、`handoff-check`、`handoff-apply` 共 6 个本地确定性子命令。 | ❌ 引擎自带工具脚本，保持原样 |
| `templates/` | **空白档案与模板库**：包含 `records/`（记忆、档案、`local-env.yaml` 与 `workspace.gitignore` 模板）、`reference/`（知识清单/计划/错题本模板）、`personas/`（LearnLM 通用初始导师模板 `mentor.md`）与 `lab/` / `lab-archetypes/`（三大实验演练场骨架）。 | ❌ AI 建课时自动读取调用 |
| `lib/` | **核心引擎与离线阅读器源码**：采用 TypeScript 编写，按严格架构依赖域收敛为 `core/`、`util/`、`data/`、`export/`、`katex/` 与离线阅读端前端 `client.js`。 | ❌ 核心源代码，勿随意手改 |
| `schemas/` · `docs/` · `scripts/` | **格式契约、技术档案与门禁测试**：分别承载 JSON Schema 校验基准、ADR/规范/使用文档，以及全套单元测试与静态检查脚本。 | 📖 文档供查阅，测试供验证 |
| `AGENTS.md` · `GLOSSARY.md` · `CONTRIBUTING.md` | **工程准则、术语词表与贡献规范**。 | 📖 开发者参考 |

---

## 🚀 快速开始与部署

### 环境前置要求
- **Node.js**：`^22.19.0` 或 `>=24.0.0`
- **Google Antigravity IDE**（推荐）
- **离线导出依赖**：若使用 `studymate export` 生成离线网页，需本机存在 `react` 与 `react-dom`（`npm i -g react react-dom`，或通过环境变量 `STUDYMATE_REACT_DIR` 指定路径）。

### 1. 克隆仓库并安装依赖

```bash
git clone https://github.com/liangshengsheng12333/liangsheng-learning-open.git
cd liangsheng-learning-open
npm install
```

### 2. 一键构建并安装到 Google Antigravity（完整双窗版 · 推荐）

在仓库根目录下运行本地 CLI：

```bash
node bin/studymate.mjs build-antigravity --install
```

该命令会自动：
1. 编译适配 Antigravity 的 5 个后台子代理、12 项标准化分工技能与交互协议；
2. 自动安装插件包至 `~/.gemini/config/plugins/studymate`；
3. 自动渲染并注册双顶层入口 Skill 及其配套参考文档（`~/.gemini/config/skills/liangsheng-learning/` 与 `~/.gemini/config/skills/liangsheng-tutor/`，含 `teaching-playbook.md`、`visualization.md`、`handoff-template.md`、`dispatch-and-sync.md`），精确绑定本地插件与引擎路径。

> **ZIP 分发包说明**：若仅运行 `npm run build:antigravity` 并导入 `dist/antigravity/studymate-antigravity.zip`，安装产物只含插件包本身（不含全局双顶层 Skill），学习请求会自动回退到插件内置 `learning-system` 单入口模式；需要完整物理双窗分流与专场带学体验请使用上方的 `--install`。详见 [Google Antigravity 使用指南](docs/使用/Antigravity.md)。

*(可选) 如果希望自定义默认学习工作区路径（默认 `~/StudyMate`），可设置环境变量 `LIANGSHENG_STUDY_WORKSPACE`（或 `STUDYMATE_WORKSPACE` / `LEARN_WORKSPACE`），或在初始化工作区后将本机工具链路径写入 gitignored 的 `<工作区>/.learning/local-env.yaml`。*

#### 唤醒体验
- **教务总控窗（建课、图解快闪、备课派单、归档、导图与口令同步）**：
  - *“开启凉笙学习”* / *“图解快闪：讲解 TCP 拥塞控制”* / *“我想学 C++”* / *“帮我备考计算机网络”*
  - *“我不知道学什么，帮我选方向”* / *“做复盘导图”* / *“同步进度”* / *“上传进度”*
- **专场带学窗（新窗口执行派单或断点续学）**：
  - *`/liangsheng-tutor 请按派单卡开课：<subject_path>/handoffs/dispatch-*.md`*

### 3. 常用本地 CLI（导出、导图、SVG 清洗与授课交接门禁）

```powershell
# 显式指定工作区导出全部科目（建议始终传 --workspace 避免环境漂移）
node "bin/studymate.mjs" export --workspace "~/StudyMate"

# 仅导出特定科目
node "bin/studymate.mjs" export --workspace "~/StudyMate" --subject "cpp-primer"

# 生成 2048×1180 高清复盘思维导图（SVG）
node "bin/studymate.mjs" summary-map "<输入.json>" "<subject_path>/reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg"

# 确定性清洗思维模型 SVG 为静态安全矢量图（原位替换传 --in-place）
node "bin/studymate.mjs" sanitize-svg "<输入.svg>" "<subject_path>/reference/思维模型/<node_id>-<模型名>.svg" --json

# 只读核验同批次已集齐的末片（或 full）授课交接终稿，不移动文件
node "bin/studymate.mjs" handoff-check --workspace "~/StudyMate" --file "<末片或full交接稿.md>" --json

# 仅在核验通过、账本更新与导出完成后，原子归档同批次派单、断点与终稿
node "bin/studymate.mjs" handoff-apply --workspace "~/StudyMate" --file "<末片或full交接稿.md>" --json
```

- 导出完成后，在现代浏览器中直接打开 `<工作区>/export/index.html`；
- 点击顶栏 **「📄 试卷留白模式」**，按 `Ctrl+P` 即可生成无答案遮挡的纸质模拟卷。

### 4. 运行本地测试套件验证

```bash
npm test
npm run guard:export
npm run test:benchmark
npm run test:release
```

---

## 适用边界、兼容范围与数据权限

### 适用范围与不适用场景
- **适合做什么**：系统化自学新学科、围绕明确截止期倒排备考、基于真实作答与运行证据的错题复盘、离线静态课件导出（含留白打印）与矢量复盘导图/思维模型生成。
- **不做什么**：日常软件开发、排障、代码审查与仓库维护请求**不会**自动进入学习流程；本体系不替代官方考试评分、学历或职业能力认证，也不对考试分数作承诺。

### 兼容范围（宿主与平台）
- **聚焦 Google Antigravity**：`liangsheng-learning` 与 `liangsheng-tutor` 双顶层入口及 5 大后台子代理专为 **Google Antigravity** 宿主设计（依赖 `invoke_subagent`、`ask_question`、`generative_ui` / 伴学 Artifact 与全局技能目录），通过 `node bin/studymate.mjs build-antigravity --install` 完整部署；仅导入 `studymate-antigravity.zip` 时自动回退插件内置 `learning-system` 单入口（详见 [安装说明](docs/使用/安装.md) 与 [Antigravity 使用指南](docs/使用/Antigravity.md)）。
- **已退役宿主说明**：DSH 宿主运行时、OpenAI/Codex 插件适配与旧 Python 导图脚本已随 [ADR-0019](docs/adr/0019-退役DSH与OpenAI适配聚焦Antigravity.md) 正式退役，插件构建、离线阅读、复盘导图、思维模型清洗与授课交接门禁均通过本地确定性 CLI（`build-antigravity`、`export`、`summary-map`、`sanitize-svg`、`handoff-check`、`handoff-apply`）完成。
- **操作系统与运行时**：核心引擎基于 Node.js（零 Python 依赖），离线导出页面需本机具备 React（`npm i -g react react-dom` 或设置 `STUDYMATE_REACT_DIR`）；兼容 Windows、macOS 与 Linux，默认学习工作区定位 `~/StudyMate`（可通过环境变量、工作区 `cwd` 或 `--workspace` 显式指定）。

### 本地工作区、隐私与 Git 数据权限
- **本地存储与零云端上传**：全部课程大纲、进度、误解库、错题本与人格设定均保存在本机 `<LEARN_WORKSPACE>` 下，引擎本身不收集、不上传学习记录，也不要求或存储第三方 API Key / 账号凭据。
- **写权限与沙箱边界**：插件安装目录保持只读；专场授课窗（`liangsheng-tutor`）严格锁死在 `<subject_path>/handoffs/` 沙箱内写交接与断点文件，**严禁**直接改写正式档案（`progress.yaml`、`misconceptions.yaml` 等）或执行任何 Git 命令。
- **跨设备同步与忽略保护**：Git 拉取/推送仅在用户显式发出同步口令时触发，复用本机既有 Git 凭据；单机环境配置（`.learning/local-env.yaml`）、离线构建产物（`export/`）与子代理暂存目录（`.stage/`）不应提交至学习库 Git 历史（仓内附带 `templates/records/workspace.gitignore` 模板）。

---

## ❓ 常见问题 (FAQ)

<details>
<summary><b>Q1: 开源版是否包含作者的私人角色卡或学习数据？</b></summary>

完全不包含。开源版已移除所有硬编码的个人盘符路径与私人角色信息，默认工作区采用通用的 `~/StudyMate`。`templates/personas/` 中仅保留一份完全公开、对齐 v3.1 教学引擎与 Google LearnLM 原则的中立通用初始导师模板（`mentor.md`）。即使工作区完全不配置 `personas/`，系统也能开箱以严谨耐心的中性私教口吻顺畅运行。
</details>

<details>
<summary><b>Q2: 为什么叫「StudyMate × Good-Learning 融合增强版」？</b></summary>

原版 StudyMate 具备非常扎实的知识拓扑依赖管理与严谨的多角色协同流水线，但在“如何帮学生真正刷懂题、抗遗忘、冲刺考试”方面偏向纯理论。Good-Learning 则沉淀了四步例题梯度法、人类视觉友好错题本、艾宾浩斯复做标记框与试卷留白打印模式。两者的融合，既有强大的工程拓扑基底，又有最符合人类认知规律的做题与复盘体验。
</details>

<details>
<summary><b>Q3: 为什么不需要额外安装 Python 引擎？</b></summary>

本项目已全量迁移至原生 TypeScript 运行时，零第三方二进制依赖。所有的自查清单、静态分析、SVG 导图渲染与清洗、交接核验归档、离线课件导出均由本地轻量级 Node.js 脚本高效完成，告别繁重复杂的 Python 虚拟环境配置。
</details>

<details>
<summary><b>Q4: 我学的不是编程，可以用来学数学或文科吗？</b></summary>

完全可以！本系统专为全学科打造了三大 Lab 演练场（`lab-archetypes`）与 v3.1 双轨教学剧本（含人文社科高阶思辨：桑德尔式两难追问、钢铁人辩护、一手/二手史料边界）。学习微积分或线性代数时启用“数理推导场”，学习法学或文史时启用“人文案例场”，绝不强行要求写代码，真正实现万物皆可深度自学。
</details>

---

## 📜 许可证与鸣谢

- 本项目基于 [MIT License](LICENSE) 开源；
- 致敬并依托 [StudyMate](https://github.com/Miaotofu01/Study-Mate) 提供的架构灵感与多智能体底座；
- 感谢 Good-Learning 教学法与 Google LearnLM 教育原则带来的认知阶梯模型与留白试卷设计。
