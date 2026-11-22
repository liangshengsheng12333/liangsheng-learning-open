<p align="center"><img src="docs/images/logo.png" width="120" alt="凉笙学习 · Liangsheng Learning"></p>

<h1 align="center">凉笙学习 · Liangsheng Learning（开源纯净版）</h1>

<p align="center"><b>StudyMate × Good-Learning 融合增强版 · 全学科自学与备考双窗 Agent Skill 体系</b></p>

<p align="center">
<img src="https://img.shields.io/badge/Agent%20Skill-Antigravity%202.0-blue.svg" alt="Antigravity 2.0">
<img src="https://img.shields.io/badge/Version-v2.0.4-green.svg" alt="Version 2.0.4">
<img src="https://img.shields.io/badge/Architecture-Multi--Agent%20DAG-orange.svg" alt="Multi-Agent DAG">
<img src="https://img.shields.io/badge/Workspace-~%2FStudyMate-1c5a40" alt="Default Workspace">
<img src="https://img.shields.io/badge/Persona-Neutral%20LearnLM%20Template-6f42c1" alt="Neutral LearnLM Template">
<img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="MIT License">
</p>

<p align="center"><sub>“拓扑筑基，四步破题；双轨纠偏，纸墨复盘。” —— 告别散装聊天的虚假掌握，学透、练通、考过每一门学科。</sub></p>

<p align="center">简体中文 · <a href="README.en.md">English</a></p>

<p align="center"><a href="#-系统概览与设计哲学">系统概览</a> · <a href="#-六大核心演进特性">核心特性</a> · <a href="#-系统架构与工作流">系统架构</a> · <a href="#-可选讲师人格插槽与-learnlm-初始模板">导师模板与插槽</a> · <a href="#-学习资产与工作区布局">工作区布局</a> · <a href="#️-源码仓目录一页速查">源码仓速查</a> · <a href="#-快速开始与部署">快速开始</a> · <a href="#-常见问题-faq">常见问题</a></p>

<p align="center"><img src="docs/images/taitou.png" width="860" alt="凉笙学习看板与学科覆盖"></p>

---

## 📖 系统概览与设计哲学

传统的大语言模型辅导学习往往陷入四大顽疾：
1. **单次会话黑洞**：每次新开聊天都要重新交代水平与偏好，学完不留痕迹，聊完即忘；
2. **“伪掌握”与断崖式做题**：AI 讲得头头是道，学生一动手全都不会；缺少从“完全看懂”到“独立造出”的渐进梯度；
3. **盲目刷课与备考失焦**：缺少清晰的倒计时时间表、间隔复做机制与错题回溯，面对真实考核无从下手；
4. **学科适应不良**：传统学习工具常局限于纯 Python/JS 代码执行，数理推导、证明与人文社科案例分析无处安放。

**`liangsheng-learning`（凉笙学习）** 旨在打破这些局限。本项目深度熔炼了 **StudyMate**（基于拓扑知识依赖图谱与 5 大后台子代理并发协同的工业级课程引擎）与 **Good-Learning**（专注于科学备考、四步例题拆解、双轨人类错题本与留白试卷打印的实战学习法），构建出一套**全学科、高保真、可沉淀、真证据**的自主学习操作系统。

> **✨ 开源版说明**：本开源仓库已完成彻底脱敏，**不包含任何私人角色卡或个人学习数据**，默认工作区设为通用的 `~/StudyMate`，并随仓附带一套基于 **Google LearnLM 五大教育原则 × 苏格拉底启发式提问** 的中立通用初始导师模板，真正做到安全、纯净、开箱即用。

---

## ✨ 六大核心演进特性

### 1. 🎯 双模学习驱动（自学深耕 vs 考前冲刺）
- **日常深耕模式**：以 `curriculum.yaml` 知识依赖有向无环图（DAG）与 `reference/KNOWLEDGE_LIST.md` 知识清单为驱动，按前置依赖自动解锁后续课程，遵循“读懂 → 改对 → 查错 → 造出”的稳健认知阶梯。
- **考前冲刺模式**：面向有明确考试/面试截止日期的突击需求，在共用大纲节点的基础上叠加 `reference/PLAN.md` 智能排程，精确计算每日知识负荷，规划多轮间隔复做（Spaced Repetition）与机动缓冲日。

