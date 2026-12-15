# 在 Google Antigravity 中使用 凉笙学习（StudyMate 融合版）

**当前支持范围**：本仓库 `2.x`（凉笙学习融合版）已直接集成并支持 Google Antigravity 原生多智能体工作流，可通过 `studymate build-antigravity --install` 构建并同步安装到全局配置目录。

StudyMate 的 Google Antigravity 版本是面向 Antigravity 架构的原生多智能体插件包。它将 StudyMate 的学习工作流、HTML 课件引擎（含试卷留白打印模式、2048×1180 复盘导图与离线 KaTeX 渲染）以及 Antigravity 原生能力（子智能体机制 `invoke_subagent`、结构化交互模态 `ask_question`、安全沙箱 `run_command` 以及伴学 Artifacts）深度融合。

---

## 1. 架构总览

凉笙学习 v2.0 在 Antigravity 中采用 **双顶层协同入口（教务总控 + 专场带学讲师）+ 5 个专属后台子智能体（编委）** 的物理分窗协同架构：

```mermaid
flowchart TD
    User["学生 (用户)"] <-->|"教务盘问 / 归档 / 导图 / 同步"| LL["教务总控 (liangsheng-learning)"]
    User <-->|"1 窗 = 1 课：人格挂载 + 6 关带学 + generative_ui"| LT["专场讲师 (liangsheng-tutor)"]
    
    subgraph Subagents ["Antigravity 原生子代理 (agents/*.md)"]
        RS["资料收集 (resource-scout)"]
        IS["采图角色 (image-scout)"]
        CD["课程设计 (curriculum-designer)"]
        LC["课件讲解 (learning-coach)"]
        PE["出题与评估 (practice-evaluator)"]
    end
    
    LL -->|"1. 收集权威资料"| RS
    RS -->|"RESOURCES.md"| LL
    LL -->|"2. 并发派发 (invoke_subagent)"| IS
    LL -->|"2. 并发派发 (invoke_subagent)"| CD
    IS -->|"图片库与索引 pool.md"| LL
    CD -->|"课程大纲 curriculum.yaml"| LL
    LL -->|"3. written_tone_hint + 撰写正文与锚点"| LC
    LC -->|"课件 Markdown"| LL
    LL -->|"4. 配套四层题库与 Lab"| PE
    PE -->|"quiz.json & lab/"| LL
    LL -->|"5. .stage/ 自查 + 导出"| Dispatch["签发 handoffs/dispatch-*.md"]
    Dispatch -.->|"新窗调用 /liangsheng-tutor"| LT
    LT -->|"落盘 handoffs/*-handoff.md / checkpoint.md"| LL
    LL -->|"6. 归档 + 双轨错题本 + 导图"| Export["<工作区>/export/index.html"]
```

- **教务总控入口（`liangsheng-learning`）**：统筹方向探索、新科目盘问、5 子代理编委调度（含 `learning-coach` 书面讲义口吻 `written_tone_hint` 注入）、`.stage/` 门禁核验、切窗签发 `handoffs/dispatch-*.md`、回收 `*-handoff.md` / `*-checkpoint.md` 归档与实验级联解锁、2048×1180 SVG 复盘导图、口令驱动跨设备同步与 `studymate export`。
- **专场带学入口（`liangsheng-tutor`）**：贯彻 `1 窗 = 1 课或 1 小切片`；挂载 `.learning/personas/registry.yaml` 绑定讲师人格；执行开课门禁、滚雪球抽测、LearnLM 单点推进、双轨解码、定性熔断与现代多模态可视化（`generative_ui` / Mermaid / `generate_image`）；仅写 `<subject_path>/handoffs/` 沙箱，禁碰正式档案与 Git。
- **5 个专属后台子智能体（`agents/`）**：
  - `resource-scout`：检索权威教材、官方文档与行业标准，产出资源清单与 `## Gaps`。
  - `image-scout`：抓取高质量概念图与流程图，校验尺寸格式，维护 7 列表头索引。
  - `curriculum-designer`：构建知识依赖拓扑有向无环图（DAG），制定标准大纲与实验课里程碑。
  - `learning-coach`：撰写教材级深度课件正文、配图与题目锚点（接收 `written_tone_hint`，严守教科书语体）。
  - `practice-evaluator`：全系统题目与评估的唯一 Owner，设计四层练习、整套 Lab 任务，基于真实运行证据核验与批改。
