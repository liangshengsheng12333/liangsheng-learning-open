# 凉笙学习 × StudyMate · Antigravity 融合插件

`liangsheng-learning` v3.1（StudyMate × Good-Learning 双窗大师教学引擎版）的 Google Antigravity 原生多智能体插件包，默认个人学习库为 `~/StudyMate`。采用**教务总控与专场授课物理分窗**架构，使课程编排、讲义生成、一对一带学与跨设备同步各司其职、互不撑爆上下文。

包含：
- **双顶层入口 Skill**（随 `--install` 自动部署至全局 `skills/`）：
  - `liangsheng-learning`（教务总控）：负责图解快闪、口令驱动多设备同步、方向探索、建课盘问、5 子代理编委调度（含书面治学口吻注入）、切窗签发派单、回收 `handoffs/` 先验后档原子归档（含双轨错题本、思维模型 SVG 清洗、2048×1180 复盘导图、离线网页刷新）
  - `liangsheng-tutor`（全学科通用单模块带学讲师）：1 窗 = 1 课或 1 小切片，挂载工作区 `.learning/personas/` Tier 1 运行时人格卡，基于 `references/teaching-playbook.md` 大师教学剧本执行先讲懂再追问、互动三分级、双档两轮补救与现代多模态可视化（`generative_ui` 步进微件 / Mermaid / 配图），仅向 `<subject_path>/handoffs/` 落盘交接终稿或断点稿
- **5 个专属子代理**（位于 `agents/`）：资料收集、采图、课程设计、课件讲解、出题与评估
- **底层总控协议与规范**（位于 `skills/`）：`learning-system`、`record-keeping`、`lesson-design`、`layered-practice`、`evidence-check`、`local-qa`、`learning-discovery` 等 12 项技能
- **工作区数据与全学科演练场骨架**（位于 `templates/`：含 `MEMORY.yaml`、`KNOWLEDGE_LIST.md`、`PLAN.md`、`ERROR_BOOK.md`、`lab/`、`lab-archetypes/`），配合 `<ENGINE_ROOT>/lib/client.js` 离线 KaTeX 阅读端与试卷留白打印模式；跨设备同步通过工作区 `.learning/local-env.yaml` 隔离单机环境路径、通过 `<subject_path>/handoffs/` 接力断点与终稿
- **Agent 交接与结构契约**（位于 `schemas/`）与本地命令行能力（`studymate export`、`studymate summary-map`、`studymate sanitize-svg`、`studymate handoff-check`、`studymate handoff-apply`）
- **双入口意图分流规则**（位于 `rules/`）