### 2. 🪜 四步例题法 × 四层练习深度
拒绝“看懂概念直接硬上难题”的思维断层，课件讲解与配套题目严格采用四阶认知模型：
- **第一步：完整分步例题** —— 展示清晰思维链、破题切入点与标准范式；
- **第二步：同构填步题** —— 保留主干逻辑，针对关键推演/核心代码进行留白填空；
- **第三步：改条件变式题** —— 调整约束参数与边界条件，检验概念迁移与辨析能力；
- **第四步：跨单元综合题** —— 混合前置模块知识，解决接近实战场景的复杂主观任务。

### 3. 🔬 全学科三类演练场（Lab Archetypes）
打破“只能写代码才叫实验”的刻板印象，内置三套覆盖全学科的实验骨架，统一遵循 `check.sh` 仅依据真实运行证据报告事实的硬核契约：
- **`0000-示例`（代码工程场）**：面向编程与计算机科目，支持代码自动化单元测试与留白任务检验；
- **`0001-数理备考示例`（数理推导场）**：面向高等数学、线代、概率论等，支持分步公式推导与主观解题过程检验；
- **`0002-人文案例示例`（人文社科场）**：面向文史哲法与商业案例，支持论证框架拆解、反例辩驳与材料事实核查。

### 4. 📓 双轨错题本机制与防污染隔离
- **机器跟踪轨（`misconceptions.yaml`）**：结构化记录每一个误解的根因、出现场景、可观测证据与处置状态（`已补练` / `已消解`），作为下次课程自适应调整讲法的真实输入；
- **人类复盘轨（`reference/错题本.md`）**：采用人眼友好排版，包含六要素核心提炼、“改条件再做一题”变式以及 **5 轮艾宾浩斯复做标记框（$\square$）**；
- **沙箱隔离原则**：排障与自检生成的示例数据一律显式标明 `[模拟]`，绝不伪造或污染学生的真实学情档案。

### 5. 📄 离线交互式课件网页 +「📄 试卷留白打印模式」
- 每课完成后，本地 CLI 一键导出自包含静态网页（`<工作区>/export/index.html`），内置离线 KaTeX 高清数学公式渲染与代码语法高亮，**完全无需联网，双击即可流畅阅读**；
- 页面顶栏内建 **「📄 试卷留白模式」**：一键切换即可自动隐藏参考答案与判分高亮、展开手写答题留白区域，并将答案折叠汇总至文末，按 `Ctrl+P` 即可直接另存或打印标准 A4 纸质复习卷。

### 6. 🗺️ 2048×1180 高清复盘思维导图（SVG）
- 课末或每日复盘时，系统自动提取本节核心概念、前置推导与易错边界，生成符合 `2048×1180` 超高清规格的矢量思维导图（`reference/复盘导图/每日复盘导图-<日期>.svg`）；
- 导图可直接在导出网页的“参考资料”面板中内联平滑缩放预览，形成直观的视觉知识网络。

---

## 🏛️ 系统架构与工作流

在 Google Antigravity 中，凉笙学习 v2.0 采用 **双顶层协同入口 + 5 大专属后台子代理编委 + `handoffs/` 沙箱交接** 的分层架构：

```mermaid
flowchart TD
    User["学生 (用户)"] <-->|"教务盘问 / 归档 / 导图 / 同步"| LL["教务总控窗 (liangsheng-learning)"]
    User <-->|"1 窗 = 1 课：6 关带学 + generative_ui"| LT["专场授课窗 (liangsheng-tutor)"]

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
    LL -->|"6. 归档 + 双轨错题本 + 瀑布解锁"| Export["<学习库>/export/index.html\n(含试卷留白与 2048x1180 SVG 导图)"]
```

- **双窗隔离纪律**：教务总控窗（`liangsheng-learning`）负责课程编排、5 子代理调度、书面讲义润色与正式档案更新；专场授课窗（`liangsheng-tutor`）专注 1 课或 1 小切片一对一带学，仅允许写入 `<subject_path>/handoffs/` 沙箱，不直接修改正式学习档案或运行 Git；
- **交互纪律**：子智能体无面向用户的直接会话通道，不向用户提问、不打扰学习节奏。总控需要决策时优先采用 `ask_question` 渲染交互卡片，杜绝冗长堆砌；
- **门禁纪律**：子代理交付物统一暂存至 `.stage/<角色>/deliver/`，经过格式自查、锚点对账与权限审查后原子合并入盘，**交付前 `.stage/` 必定清空**。

---

## 🎭 可选讲师人格插槽与 LearnLM 初始模板