- **12 个内部 Skill 规范（`skills/`）+ 双顶层全局入口**：插件内部保留 12 份底层协作规范供总控与编委复用，另在全局 `~/.gemini/config/skills/` 下部署 `liangsheng-learning` 与 `liangsheng-tutor` 两个顶层用户入口。

---

## 2. 安装、部署与更新

### 方式一：本地一键构建并安装（完整双窗版 · 推荐）

在 StudyMate 项目根目录下运行：

```bash
node bin/studymate.mjs build-antigravity --install
```

该命令会自动：
1. 编译适配 Antigravity 的 5 个 Subagent、12 个内部 Skill 规范、交互协议与 `rules/AGENTS.md` 双入口分流规则。
2. 打包 schema、工作区数据骨架、文档与 logo——**没有引擎脚本**（Python 引擎随 #83 退役，校验按自查清单做）。
3. 原子替换安装到 Antigravity 插件目录 `~/.gemini/config/plugins/studymate`，并将双顶层入口及其配套目录（`SKILL.md` 与 `references/` 等附属文档，自动替换 `{{PLUGIN_ROOT}}` / `{{ENGINE_ROOT}}`）部署至 `~/.gemini/config/skills/liangsheng-learning/` 与 `~/.gemini/config/skills/liangsheng-tutor/`。

目标目录里已有非 StudyMate 文件时会拒绝安装（不会清空已有内容）；空目录或上一次构建的产物可以直接覆盖。仅构建插件目录而不装全局顶层入口时，可用 `build-antigravity --output <目录>`。

### 方式二：构建分发 ZIP 包手动导入（仅插件包 · 单入口兜底）

在项目根目录下运行：

```bash
npm run build:antigravity
```

构建产物位于：
- `dist/antigravity/studymate/`（完整插件解压目录）
- `dist/antigravity/studymate-antigravity.zip`（分发安装包）

通过 Antigravity IDE 的插件管理器选择导入该 ZIP 即可。

> **与方式一的关键区别**：`studymate-antigravity.zip` 仅包含插件包本身（5 个后台子代理、12 个内部 Skill、`rules/AGENTS.md`、模板与 schema），**不包含**安装到全局 `~/.gemini/config/skills/` 的 `liangsheng-learning` / `liangsheng-tutor` 双顶层入口。仅导入 ZIP 时，`rules/AGENTS.md` 会自动回退到插件内置的 `learning-system` 单入口承接学习请求；如需完整的物理双窗分流、讲师人格挂载与专场带学流程，请使用方式一 `node bin/studymate.mjs build-antigravity --install`。

### 依赖环境准备

**什么都不用装**：这个插件只有技能、schema、工作区数据骨架与文档，没有引擎脚本，也没有原生工具
（Python 引擎随 #83 退役）。校验按技能里的自查清单逐项核对；要一份能离线看的，在 `run_command`
里跑本地 CLI `studymate export`（或 `node bin/studymate.mjs export`；禁止使用 `npx -y @yunmiao/studymate@latest`）——那条命令要 Node 与一份 React
（`npm i -g react react-dom`，或设 `STUDYMATE_REACT_DIR`）。

---

## 3. 使用说明与学习流程

### 1. 意图自动激活与双入口分流
得益于内置的 `rules/AGENTS.md` 双入口分流规则，对话会按上下文自动路由：
- **教务总控入口（`liangsheng-learning`）**：提出*“开启凉笙学习”*、*“我想学计算机网络”*、*“帮我备考...”*、*“做复盘导图”*、*“同步进度 / 上传进度”*，或带着 `handoffs/*-handoff.md` / `*-checkpoint.md` 回窗请求归档与入账时激活；
- **专场授课入口（`liangsheng-tutor`）**：显式调用 `/liangsheng-tutor`、传入 `handoffs/dispatch-*.md` 派单卡，或新窗带着 `handoffs/*-checkpoint.md` 请求“按断点续学 / 继续上课”（且语义不含归档/同步）时**仅激活专场讲师**，绝不拉回总控建课流；
- **非学习边界**：日常写代码、修 Bug、代码审查或普通开发请求**绝不会误打扰**。

