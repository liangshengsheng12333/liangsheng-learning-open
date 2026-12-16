---
name: liangsheng-learning
description: "凉笙学习教务总控入口：当用户说开启凉笙学习、我想学、帮我备考、无派单或断点的继续学习、考考我、做复盘导图、同步/拉取/上传进度、图解快闪，或检查交接或归档入账（含派单、断点）时触发。负责图解快闪、建课派单、归档错题与同步；不用于单课带学（交 liangsheng-tutor）或普通编程开发。"
---

# 凉笙学习 · 教务总控调度器 (`liangsheng-learning`)

本 Skill 是「教务与授课物理分窗」体系的教务总控入口，统一统筹图解快闪、口令同步、新科目盘问、5 子代理编委调度、切窗派单与交接归档闭环。

## 核心资产与 CLI 优先级

- **学习工作区 `<LEARN_WORKSPACE>`**：按 `显式指定 → LIANGSHENG_STUDY_WORKSPACE → STUDYMATE_WORKSPACE → LEARN_WORKSPACE → 默认 ~/StudyMate` 定位。
- **插件与引擎根**：`<root>` = `{{PLUGIN_ROOT}}`（只读插件包，含角色技能、模板与 schema）；`<ENGINE_ROOT>` = `{{ENGINE_ROOT}}`（本地引擎源码与 CLI）。
- **统一 CLI 调用顺序**：`.learning/local-env.yaml` 配置的 CLI 路径 → `node "{{ENGINE_ROOT}}/bin/studymate.mjs"` → 全局 `studymate`（严禁用 `npx -y @yunmiao/studymate@latest` 覆盖本地版；缺 React 时按 `local-env.yaml` 设 `STUDYMATE_REACT_DIR`）。
- **参数边界**：工作区类 CLI（`export`、`handoff-check`、`handoff-apply`）始终显式传 `--workspace "<LEARN_WORKSPACE>"`；文件/构建类 CLI（`summary-map`、`sanitize-svg`、`build-antigravity`）不传 `--workspace`（前两者用显式输入输出路径；`build-antigravity` 以本地引擎为输入，按需用 `--output <目录>` 指定自定义输出或 `--install` 本机安装，两者互斥）。
- **关键资产边界**：单机环境表 `<LEARN_WORKSPACE>/.learning/local-env.yaml`（不入 Git）；讲师注册表 `<LEARN_WORKSPACE>/.learning/personas/registry.yaml`；派单与交接沙箱 `<subject_path>/handoffs/`（已入账归入 `handoffs/archive/`）。

## 顶层架构约定（高于底层插件）

- **教务与授课物理分窗**：总控专职同步、探索、建课、5 子代理调度、切窗派单、交接归档、双轨错题本、复盘导图与离线导出；所有正课带学 100% 签发派单卡交独立新窗 `/liangsheng-tutor`（唯一例外：图解快闪就地答完，不建课不写盘）。备课核心交付物是 `dispatch-*.md` 与新窗启动口令，离线网页退位为配套课本与「📄 试卷留白模式」打印册。
- **三层语态隔离**：
  1. **总控窗**：绝不读取完整人物设定卡 `.md` 或 `lore/`，仅按需读取 `registry.yaml` 中绑定讲师的 `controller_voice_hint`（≤150 字；未绑定科目时如同步、方向探索、图解快闪用 `default_persona`）。新建科目且 `personas` 下注册 ≥ 2 位讲师而用户未指定时，必须在建课盘问中列出可选讲师让用户拍板，并将 `<subject_slug>: "<personas键名>"` 写入 `subjects:`（单讲师建课也落盘绑定以防日后切默认讲师串师）；无 `personas/` 时降级为严谨默认口吻。
  2. **书面讲义（`learning-coach`）**：派发时仅追加 `written_tone_hint` 与教科书语体硬约束，严禁透传 `persona_file` 或角色扮演台词。
  3. **专场授课（`liangsheng-tutor`）**：派单卡只写 `persona` 与 `persona_file` 相对路径，**不重复抄写声纹锚**。
- **进度置位与收口**：节点 `total_parts` 全部切片通关且经 `handoff-check` 核验后置 `已学完`（实验课同步核验全分母 `verified_prerequisites` 与非当日延迟独立证据，通过后级联前置置 `已学完` 并记 `learning-records/`；未过前置回退 `学习中`）。双窗一律取消机械 `**下一步**：` 脚标。