本开源版**不包含任何私人角色卡**，同时完整保留了可扩展的讲师人格插槽架构：

- **默认零配置中性运行**：当你的学习工作区尚未建立 `.learning/personas/` 时，系统会自动优雅降级为**严谨、耐心、实事求是的默认私教口吻**，绝不虚构任何人设或阻塞正常上课流程。
- **内置 LearnLM × 苏格拉底通用导师初始模板**：仓库自带中立、实战级初始模板 [templates/personas/mentor.md](templates/personas/mentor.md) 与注册表 [templates/personas/registry.yaml](templates/personas/registry.yaml)，融合了：
  - **Google LearnLM 五大教育心理学原则**（激发主动学习、控制认知负荷、动态淡出脚手架、痛点破题、深化元认知）；
  - **苏格拉底启发式追问与防放水机制**（拒答直给请求、蒙对仍追问因果、禁代写完整作业）；
  - **费曼双轨解码 + 三段式诊断反馈**（形式化定义后紧跟生活/物理比喻并标出失效边界）。
- **按需扩展多学科导师**：如果你想为不同科目配置专属风格（如严谨算法竞赛教练、耐心的高数助教等），只需把模板复制到 `<工作区>/.learning/personas/<讲师名>.md` 并登记到 `<工作区>/.learning/personas/registry.yaml` 即可启用。

---

## 📂 学习资产与工作区布局