### 2. 交互式开课盘问（`ask_question`）
总控会调用 Antigravity 原生的交互式卡片逐步确认核心信息：
1. **现实目标与期望深度**：了解 / 能独立做项目 (Recommended) / 精通。
2. **前置知识自评**：核心数学/编程前置能力核验。
3. **主线项目选择**：给出 3 个以上有明确差异的实践项目供学生挑选。
4. **实操实验载体**：按项目性质选定 Jupyter Notebook、源码与测试或命令行等。

整个过程一次一个决策，收到回答直接向下推进，不反复发送“是否开始”等冗余确认。

### 3. 多智能体协同推进与切窗派单
- **并发调度**：资料收集就绪后，总控通过 `invoke_subagent` 数组同时并发派发 `image-scout`（采图建池）与 `curriculum-designer`（设计大纲 DAG）。
- **书面讲义润色与串行出题**：总控派 `learning-coach` 时仅注入书面口吻提示 `written_tone_hint`（严守严谨教科书语体、不传递私人小传 `persona_file`），撰写完成后由 `practice-evaluator` 配套四层题库与 Lab 任务包。
- **切窗派单**：备课门禁自查与 `studymate export` 完成后，总控在 `<subject_path>/handoffs/dispatch-*.md` 签发派单卡，并在回复中给出新窗启动口令 `/liangsheng-tutor`。

### 4. 专场互动带学与伴读资料交付
- **专场互动带学（主交互体验）**：新开窗口通过 `/liangsheng-tutor` 读入 `dispatch-*.md`，按学科挂载 `.learning/personas/` 绑定讲师人格，严格执行 6 关硬规范（开课确认 → 滚雪球抽测 → LearnLM 单点推进 → 三段式强反馈与定性熔断 → `generative_ui` / Mermaid / `generate_image` 多模态可视化 → `handoffs/` 沙箱交接）。
- **离线课本与打印配套**：总控同时附带离线阅读主页链接（`<LEARN_WORKSPACE>/export/index.html`）与新窗派单卡（`handoffs/dispatch-*.md`），方便课前预习或课后打开「📄 试卷留白模式」打印练题。
- **伴学 Artifact**：交互微件（≤ 450px `<agent-embed>` 或独立 Artifact）与概念配图均写入 `<appDataDir>/brain/<conversation-id>/`，不污染学习工作区。

### 5. 局部答疑与打扰控制（`local-qa`）
Antigravity 侧不含 DSH 内嵌阅读端或独立 QA 面板；无论在预习离线网页还是专场授课中遇到疑问，直接在**当前所在学习窗口**引用看不懂的段落、公式或截图提问（如 *“这里没懂”*）。智能体会在 200 字内就地澄清边界、**不写误解记录**也不中断主线节奏；完整课堂测验诊断与双轨错题本（`misconceptions.yaml` + `reference/错题本.md`）由专场讲师写入 `handoffs/*-handoff.md` 后交回教务总控窗统一归档。

### 6. 离线导出（课完默认导一份）

这一侧没有 DSH 的阅读端，**学生的阅读体验就是导出**（[ADR-0003](../../docs/adr/0003-阅读端只嵌DSH.md)）。
所以流程约定：**一课做完（内容与题库都校验通过）就导一份**，建议始终显式传入 `--workspace`（避免本机同时装有 DSH 时误读 `~/.dsh/studymate-config.yaml`）：

```sh
studymate export --workspace "<LEARN_WORKSPACE>"
```

未显式传 `--workspace` 时按 `$LIANGSHENG_STUDY_WORKSPACE` → `$STUDYMATE_WORKSPACE` → `$LEARN_WORKSPACE` → `~/.dsh/studymate-config.yaml` → 当前目录 → `~/StudyMate` 顺序定位。产物落在 `<学习工作区>/export/`：