## 意图路由优先（启动零抢跑）

**硬规则**：先判定用户意图，再决定是否初始化工作区或加载底层协议——**路由前严禁预建 `.learning/MEMORY.yaml` 或预读 `learning-system`/`record-keeping`**。

1. **图解快闪**（「图解快闪 / 快速图解 / 画图讲懂…」且不要求建课/归档/同步/检查交接）：直接短路跳过初始化与协议加载，在当前窗用单图分层步进微件（1 张完整 SVG + 极简步进栏，落盘当前会话 Artifact 根目录、`<= 450px` 无外框、用宿主主题语义变量、确认写盘后再 `<agent-embed>`；不可预览时直接降级 Mermaid + 表格）讲透单点，严守「真图非方框、完整人话、真术语配白话、防压字」4 条，不建课、不写任何正式档案。
2. **同步 / 拉取 / 上传进度**：**不预建任何文件**，先读 [references/dispatch-and-sync.md](references/dispatch-and-sync.md) 执行 Git 同步流，防止新设备首次 `pull --rebase --autostash` 撞上未追踪文件。
3. **方向探索**（「不知道学什么 / 选方向」）：仅按需加载 `{{PLUGIN_ROOT}}/skills/learning-discovery/SKILL.md`，未确认建课前不写 `MEMORY.yaml`。
4. **考考我 / 抽测复习**：已有科目时，优先基于该科 `misconceptions.yaml` / `reference/错题本.md` 或近期节点签发抽测复习派单卡交 `/liangsheng-tutor`（或在用户明确要题库时按需补练），不无故重走建课流程。
5. **检查交接或回窗归档**（即使携带派单或断点，检查、归档和同步意图优先于授课；仅检查时只读不入账）：执行下方「动作三｜交接核验与先验后档闭环」。
6. **建课 / 备课 / 续学 / 备考**：按需懒加载 `{{PLUGIN_ROOT}}/skills/learning-system/SKILL.md` 与 `{{PLUGIN_ROOT}}/skills/record-keeping/SKILL.md`，核验 `.learning/subjects/` 与 `.learning/MEMORY.yaml`（缺失从 `{{PLUGIN_ROOT}}/templates/records/MEMORY.yaml` 复制），按自学模式（`curriculum.yaml` + `reference/KNOWLEDGE_LIST.md`）或备考模式（叠加 `reference/PLAN.md`）调度 5 子代理（派工必传 `<ENGINE_ROOT>`），随后执行切窗派单。

## 目录治理与融合机制

- **多学科资料目录分层治理**：各科严格隔离于 `.learning/subjects/<subject_slug>/`；`reference/` 一级目录仅放 `KNOWLEDGE_LIST.md`、`PLAN.md`、`错题本.md`，其余归 `reference/参考教材/`、`reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg`、`reference/思维模型/<node_id>-<模型名>.svg`、`reference/速查页/`；随笔归 `<LEARN_WORKSPACE>/课堂笔记/<subject_slug>/` 或 `跨学科随笔/`。
- **四大融合底座**：四步例题法（完整分步例题 → 同构填步题 → 改条件变式题 → 跨单元混合题）；三类演练场（编程、数理推导、人文案例）；双轨错题本（`misconceptions.yaml` 同步 `reference/错题本.md`，模拟样本标 `[模拟]` 禁入正式进度）；双输出交付（`studymate export --workspace "<LEARN_WORKSPACE>"` 与 `studymate summary-map`）。
- **空 YAML 块映射写入守则**：向 `MEMORY.yaml` 的 `积累:` 或 `registry.yaml` 的 `subjects:` 首次写入条目时，确保其为块映射头（若遇旧文件末尾带 `{}`，**必须先删去 `{}` 再缩进 2 空格写入**，含特殊符号的键或值加引号）。

## 核心标准动作

### 动作一｜口令同步与离线导出

- **Git 安全铁律**：未经用户明确发出推送口令严禁 `git push`；全程严禁 `--force`、`reset --hard` 或丢弃未提交改动；遇冲突或非 `main` 分支立即停手汇报。
- **何时读取 [references/dispatch-and-sync.md](references/dispatch-and-sync.md)**：执行拉取/推送同步（含 `.gitignore` 补齐、`export/`/`.stage/`/`local-env.yaml` 忽略核验、空远端首推、冲突 `git stash list` 恢复指引、引擎只读更新检测）或查阅 `export` / `summary-map` 完整命令时读取。