所有课程资料、个人笔记、做题证据与共享记忆均默认保存在本地专用工作区（默认优先级：用户显式指定 → `LIANGSHENG_STUDY_WORKSPACE` → `STUDYMATE_WORKSPACE` → `LEARN_WORKSPACE` → 默认 `~/StudyMate`）：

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
│           ├── handoffs/            # 派单与交接沙箱（dispatch-*.md / *-handoff.md / *-checkpoint.md）
│           ├── learning-records/    # 客观学习与实验验收记录
│           ├── reference/           # 人类友好资料库
│           │   ├── KNOWLEDGE_LIST.md# 知识清单驱动骨架
│           │   ├── PLAN.md          # 倒计时备考排程表
│           │   ├── 错题本.md        # 人类友好错题本（含 5 轮复做标记框）
│           │   └── 复盘导图/每日复盘导图-*.svg # 2048×1180 高清思维导图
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
> 您的日常自学书房默认在 [~/StudyMate](#-学习资产与工作区布局)（也可通过环境变量 `LIANGSHENG_STUDY_WORKSPACE` 自定义到任意盘符）。平时只需在 Antigravity 聊天窗口中说一句话（如“开启凉笙学习”），或双击学习库里的 `export/index.html` 即可。

| 目录 / 文件 | 作用与通俗解释 | 平时是否需要动？ |
| --- | --- | --- |
| `skills/` | **技能本体与多平台适配总根**：集中存放 `liangsheng/`（教务总控与带学讲师源文件）、`roles/`（12 个角色与协议技能）、`dsh/`（DSH 预设）与 `platforms/`（Antigravity/OpenAI 适配模板）。 | ✏️ 仅调整提示词或二开时维护；安装副本在 `~/.gemini/config`，勿手改 |
| `bin/` | **命令行工具箱**：包含 CLI 入口 `studymate.mjs` 及按宿主分组的 `antigravity/`、`openai/`、`shared/` 构建辅助模块，提供离线网页导出、2048 复盘思维导图渲染与插件打包。 | ❌ 引擎自带工具脚本，保持原样 |
| `templates/` | **空白档案与模板库**：包含 `records/`（记忆、档案与单机 `local-env.yaml` 模板）、`reference/`（知识清单/计划/错题本模板）、`personas/`（LearnLM 通用初始导师模板 `mentor.md`）与 `lab/` / `lab-archetypes/`（三大实验演练场骨架）。 | ❌ AI 建课时自动读取调用 |
| `lib/` | **核心引擎与阅读器源码**：采用 TypeScript 编写，按依赖域划分为 `core/`、`util/`、`data/`、`routes/`、`host/`、`tools/`、`tasks/`、`watch/`、`ask/`、`lab/`、`export/`、`reach/`、`katex/` 与前端 `client.js`。 | ❌ 核心源代码，勿随意手改 |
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

### 2. 一键构建并安装到 Google Antigravity

在仓库根目录下运行本地 CLI：

```bash
node bin/studymate.mjs build-antigravity --install
```

该命令会自动：
1. 编译适配 Antigravity 的 5 个后台子代理、12 项标准化分工技能与交互协议；
2. 自动安装插件包至 `~/.gemini/config/plugins/studymate`；
3. 自动生成并注册双顶层入口 Skill：教务总控 `~/.gemini/config/skills/liangsheng-learning/SKILL.md` 与全学科单模块专场带学讲师 `~/.gemini/config/skills/liangsheng-tutor/SKILL.md`，精确绑定本地引擎。

*(可选) 如果希望自定义默认学习工作区路径（默认 `~/StudyMate`），可设置环境变量 `LIANGSHENG_STUDY_WORKSPACE`（或 `STUDYMATE_WORKSPACE` / `LEARN_WORKSPACE`），或在初始化工作区后将本机工具链路径写入 gitignored 的 `<工作区>/.learning/local-env.yaml`。*

#### 唤醒体验
- **教务总控窗（建课、备课派单、归档、导图与口令同步）**：
  - *“开启凉笙学习”* / *“我想学 C++”* / *“帮我备考计算机网络”*
  - *“我不知道学什么，帮我选方向”* / *“做复盘导图”* / *“同步进度”* / *“上传进度”*
- **专场带学窗（新窗口执行派单或断点续学）**：
  - *`/liangsheng-tutor 请按派单卡开课：<subject_path>/handoffs/dispatch-*.md`*

### 3. 导出离线课件与留白练习卷

```powershell
# 导出默认工作区（~/StudyMate）或通过 --workspace 指定目录
node "bin/studymate.mjs" export --workspace "~/StudyMate"

# 导出特定科目
node "bin/studymate.mjs" export --subject "cpp-primer"
```

- 导出完成后，在现代浏览器中直接打开 `<工作区>/export/index.html`；
- 点击顶栏 **「📄 试卷留白模式」**，按 `Ctrl+P` 即可生成无答案遮挡的纸质模拟卷。

### 4. 生成高清复盘导图（SVG）

```powershell
node "bin/studymate.mjs" summary-map "<输入.json>" "<输出.svg>"
```

### 5. 运行本地测试套件验证

```bash
npm test
node --test scripts/tests/test_liangsheng_fusion.mjs
npm run test:benchmark
```

---

## ❓ 常见问题 (FAQ)

<details>
<summary><b>Q1: 开源版是否包含作者的私人角色卡或学习数据？</b></summary>

完全不包含。开源版已移除所有硬编码的个人盘符路径与私人角色信息，默认工作区采用通用的 `~/StudyMate`。`templates/personas/` 中仅保留一份完全公开、基于 Google LearnLM 原则与苏格拉底教学法的中立通用初始导师模板（`mentor.md`）。即使工作区完全不配置 `personas/`，系统也能开箱以严谨耐心的中性私教口吻顺畅运行。
</details>

<details>
<summary><b>Q2: 为什么叫「StudyMate × Good-Learning 融合增强版」？</b></summary>

原版 StudyMate 具备非常扎实的知识拓扑依赖管理与严谨的多角色协同流水线，但在“如何帮学生真正刷懂题、抗遗忘、冲刺考试”方面偏向纯理论。Good-Learning 则沉淀了四步例题梯度法、人类视觉友好错题本、艾宾浩斯复做标记框与试卷留白打印模式。两者的融合，既有强大的工程拓扑基底，又有最符合人类认知规律的做题与复盘体验。
</details>

<details>
<summary><b>Q3: 为什么不需要额外安装 Python 引擎？</b></summary>

本项目已全量迁移至原生 TypeScript 运行时，零第三方二进制依赖。所有的自查清单、静态分析、SVG 导图渲染、离线课件导出均由本地轻量级 Node.js 脚本高效完成，告别繁重复杂的 Python 虚拟环境配置。
</details>

<details>
<summary><b>Q4: 我学的不是编程，可以用来学数学或文科吗？</b></summary>

完全可以！本系统专为全学科打造了三大 Lab 演练场（`lab-archetypes`）。学习微积分或线性代数时启用“数理推导场”，学习法学或文史时启用“人文案例场”，绝不强行要求写代码，真正实现万物皆可深度自学。
</details>

---

## 📜 许可证与鸣谢

- 本项目基于 [MIT License](LICENSE) 开源；
- 致敬并依托 [StudyMate](https://github.com/Miaotofu01/Study-Mate) 提供的架构灵感与多智能体底座；
- 感谢 Good-Learning 教学法带来的认知阶梯模型与留白试卷设计。