- `index.html`：双击就能离线看（也可以在浏览器里用 `file://` 打开）。样式、公式、图片、题目都在这个目录里，
  **不联网、不需要 DSH**——页面跑的就是 DSH 阅读端那一份渲染代码，内建 **「📄 试卷留白模式」** 供打印复习；
- 想只导一门科目：`--workspace "<LEARN_WORKSPACE>" --subject <slug>`；想换落点：`--out <目录>`；技能里要产物清单：`--json`；
- 每日复盘思维导图用 `studymate summary-map "<输入.json>" "<subject_path>/reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg"` 生成 `2048×1180` 矢量 `.svg`（向下兼容根目录历史旧导图）。

导出需要一份 React（离线页面要它才能渲染）：`npm i -g react react-dom`，或把
`STUDYMATE_REACT_DIR` 指到装着 react 的目录。缺了会明确告诉你装什么，不会产出一份打不开的页面。

---

## 4. 工作区与隔离暂存机制

- **默认学习工作区**：默认定位 `~/StudyMate`，所有生成的科目、大纲路线图、课件、做题记录与跨科目共享记忆均保存在此处。可通过环境变量 `LIANGSHENG_STUDY_WORKSPACE`、`STUDYMATE_WORKSPACE` 或 `LEARN_WORKSPACE` 覆盖。
- **单机环境表与多学科人格资产**：`<工作区>/.learning/local-env.yaml`（列入 `.gitignore`、各设备独立维护不进 Git）隔离保存本机 CLI、编译器与 React 路径；`<工作区>/.learning/personas/registry.yaml` 与对应人物设定卡实现多学科讲师人格绑定，未配置时自动降级默认私教口吻。
- **派单与交接沙箱**：`<subject_path>/handoffs/` 脱离离线导出与主体科目读盘扫描面，集中存放派单卡（`dispatch-*.md`）、中途断点（`*-checkpoint.md`）与通关交接终稿（`*-handoff.md`）；全部入账后由总控归档至 `handoffs/archive/`。
- **角色级隔离暂存**：`resource-scout`、`curriculum-designer`、`practice-evaluator` 产物统一写入 `<subject_path>/.stage/<角色名>-<节点id或slug>/deliver/<相对路径>` 并附 `handoff.json`，`image-scout` 与 `learning-coach` 写盘即交付，严格隔离中间产物，杜绝并发冲突。

---

## 5. 常见问题排查

- **安装后技能未加载**：确认插件已正确部署在 `~/.gemini/config/plugins/studymate` 且双顶层入口已部署在 `~/.gemini/config/skills/liangsheng-learning/SKILL.md` 与 `~/.gemini/config/skills/liangsheng-tutor/SKILL.md`，重启 Antigravity IDE 即可重新扫描并注册所有 12 个 Skill、5 个 Agent 与双顶层入口（工作区多学科讲师人物卡位于 `<工作区>/.learning/personas/`，派单与交接沙箱位于 `<subject_path>/handoffs/`）。
- **看不到课件页**：阅读端只嵌在 DSH 里；Antigravity 侧的学生阅读体验靠**导出**——课完跑一次本地 CLI `studymate export --workspace "<LEARN_WORKSPACE>"`（禁止使用 `npx -y @yunmiao/studymate@latest`），产物在 `<工作区>/export/`，`file://` 打开即可（样式、公式、图片、题目都在里面）。
- **子代理运行报错**：走 `.stage/.../deliver/` 的交付先按 `deliver/` 清单自查（manifest 与文件一一对应、角色与节点对得上、路径不越界），再按对应领域的自查清单核对（大纲按 schema、图片库按七列索引、课件按内容格式与锚点）；任一阻断项未过都不合盘并打回重试。

---

## 6. 开发者维护与测试

修改插件或适配逻辑后，先跑 `npm run test:antigravity`（Antigravity 专用回归：ZIP 导出、Agent 准则、12 技能 frontmatter 校验），再跑门禁。

门禁是哪条、静态层与全量回归什么关系，见 [CONTRIBUTING.md §本地验证](../../CONTRIBUTING.md#本地验证)与[测试说明](../../scripts/tests/README.md)。