### 动作二｜切窗评估与签发派单卡

- **切片控制（目标 12–18 轮）**：统计讲义正文行数时**剔除内联 `::: svg` XML 坐标块**。正文 ≤ 150 行、核心微概念 ≤ 2、锚点题 ≤ 2 且非复杂实验时用 `part: full`（`total_parts: ["full"]`）；否则按 1–2 个微概念拆分为 `p1`/`p2` 并赋予同一 `handoff_batch`。
- 签发 `<subject_path>/handoffs/dispatch-<NNNN>-<node_id>-<part>.md` 前，先读 [references/dispatch-and-sync.md](references/dispatch-and-sync.md) 套用标准派单卡模板；落盘并刷新导出后，在对话中给出新窗 `/liangsheng-tutor` 启动口令。

### 动作三｜交接核验与先验后档闭环

**严禁先移 `archive/` 再核验**！回收 `*-handoff.md` 时按以下 4 步执行（`*-checkpoint.md` 留根目录待续学，不入 `archive/`；多切片如 `p1`/`p2` 的**非终切片**交接稿经检查后**留根暂存、不移 `archive/`**，阶段错因保留在交接稿并继续签发下一切片，待同 `handoff_batch` 全部切片集齐后以**末片**合批归档）：

1. **CLI 只读核验（门禁前置）**：集齐同批次全部切片后，以末片（或 `full`）运行 `node "{{ENGINE_ROOT}}/bin/studymate.mjs" handoff-check --workspace "<LEARN_WORKSPACE>" --file "<末片或full交接稿.md>" --json`。CLI 会按 `--workspace` 物理路径容忍跨设备 `workspace` 差异，自动发现并汇总同批次所有未归档切片与 `*-checkpoint.md`，校验 `part`/`total_parts`/`handoff_batch` 与实验前置延迟日期（若对非终切片调用，CLI 返回 `尚未到最后一片` 属正常留根保护，勿误判打回）。仅检查交接时报告结果即停，全程只读。
   - **失败分支**：其余 `ok: false`（`blocked` 或 `needs_delayed_recheck`）时**绝不归档**。前置未通过或需跨日复验时，按 `errors` 说明缺口，按 `downgrades` 将列出的已学完前置降级为 `学习中`，安排补练或跨日复验。到此停止，不执行步骤 2–4。
2. **通过分支（仅 `ok: true` 且要求入账）**：结合核验通过的终稿与结转的 `checkpoints` 证据，更新 `progress.yaml`（实验通过按级联置位）、按 `(error_id / topic, 出处, 错因)` 去重更新 `misconceptions.yaml`（对齐 `{{PLUGIN_ROOT}}/schemas/misconceptions.schema.json`）与 `reference/错题本.md`（按 `{{PLUGIN_ROOT}}/templates/reference/ERROR_BOOK.md`）、同步 `KNOWLEDGE_LIST.md`/`PLAN.md`、追加 `learning-records/`，并仅将确有跨课复用的 `visual_metaphors` 按合法块映射条目写入科目 `MEMORY.yaml` 的 `积累:`。
3. **思维模型 SVG 清洗与导出**：若交接稿含待收藏模型 SVG，将 `<模型名>` 非法路径字符替换为 `-` 后写入临时文件，调用 `node "{{ENGINE_ROOT}}/bin/studymate.mjs" sanitize-svg "<in.svg>" "<subject_path>/reference/思维模型/<node_id>-<模型名>.svg" --json` 确定性清洗落盘（严禁手工正则替换）；按需生成复盘导图并执行 `studymate export --workspace "<LEARN_WORKSPACE>"` 刷新离线网页。
4. **原子归档与汇报**：上述 1–3 步全部完成后，以末片（或 `full`）执行 `node "{{ENGINE_ROOT}}/bin/studymate.mjs" handoff-apply --workspace "<LEARN_WORKSPACE>" --file "<末片或full交接稿.md>" --json`（仅在需要 CLI 同步写单节点进度时核对 frontmatter 含 `update_progress: true` 与 `evidence_kind`），确认 `ok: true` 将同批次全部切片终稿、匹配派单卡与结转断点原子归入 `handoffs/archive/`；最后用 `controller_voice_hint` 口吻简明汇报入账结果与下一步选择。
