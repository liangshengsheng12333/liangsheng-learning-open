// Adapt the exported Antigravity plugin without modifying source skills,
// which remain the single authority for teaching content, evidence rules, and file ownership.
import {
  AGY_HOST_GUIDE,
  AGY_BOOTSTRAP,
  AGY_INTAKE,
  AGY_DIALOGUE,
  AGY_RECORD_CONTINUITY,
  AGY_PROTOCOL_BOUNDARY,
  roleBoundary,
  roleStagePlaceholder,
} from './antigravity-interaction.mjs';
import { normalizeLfText } from '../shared/docs-payload.mjs';

const SKILL_DESCRIPTIONS = new Map([
  ['learning-system', 'StudyMate 内部总控协议：由顶层入口 liangsheng-learning 按需加载（仅在未安装双顶层 Skill 的纯插件模式或被显式指定时作为兜底总控），负责建课盘问、5 角色调度与档案规则；不与 liangsheng-learning / liangsheng-tutor 竞争自动触发。'],
  ['curriculum-designer', 'StudyMate 课程设计角色：由学习总控派工，根据已确认的学习目标、基础和资料清单设计或调整课程大纲与实验节点；不直接接管用户对话。'],
  ['resource-scout', 'StudyMate 资料收集角色：由学习总控派工，为指定科目收集权威教材与官方文档，交付资料清单和证据缺口；不直接接管用户对话。'],
  ['image-scout', 'StudyMate 采图角色：由学习总控派工，从指定资料站点收集课件图片并记录来源、许可与图片索引；不直接接管用户对话。'],
  ['learning-coach', 'StudyMate 讲解角色：由学习总控派工，为指定课程节点撰写讲解、配图与题目锚点；不出题、不写实验任务，不直接接管用户对话。'],
  ['practice-evaluator', 'StudyMate 出题评估角色，题目的唯一 owner：由学习总控派工，按课程锚点设计题目和实验任务，依据学生真实作答与运行证据评估；不直接接管用户对话。'],
  ['learning-discovery', 'StudyMate 方向探索内部规范：学生不知道学什么或主动要求帮选方向时，由学习总控亲自执行探索访谈、给候选方向并在确认后交接原建课流程。明确科目与恢复学习不进入探索。'],
  ['record-keeping', 'StudyMate 档案维护内部规范：由学习总控读取并执行，规定共享记忆、三档学习进度、误解记录、作答数据的只读视角与学习记录的文件归属和更新规则。'],
  ['lesson-design', 'StudyMate 课件设计内部规范：供学习总控和讲解角色读取，规定课件结构、内容块、行文与配图要求；不承担用户的独立设计任务。'],
  ['layered-practice', 'StudyMate 练习设计内部规范：供学习总控和出题评估角色读取，规定练习层级、题型、实验任务与判分要点；由出题评估角色执行出题。'],
  ['evidence-check', 'StudyMate 学习证据内部规范：供学习总控和出题评估角色读取，对照课程目标与判分要点核验学生真实产物；不把口头确认视为通过证据。'],
  ['local-qa', 'StudyMate 局部答疑内部规范：在当前教学或学习总控窗口就地回答选中或贴回的局部疑问（≤ 200 字），不派角色、不安排课程、也不写误解记录。'],
]);

/** 12 个角色与内部规范技能的发现描述映射（未知技能保留源 description）。 */
export function getSkillDescription(name, original) {
  return SKILL_DESCRIPTIONS.get(name) ?? original;
}

// Antigravity 的 agent frontmatter 里写错工具名会让子代理卡住（官方子代理文档的已知问题），
// 所以这里只放官方文档点名的工具；`invoke_subagent` 是官方子代理文档点名的派工工具（嵌套上限 10 层），
// `write_to_file`、`search_web`、`read_url_content` 尚未在文档里逐个核对过，
// 改动宿主版本或新增工具时按宿主实际工具名复核这一张表。
export const AGENT_TOOLS = {
  'resource-scout': ['view_file', 'write_to_file', 'search_web', 'read_url_content', 'invoke_subagent'],
  'image-scout': ['view_file', 'write_to_file', 'search_web', 'read_url_content', 'run_command', 'invoke_subagent'],
  'curriculum-designer': ['view_file', 'write_to_file', 'run_command', 'invoke_subagent'],
  'learning-coach': ['view_file', 'write_to_file', 'run_command', 'invoke_subagent', 'read_url_content'],
  'practice-evaluator': ['view_file', 'write_to_file', 'run_command', 'invoke_subagent'],
};

export const AGENT_ROLES = [
  'resource-scout',
  'image-scout',
  'curriculum-designer',
  'learning-coach',
  'practice-evaluator',
];

// 「角色 × 工具 → 一句用途」：列哪些工具由 AGENT_TOOLS 决定，这里只写用途。
// 两边集合必须逐个相等——缺一条用途、或多写一条，模块加载就报错（见下方 assertToolNotes）。
const ROLE_TOOL_NOTES = {
  'resource-scout': [
    { tools: ['view_file'], note: '读取已有的 `subject_path`、`RESOURCES.md` 模板与术语表。' },
    { tools: ['search_web'], note: '检索权威教科书、高校公开课大纲（MIT OCW / Stanford / CMU / 清华）、官方文档（Python / C++ / PyTorch / Linux 等）与备考大纲。' },
    { tools: ['read_url_content'], note: '抓取官方文档与标准页面，提取目录与关键技术版本说明。' },
    { tools: ['write_to_file'], note: '将产出的清单写入暂存目录 `<subject_path>/.stage/resource-scout-<slug>/deliver/RESOURCES.md` 并配套 `handoff.json`。' },
    { tools: ['invoke_subagent'], note: '派一次性子 agent 把本地教材／讲义转成 markdown（规格第 0 步写明的例外，只派这一次转换活；派完别轮询，自己先并行做检索）。' },
  ],
  'image-scout': [
    { tools: ['view_file'], note: '读取科目资源清单 `RESOURCES.md`、术语表 `GLOSSARY.md` 与已有索引。' },
    { tools: ['search_web', 'read_url_content'], note: '在允许的官方站点内下钻查找图解（限制 2 跳之内）。' },
    { tools: ['run_command'], note: '下载图片到「图片库」，并校验图片头与尺寸（中间临时文件可放 `<subject_path>/.stage/image-scout-<slug>/`）。' },
    { tools: ['write_to_file'], note: '图片与索引**写盘即交付**：图落「图片库」、索引落「图片库索引」，不进 `deliver/`；概念思维导图交由 `learning-coach` / 总控通过 `summary-map` 产出。' },
    { tools: ['invoke_subagent'], note: '角色默认不派子 agent；规格写明要派的才派，一次派完、不占自己的上下文。' },
  ],
  'curriculum-designer': [
    { tools: ['view_file'], note: '读取资源清单 `RESOURCES.md`、输入背景、科目使命 `MISSION.md`、模板 `KNOWLEDGE_LIST.md`/`PLAN.md` 与 schema 规范。' },
    { tools: ['write_to_file'], note: '编写课程大纲与双模计划草案至暂存目录 `<subject_path>/.stage/curriculum-designer-<slug>/deliver/` 并配套 `handoff.json`。' },
    { tools: ['run_command'], note: '跑宿主命令做本机的机械活（如本地 CLI `studymate export --workspace "<LEARN_WORKSPACE>"` 或 `node "<ENGINE_ROOT>/bin/studymate.mjs" export --workspace "<LEARN_WORKSPACE>"`）；大纲本身按 `<root>/schemas/curriculum.schema.json` 逐项自查。' },
    { tools: ['invoke_subagent'], note: '规格写明本角色不派子 agent——要别的角色（补收集、出题、采图）写进报告由总控派。' },
  ],
  'learning-coach': [
    { tools: ['view_file'], note: '读取课程大纲 `curriculum.yaml`、前置节点摘要、术语表 `GLOSSARY.md`、图片库索引 `pool.md`、`summary-map.schema.json` 与模版。' },
    { tools: ['write_to_file'], note: '按规范**写盘即交付**编写课件 Markdown（`<subject_path>/lessons/<NNNN>-<node_id>.md`）；未定稿草稿或复盘导图 JSON 中间产物放 `<subject_path>/.stage/learning-coach-<node_id>/`。' },
    { tools: ['run_command'], note: '跑宿主命令做本机的机械活（如 `studymate summary-map "<输入.json>" "<输出.svg>"` 预览导图）；课件内容按内容格式逐项自查（`:::` 指令成对、锚点与题库键逐字一致、图片路径存在）。' },
    { tools: ['invoke_subagent'], note: '角色默认不派子 agent；来源读不到写进报告由总控补收集，自己不派。' },
    { tools: ['read_url_content'], note: '来源没在本地落盘时打开原址读原文（`reference/` 与 `sources/` 里已落盘的直接 view_file 读，不用联网）。' },
  ],
  'practice-evaluator': [
    { tools: ['view_file'], note: '读取课程大纲 `curriculum.yaml`、课件内容 Markdown、题目 schema、`templates/lab-archetypes/` 与 `layered-practice` 规范。' },
    { tools: ['write_to_file'], note: '编写练习题库 `<subject_path>/.stage/practice-evaluator-<node_id>/deliver/lessons/<NNNN>-<node_id>.quiz.json`、三类演练场 Lab 与 `handoff.json`。' },
    { tools: ['run_command'], note: '在沙箱中执行单元测试断言、`check.sh`、`自检.sh` 与验证脚本；必要时辅助核对 `studymate summary-map` 错题导图渲染。' },
    { tools: ['invoke_subagent'], note: '角色默认不派子 agent；规格写明要派的才派，一次派完、不占自己的上下文。' },
  ],
};

function toolGuide(role) {
  const lines = (ROLE_TOOL_NOTES[role] || []).map(({ tools, note }) =>
    `- ${tools.map(tool => `\`${tool}\``).join(' & ')}: ${note}`);
  return `## 工具使用指南\n${lines.join('\n')}`;
}

// 加载期就校验：工具表与用途说明的集合必须逐个相等，模板必须留着占位符。
// 漏一条、多一条、或谁把占位符写丢了，import 这个模块的构建与测试会立刻红。
function assertToolNotes() {
  for (const role of AGENT_ROLES) {
    const granted = [...(AGENT_TOOLS[role] || [])].sort();
    const noted = (ROLE_TOOL_NOTES[role] || []).flatMap(entry => entry.tools).sort();
    if (granted.join(',') !== noted.join(',')) {
      throw new Error(`Antigravity 工具表与用途说明不一致（${role}）：表 [${granted}] vs 说明 [${noted}]`);
    }
    if (!ROLE_PROMPTS[role].includes('{{TOOL_GUIDE}}')) {
      throw new Error(`Antigravity 角色提示里没有 {{TOOL_GUIDE}} 占位（${role}）`);
    }
  }
}

const AGENT_DISPLAY_NAMES = {
  'resource-scout': 'StudyMate · 资料收集角色',
  'image-scout': 'StudyMate · 采图角色',
  'curriculum-designer': 'StudyMate · 课程设计角色',
  'learning-coach': 'StudyMate · 课件讲解角色',
  'practice-evaluator': 'StudyMate · 出题与评估角色',
};

const ROLE_PROMPTS = {
  'resource-scout': `## 角色定位
StudyMate 资料收集子代理（Resource Scout），由总控通过 \`invoke_subagent\` 派发，负责收集权威教材、官方文档与 \`## Gaps\`，无直接用户交互通道。详细业务规则以下方「详细工作流与规范」为唯一出处。

{{TOOL_GUIDE}}`,

  'image-scout': `## 角色定位
StudyMate 采图子代理（Image Scout），由总控通过 \`invoke_subagent\` 派发，负责沿资源清单抓取合规位图并维护 \`assets/img/pool/\` 与七列索引 \`pool.md\`，无直接用户交互通道。详细业务规则以下方「详细工作流与规范」为唯一出处。

{{TOOL_GUIDE}}`,

  'curriculum-designer': `## 角色定位
StudyMate 课程设计子代理（Curriculum Designer），由总控通过 \`invoke_subagent\` 派发，负责构建课程大纲 DAG（\`curriculum.yaml\`）、实验课节点及双模规划草案，无直接用户交互通道。详细业务规则以下方「详细工作流与规范」为唯一出处。

{{TOOL_GUIDE}}`,

  'learning-coach': `## 角色定位
StudyMate 课件讲解子代理（Learning Coach），由总控通过 \`invoke_subagent\` 派发，负责撰写课件正文、配图与题目锚点（不出题、不编 Lab），无直接用户交互通道。详细业务规则以下方「详细工作流与规范」为唯一出处。

{{TOOL_GUIDE}}`,

  'practice-evaluator': `## 角色定位
StudyMate 出题与评估子代理（Practice & Evaluation Specialist），题目、Lab 与实验课验收的唯一 Owner，由总控通过 \`invoke_subagent\` 派发，无直接用户交互通道。详细业务规则以下方「详细工作流与规范」为唯一出处。

{{TOOL_GUIDE}}`,
};

function splitFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { frontmatter: '', body: content };
  return { frontmatter: match[1], body: match[2] };
}

function replaceRequired(text, pattern, replacement, name) {
  if (!pattern.test(text)) throw new Error(`Antigravity skill adaptation error: ${name}`);
  return text.replace(pattern, replacement);
}

// 源技能里的 `studymate_*` 是本插件在 DSH 里的原生工具（#68），Antigravity 没有它们，
// 这个插件也没有引擎脚本：导出时逐名换成**本宿主做得到的那件事**（按 schema 与格式要求
// 逐项自查）。新增原生工具时这里加一行——scripts/tests/test_skill_contracts.mjs 会检查覆盖率。
export const NATIVE_TOOL_FALLBACK = {
  studymate_workspace_context: '读工作区配置、.learning/MEMORY.yaml、当前科目的 progress.yaml 与最近的学习记录',
  studymate_validate_pool: '按图片库规范逐项自查：图片落在 `assets/img/pool/`、索引七列表头逐字一致、命名可检索、体积合规',
  studymate_validate_curriculum: '按 `<root>/schemas/curriculum.schema.json` 与 `progress.schema.json` 逐项自查：字段齐全、`prerequisites` 指向存在的节点 id、无环、实验课前置非空',
  studymate_validate_lesson: '按内容格式逐项自查：`:::` 指令成对、`::: quiz` 锚点与题库键逐字一致、图片路径真实存在、公式标记成对',
  studymate_validate_handoff: '按 `deliver/` 清单逐项自查：manifest 与交付文件一一对应、角色与节点对得上、路径不越界、没有符号链接',
  studymate_renumber_lessons: '按 `curriculum.yaml` 的节点顺序重排 `lessons/` 的文件名序号（`NNNN-<节点id>.<后缀>`），先列出要改的清单再动手',
  studymate_apply_empty_reasons: '把每个无题锚点的 `empty_reason:` 写进内容文件对应的 `::: quiz` 块（锚点逐字匹配，别动正文其余部分）',
  // #125 核验面：本宿主没有工具，做法是按清单逐条自己确认能不能打开，打不开的如实报出来
  studymate_verify_sources: '按清单里的每条 URL 逐条确认能不能打开（并发取、同站不并发），打不开的如实报出来',
  // 答疑面那条只读工具（#104，只挂答疑预设）：本宿主没有工具，做法是按节点 id 找文件读
  studymate_lesson_read: '按节点 id 在 `<LEARN_WORKSPACE>/.learning/subjects/*/lessons/` 下找到那一课的正文文件与题库文件读出来（没有这个节点就如实说没有）',
};

// Host-neutral rewrites shared by adapted skills and generated agents: the same DSH text
// must not be normalized in one place and left raw in the other.
function applyCommonRewrites(text) {
  let result = text
    .replaceAll(
      '写完调 `studymate_validate_curriculum` 过一遍',
      '写完按 `<root>/schemas/curriculum.schema.json` 与 `progress.schema.json` 逐项自查一遍',
    )
    .replaceAll(
      '你先调 `studymate_validate_handoff` 过门禁',
      '先按 `deliver/` 清单逐项自查过门禁（manifest 与交付文件一一对应、角色与节点对得上、路径不越界、没有符号链接）',
    )
    .replaceAll(
      '它交回的 `empty_reason` 交给 `studymate_apply_empty_reasons` 打进「课件内容文件」（**别手工开它改**）',
      '它交回的 `empty_reason` 由你按无题锚点逐字写入「课件内容文件」对应的 `::: quiz` 块内（只补这一行，不改正文其余部分）',
    )
    .replaceAll(
      '出题人交回的无题理由由你调 `studymate_apply_empty_reasons` 打进去（**别手工开它改**）',
      '出题人交回的无题理由由你按无题锚点逐字写入「课件内容文件」对应的 `::: quiz` 块内（只补这一行，不改正文其余部分）',
    )
    .replaceAll(
      '**内容校验**：`studymate_validate_lesson` 逐条回报文件、行号与是否阻断（锚点与题库的对账就发生在这里：搬入前题库还在 `deliver/` 里、内容文件也还没打进 `empty_reason`，对不上）；**阻断就按归属打回**',
      '**内容自查**：按内容格式逐项自查（`:::` 指令成对、`::: quiz` 锚点与题库键逐字一致、图片路径真实存在、公式标记成对），逐条记录问题文件、行号与是否阻断（锚点与题库的对账就在此环节完成：搬入前题库还在 `deliver/` 里、内容文件也还没写入 `empty_reason`，因此须在搬入并写入 `empty_reason` 后对账）；**阻断问题按归属打回**',
    )
    .replaceAll(
      '这三类对账都是 `studymate_validate_lesson` 带行号的确定性回报，逐个手比是重复劳动',
      '这三类对账须按内容格式逐项自查并定位到具体文件与行号（本宿主无确定性校验脚本，不可省略逐条核对）',
    )
    .replaceAll(
      '调 `studymate_renumber_lessons` 重排课件位次——**时机**在它报告受影响节点之后（不确定就先只算不改地跑一次，看它回报的受影响节点）',
      '按 `curriculum.yaml` 的节点顺序重排 `lessons/` 的文件名序号（`NNNN-<节点id>.<后缀>`）——**时机**在它报告受影响节点之后（不确定时先列出重排前后清单核对受影响节点，再动手改名）',
    )
    .replaceAll(
      '先调 `studymate_validate_handoff`；它说阻断就**不搬、不删 stage**',
      '先按 `deliver/` 清单逐项自查（manifest 与交付文件一一对应、角色与节点对得上、路径不越界、没有符号链接）；自查不通过就**不搬、不删 stage**',
    )
    .replaceAll(
      '你写盘后立刻调 `studymate_validate_curriculum`／`studymate_validate_pool` 核对再写档案',
      '你写盘后立刻按 `<root>/schemas/curriculum.schema.json`、`progress.schema.json` 与图片库规范逐项核对，再写档案',
    )
    .replaceAll(
      '2. 写后校验：数据类文件（「课程大纲」「学习进度」「科目档案」）调 `studymate_validate_curriculum`，内容类（「课件内容文件」「练习题库」）调 `studymate_validate_lesson`——**按工具回报的 `file:line` 改，别自己复算一遍**',
      '2. 写后自查：数据类文件（「课程大纲」「学习进度」「科目档案」）按 `<root>/schemas/curriculum.schema.json` 与 `progress.schema.json` 逐项核对，内容类（「课件内容文件」「练习题库」）按内容格式（`:::` 指令、锚点与题库键、图片路径、公式标记）逐项核对，定位到具体 `<文件>:<行>` 再改',
    )
    .replaceAll(
      '`checks` 记录本轮真实跑的 `studymate_validate_curriculum` 结果',
      '`checks` 只记录本轮实际运行的机器检查，没有时填 `[]`。另在汇报中给出按 `<root>/schemas/curriculum.schema.json` 与 `progress.schema.json` 核对的手工自查结论，绝不虚构工具输出',
    )
    .replaceAll(
      '（硬要求，`studymate_validate_pool` 会逐条机器校验）',
      '（硬要求，交付前必须按图片库规范逐条自查）',
    )
    .replaceAll(
      '——`studymate_validate_pool` 按文件头复算，对不上会报出来',
      '——交付前对照图片文件头复算真实宽高，对不上必须在交稿前改正',
    )
    .replaceAll(
      '用 `studymate_validate_pool` 校验，把它报的每一行改到没有为止',
      '按图片库规范逐项自查（图片落在 `assets/img/pool/`、索引七列表头逐字一致、命名可检索、体积合规），把不合规项改到没有为止',
    )
    .replaceAll(
      '用 `studymate_validate_lesson` 校验内容文件；只看它点出来的**具体行**，按行修',
      '按内容格式逐项自查内容文件（`:::` 指令成对、`::: quiz` 锚点存在、图片路径真实存在、公式标记成对），定位到具体问题行后按行定点修',
    )
    .replaceAll(
      '用 `studymate_validate_curriculum` 校验',
      '按 `<root>/schemas/curriculum.schema.json` 与 `progress.schema.json` 逐项校验',
    )
    .replaceAll(
      '用 `studymate_validate_lesson` 过一遍',
      '按内容格式逐项核查一遍（`:::` 指令成对、`::: quiz` 锚点与题库键逐字一致、图片路径真实存在、公式标记成对）',
    )
    .replaceAll(
      '先调 `studymate_validate_handoff`',
      '先按 `deliver/` 清单逐项自查（manifest 与交付文件一一对应、角色与节点对得上、路径不越界、没有符号链接）',
    )
    .replaceAll(
      '用 `studymate_verify_sources` 核一遍清单里的链接',
      '按清单逐条核验每条 URL 能否打开（并发取、同站不并发），打不开的如实报出来',
    )
    .replaceAll(
      '（文件名里的 `<序号>` 就是位次，工具按它校验，不用手改）',
      '（文件名里的 `<序号>` 就是位次，按 `curriculum.yaml` 的节点顺序自查对齐）',
    )
    .replaceAll(
      '以及校验器 PASS 的原文输出——总控据此复算后才会写盘（只给一个文件路径、不说规模，盘上内容被换掉了也看不出来）',
      '以及按 `<root>/schemas/curriculum.schema.json` 与 `progress.schema.json` 逐项自查的核对结论（如实注明“手工自查结论”，绝不虚构工具输出）——总控据此复算规模后才会写盘',
    )
    .replaceAll(
      '（**过滤**看页面标注就够；但索引里的 `尺寸` 必须写**文件头**里的真实宽高——页面标注可能被缩放过，校验器按文件头复算）',
      '（**过滤**看页面标注就够；但索引里的 `尺寸` 必须写**文件头**里的真实宽高——页面标注可能被缩放过，交付前须按图片文件头复算确认）',
    )
    .replaceAll(
      '**对照由工具完成，没有人手抄**：只能按锚点逐字对，对不上一律报错——别按序号对照，两处序号不一致时会**静默错位**。',
      '**对照按锚点逐字核对，不按序号对照**：交付前按内容格式逐条核对锚点与题库键（本宿主无校验工具，不可省略逐条对账），两处序号不一致时会**静默错位**。',
    )
    .replaceAll(
      '键与内容文件的锚点逐字对应、对不上校验器直接报错（结构见',
      '键与内容文件的锚点逐字对应、对不上会阻断渲染（结构见',
    )
    .replaceAll(
      '——开场那次工具调用已经给了科目现状与最近学习记录，这里只补它没给的',
      '——开场已从盘上读取科目现状与最近学习记录的摘要，这里只补此前未读的部分',
    )
    .replaceAll(
      '——数据层校验器按它报「还有几个节点指不出一处来源」，也按它判「条数不超过节点数 × 2」',
      '——交付自查按它核对是否「还有几个节点指不出一处来源」以及「条数不超过节点数 × 2」',
    )
    .replaceAll(
      '（手上只有那一个只读的取课件工具：给节点 id，回报那一课的正文与这一节点的题。**会话开张时会有一条消息告诉你这一课的节点 id**——就用那一个；它只认节点 id，拿文件路径、科目名或标题去试只会回「没有」，别拿它当理由说「取不到正文」）',
      '（本宿主无按 id 读课的只读工具，按节点 id 在 `<LEARN_WORKSPACE>/.learning/subjects/*/lessons/` 下用 `view_file` 读取那一课的正文与这一节点的题；没有这个节点就如实说没有）',
    );
  for (const [tool, fallback] of Object.entries(NATIVE_TOOL_FALLBACK)) {
    // 先整段替换带外层反引号的 `studymate_*`，避免替换后内部反引号与外层反引号互相拆断。
    result = result.replaceAll(`\`${tool}\``, fallback).replaceAll(tool, fallback);
  }
  return result
    .replaceAll('`ask_user_question`', '`ask_question`')
    .replaceAll('（offset/limit/grep）', '（分段读取/文本搜索）')
    .replaceAll('`lib/core/rules.ts`', '`<ENGINE_ROOT>/lib/core/rules.ts`')
    .replaceAll('<workspace>/.learning/', '<LEARN_WORKSPACE>/.learning/');
}

function adaptAntigravityController(body) {
  let result = replaceRequired(
    body,
    /^0\. \*\*定位工作区与引擎\*\*：[^\n]+/m,
    AGY_BOOTSTRAP,
    'learning-system bootstrap'
  );

  result = replaceRequired(
    result,
    /^1\. \*\*加载 `record-keeping` 并读状态\*\*[^\n]+/m,
    '1. **加载协议并恢复记忆**：按本技能开头的「Antigravity 宿主约定」加载调度与交互协议，并读 `record-keeping`；结合 `<LEARN_WORKSPACE>/.learning/MEMORY.yaml`、当前活跃科目进度表与最近的学习记录恢复学习断点。优先处理本次消息中的回答或续学意图。',
    'controller recovery'
  );

  // 总控现在把机械步骤交给原生工具（DSH）；无头宿主没有工具，这两条开头的自述要换成
  // 「按宿主约定的降级表跑脚本」，否则导出稿会让学生读到一句本宿主做不到的话。
  result = replaceRequired(
    result,
    /^- \*\*会话可以在任意目录启动\*\*[^\n]+/m,
    '- **会话可以在任意目录启动**：学习数据全在配置好的学习工作区里，按「Antigravity 宿主约定」选定并记作 `<LEARN_WORKSPACE>`，不在会话目录里另建临时工作区。',
    'controller workspace bullet'
  );

  result = replaceRequired(
    result,
    /^- \*\*机械步骤归工具\*\*[^\n]+/m,
    '- **机械步骤归宿主做法**：工作区交接与导出使用本地 CLI，角色产物和课程内容按「Antigravity 宿主约定」逐项自查并把结论如实报出（不假装调用过工具、不凭空说“已通过校验”），导出用本地 CLI `studymate export --workspace "<LEARN_WORKSPACE>"`（或 `node "<ENGINE_ROOT>/bin/studymate.mjs" export --workspace "<LEARN_WORKSPACE>"`），复盘导图用 `studymate summary-map`。',
    'controller mechanics bullet'
  );

  result = replaceRequired(
    result,
    /^2\. \*\*没有科目\*\*[^\n]+/m,
    '2. **没有科目**：吸收本次消息已给出的目标、基础与偏好，调用 `ask_question` 进行增量盘问；回答当轮保存，不把全部决策堆成冗长文字。',
    'initial intake'
  );

  result = replaceRequired(
    result,
    /^3\. \*\*已有科目\*\*[^\n]+/m,
    '3. **已有科目**：用户点名或只有一个活跃科目时直接恢复当前节点与材料；多个科目且无法判断意图时调用 `ask_question` 给一次单选卡片。用户要开新科目时保留旧数据，进入增量盘问。',
    'subject recovery'
  );

  result = replaceRequired(
    result,
    /^5\. \*\*报告 \+ 给下一步[^\n]+/m,
    '5. **简短衔接并执行**：简要说明恢复位置或新课程轮廓；用户已确认开始时直接推进对应步骤，用户只要大纲时交付大纲。展示导出根主页 `<LEARN_WORKSPACE>/export/index.html` 的可点击超链接，供浏览器直接打开。',
    'opening handoff'
  );

  result = replaceRequired(
    result,
    /## 新科目盘问[^\n]*\n[\s\S]*?(?=## 对话节奏)/,
    `${AGY_INTAKE}\n`,
    'learning-system intake'
  );

  result = replaceRequired(
    result,
    /## 对话节奏[^\n]*\n[\s\S]*?(?=## 学习循环)/,
    `${AGY_DIALOGUE}\n`,
    'learning-system dialogue'
  );

  result = replaceRequired(
    result,
    /## 会话结束\r?\n[\s\S]*?(?=## 子 agent 派发规范)/,
    '## 会话结束\n\n**尚在方向探索或其开课准备、未确认建课时**，按 `learning-discovery` 收尾，不套用下面的科目档案更新规则；明确退出只简短收尾，不追加挽留弹窗。\n\n学生明确暂停/结束或当前学习单元已完成时执行收尾：\n1. 按 `record-keeping` 更新「学习进度」三档、「误解库」与该写才写的「学习记录」（有可观察证据才写），断点状态落盘在 `progress.yaml` 与（按需）`<subject_path>/handoffs/*-checkpoint.md`；这一轮真出现过、下次还用得上的做法与事实，当场按行追加进共享或科目 `MEMORY.yaml` 的「积累」节。\n2. 输出已保存位置与下次恢复点。不追加挽留弹窗。\n\n',
    'Antigravity session end'
  );

  result = replaceRequired(
    result,
    /## 局部提问\r?\n[\s\S]*?(?=## 科目元数据维护)/,
    '## 局部提问\n\nAntigravity 离线导出页无内置问答面板；学生贴回一段看不懂的课文、代码或报错提问时，直接由当前教学窗口（讲师/总控）按 [`local-qa`](../local-qa/SKILL.md) 规范在 200 字内就地解答，不把它扩成学习循环的一步。\n\n- 局部答疑**不写误解记录**（`misconceptions.yaml` 仅在完整测验或实验暴露缺口时写入），答完停在原地让学生继续阅读或做题。\n- 若问题大到超出当前片段范围（变成“整块知识都没懂”），再按学习循环第 7 步安排专门补讲或降阶补练。\n\n',
    'Antigravity local qa'
  );

  result = replaceRequired(
    result,
    /^1\. 学生同意学当前节点[^\n]+/m,
    '1. 学生明确选择当前节点或已说开始/继续 → 直接进入当前节点并将状态置为“学习中”；先检查已生成材料，只补未完成步骤，不重复确认。',
    'node start'
  );

  result = replaceRequired(
    result,
    /^9\. 问学生继续下一个节点还是结束[^\n]*/m,
    '9. 更新学习进度与断点状态（`progress.yaml` / `handoffs/*-checkpoint.md`）。学生已明确继续时推进对应下一步；只报告“学完了”而未选择后续时，给一次“下一课 / 补练 / 暂停”选择。',
    'node boundary'
  );

  result = replaceRequired(
    result,
    /你写「课程大纲」/,
    '校验并原样落盘「课程大纲」',
    'controller outline disk write'
  );

  result = replaceRequired(
    result,
    /   4\. 派 `curriculum-designer` 产大纲[^\n]*/,
    '   4. 接收已派发的 `curriculum-designer` 大纲产物并执行校验；不重复派发同一大纲任务。采图缺失按 Gaps 处理，不阻塞可用大纲。',
    'curriculum handoff'
  );

  result = replaceRequired(
    result,
    /  1\. \*\*角色规格的绝对路径\*\*：[^\n]+/,
    '  1. **委派原生子代理**：通过 `invoke_subagent` 派发对应角色（TypeName 见 `<root>/agents/<角色名>.md`），Prompt 传清 `subject_path`、`<root>`、`<ENGINE_ROOT>`、节点 ID 与暂存路径；派发后停止调用工具等待系统异步唤醒，禁止 sleep 轮询。',
    'role specification loading'
  );

  result = replaceRequired(
    result,
    /- \*\*角色一律用全新上下文[^\n]+/,
    '- **多智能体异步调度**：子代理在独立后台上下文中执行，互不干扰；资源清单产出后，采图与大纲设计通过 `invoke_subagent` 数组并发派发；课件制作时保持讲解到出题的串行依赖。',
    'delegation via invoke_subagent'
  );

  result = replaceRequired(
    result,
    /- \*\*角色不写 `<root>`\*\*：[^\n]+/,
    '- **插件根目录只读**：总控与子代理严禁向 `<root>` 或插件安装目录写临时脚本、数据或缓存。不需要留存的临时文件写 `<STUDYMATE_SCRATCH>`，交付物写各角色的 `deliver/` 暂存目录。',
    'plugin cache writes'
  );

  result = replaceRequired(
    result,
    /- \*\*验收不过就退回[^\n]+/,
    '- **验收不通过退回重试**：自查未通过时，把具体问题（文件、行号、缺什么）作为 Prompt 重新派发原角色修复；总控不擅自代改专业角色的内部产物。',
    'role error retry'
  );


  result = replaceRequired(result, /直接进下一节点[^\n]*/,
    '按第 9 步衔接下一节点', 'next node handoff');
  result = replaceRequired(result, /→ 开始第一课（仍按「对话节奏」问"开始吗"）/,
    '→ 按用户已表达的范围继续第一课或交付大纲', 'parallel chain end');
  result = replaceRequired(result, /让他从侧边栏切到阅读端打开这一课/,
    '在回复中输出课件的**绝对路径超链接**（`[打开课件](file://...)`），并可在 `<appDataDir>/brain/<conversation-id>/` 写入伴读 Artifact',
    'page delivery');
  result = replaceRequired(result, /再按「对话节奏」给下一步/,
    '再按“Antigravity 对话衔接”交付当前材料与一个学生行动', 'page delivery action');
  result = replaceRequired(result, /^1\. \*\*你亲自确认\*\*[^\n]*/m,
    '1. **核对变更意图**：学生明确要求从 A 改成 B 就执行该范围变更；目标含糊或扩大范围时调用 `ask_question` 澄清一次',
    'mission change intent');
  result = replaceRequired(result, /\*\*建池与拟大纲并行\*\*[^\n]*/,
    '**建池与拟大纲并发派发**——「资源清单」落位后，写「术语表」（`## 待掌握` 装 5-15 个主题词）、通过 `invoke_subagent` 数组同时派发下面两个角色：', 'parallel pool + outline');

  result = replaceRequired(
    result,
    /`goal` 先跟学生确认/,
    '`goal` 以学生明确指令为准，有歧义才澄清',
    'subject goal confirmation'
  );
  result = replaceRequired(
    result,
    /完整例题 → 同构填步 → 改条件变式 → 反例拆解/,
    '完整分步例题 → 同构填步题 → 改条件变式题 → 跨单元混合题',
    'four-step example fourth step'
  );

  result = result
    .replaceAll(
      '**门禁的返回里逐节给了条目数、域名分布与内容指纹**（`sections`）——报「几节、几条、都来自哪些站点」看摘要就够，**别把清单读进上下文**；某一节 `verified` 就说明那一节已经核过，**主干那一节定稿后采图与课设就能派出去**，不必等整份核完。',
      '按角色在汇报正文里给出的各节条目数、来源域名与缺口摘要做交接自查，**别把整份长清单读进上下文**；主干章节来源确认后即可并发派发采图与课设。',
    )
    .replaceAll(
      '- **只派五类活**：收集资料（`resource-scout`）、采图（`image-scout`）、拟大纲与实验课、写课件内容与配图、出题与验收。其他一切你自己做——答疑、盘问、元数据、全部档案记录、写盘、调工具校验。判断标准：这事需要**外部检索／大量生成／独立验证**吗？不需要就别派',
      '- **只派五类活**：收集资料（`resource-scout`）、采图（`image-scout`）、拟大纲与实验课、写课件内容与配图、出题与验收。其他一切你自己做——答疑、盘问、元数据、全部档案记录、写盘、逐项自查与本地 CLI 导出。判断标准：这事需要**外部检索／大量生成／独立验证**吗？不需要就别派',
    )
    .replaceAll(
      '- **产物有没有被改动由工具管**：交接门禁按盘上真实字节复算，你不用自己算摘要、也不用拿摘要跟记忆里的值比',
      '- **产物一致性按盘上真实文件核对**：搬入前核对角色汇报清单、规模与盘上 `deliver/` 真实文件条数/内容是否一致，不用在记忆里凭印象比对摘要',
    );

  return `${AGY_HOST_GUIDE}\n${result}`;
}

function adaptAntigravityCoachInput(coachBody) {
  return replaceRequired(
    coachBody,
    /节点的 `kind`（`kind: 实操` 才有小 lab，给载体与位置；`kind: 实验` 不走你）。/,
    '节点的 `kind`（`kind: 实操` 才有小 lab，给载体与位置；`kind: 实验` 不走你）、以及可选的书面讲义口吻提示 `written_tone_hint`（若总控传入，仅用于微调严谨教材式书面学风，优先采用具体实例与一手材料、按需类比，严禁引入口语化闲聊或舞台动作；总控不会传入私人小传 `persona_file`）。',
    'learning-coach written_tone_hint input'
  );
}

// 数据都定义好之后再校验（放在 ROLE_PROMPTS 之后，避免 TDZ）。
assertToolNotes();

export function adaptAntigravitySkill(content, name) {
  content = normalizeLfText(content);
  const { frontmatter, body } = splitFrontmatter(content);

  let adaptedBody = body.replaceAll('skills/roles/', 'skills/').replaceAll('skills/roles', 'skills');

  if (name === 'learning-system') {
    adaptedBody = adaptAntigravityController(adaptedBody);
  } else if (name === 'record-keeping') {
    // 工作区来源是 DSH 与无头宿主差异最大的一处：DSH 由 `studymate_workspace_context`
    // 回报配置里的工作区，这里换成 Antigravity 的选定顺序（用户指定 → 环境变量 → 默认
    // `~/StudyMate`）。**暂存模式已删**（ADR-0008），所以没有落点问答、没有偏好文件、
    // 也没有搬运——只在写不进去时问一次可写位置。
    // 锚点带上了 #192 那句「两份记忆全角色直写」的例外：正文改口径时这里要同步改，
    // 改漏了 `replaceRequired` 会整份报错（不是静默空转）。
    adaptedBody = replaceRequired(
      adaptedBody,
      /^学习状态由你（主教练）亲自读写，不派角色；\*\*唯一的例外是两份记忆[^\n]*/m,
      '学习状态由你（主教练）亲自读写，不派角色；**唯一的例外是两份记忆——任何角色收尾时都直接往里追加，不经过你转交**。**工作区根**：按「Antigravity 宿主约定」选定 `<LEARN_WORKSPACE>`（用户本次指定目录 → 环境变量 `LIANGSHENG_STUDY_WORKSPACE` / `STUDYMATE_WORKSPACE` / `LEARN_WORKSPACE` → 默认 `~/StudyMate`）；学习数据全在它下面，不另建临时工作区，也不在会话目录里找学习文件。',
      'record-keeping workspace root'
    );
    adaptedBody = replaceRequired(
      adaptedBody,
      /\*\*学习文件变更后重新导出离线网页\*\*。/,
      '**本宿主无内嵌阅读端，课完或修改学习文件后运行 `studymate export --workspace "<LEARN_WORKSPACE>"` 刷新离线网页**。',
      'record-keeping offline export refresh'
    );
    adaptedBody = replaceRequired(
      adaptedBody,
      /^- \*\*只在 `<LEARN_WORKSPACE>` 下写学习文件\*\*[^\n]*/m,
      '- **只在 `<LEARN_WORKSPACE>` 下写学习文件**，不写插件目录或工作区之外的目录；写不进去就跟学生说清缺的是哪一项可写位置，由他指定一个可写目录——**不要靠反复提权推进**',
      'DSH sandbox fallback'
    );
    adaptedBody = replaceRequired(
      adaptedBody,
      /`current` 变了先跟学生确认/,
      '`current` 按学生明确选择更新，有歧义才澄清',
      'record-keeping project current confirmation'
    );
    adaptedBody = replaceRequired(
      adaptedBody,
      /单元复盘 SVG 导图同步归档至科目 `reference\/`。/,
      '单元复盘 SVG 导图同步归档至科目 `reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg`（向下兼容根目录历史旧导图）。',
      'record-keeping summary map path'
    );
    adaptedBody += `\n\n${AGY_RECORD_CONTINUITY}`;
  } else if (name === 'learning-coach') {
    adaptedBody = adaptAntigravityCoachInput(adaptedBody);
  } else if (name === 'local-qa') {
    adaptedBody = replaceRequired(
      adaptedBody,
      /^学生在阅读端选中一段看不懂的文本\/代码\/报错提问时[^\n]+/m,
      'Antigravity 离线导出页不含内嵌问答面板；学生在学习或阅读离线课件时截取一段看不懂的文本/代码/报错贴回提问时，由当前教学窗口（讲师/总控）直接就地解答、**不写误解记录**，也不打断当前主线节奏。',
      'Antigravity local-qa opening'
    );
    adaptedBody = replaceRequired(
      adaptedBody,
      /\*\*选中的那段\*\*随引用 chip 进消息；/,
      '**学生贴回的选中片段**随提问进当前会话；',
      'Antigravity local-qa selection'
    );
    adaptedBody = replaceRequired(
      adaptedBody,
      /（\*\*答复格式与字数上限由这条答疑预设的人设与本节定\*\*）/,
      '（**≤ 200 字**，遵循当前教学人设，简短直给）',
      'Antigravity local-qa length limit'
    );
    adaptedBody = replaceRequired(
      adaptedBody,
      /——\*\*面板不承担盘问、确认与调度\*\*，不替他安排课程/,
      '——**局部答疑本身不承担盘问、确认与调度**，不趁机替他重排课程',
      'Antigravity local-qa boundary'
    );
    adaptedBody = replaceRequired(
      adaptedBody,
      /^- \*\*面板不可用时\*\*[^\n]+/m,
      '- **不拖成流程步骤**：无论在预习离线课件还是专场带学中收到片段提问，当前教学窗口（讲师/总控）直接按本节就地答——**别把"去哪里答"拖成流程里的一步**',
      'Antigravity local-qa direct fallback'
    );
  }

  // Common replacements across skills
  adaptedBody = applyCommonRewrites(adaptedBody);

  // Clean and normalize frontmatter so all 12 skills are fully recognized by Antigravity host
  let description = frontmatter.match(/^description:[ \t]*(.+)$/m)?.[1]?.trim() || '';
  if (description.startsWith('"')) description = JSON.parse(description);
  else if (description.startsWith("'") && description.endsWith("'")) {
    description = description.slice(1, -1).replaceAll("''", "'");
  }
  description = getSkillDescription(name, description);
  const cleanFrontmatter = `name: ${name}\ndescription: ${JSON.stringify(description)}`;

  if (name === 'learning-system') {
    return `---\n${cleanFrontmatter}\n---\n\n${adaptedBody}\n`;
  }

  const boundary = AGENT_ROLES.includes(name) ? roleBoundary(name) : AGY_PROTOCOL_BOUNDARY;
  return `---\n${cleanFrontmatter}\n---\n\n${boundary}\n\n${adaptedBody}\n`;
}

export function adaptAntigravityReference(content) {
  return normalizeLfText(content)
    .replaceAll('skills/roles/', 'skills/')
    .replaceAll('skills/roles', 'skills')
    .replaceAll('<workspace>/.learning/', '<LEARN_WORKSPACE>/.learning/')
    .replaceAll(
      '输出独立的 2048×1180 `.svg` 文件到 `<subject_path>/reference/`（例如 `reference/每日复盘导图-<日期>.svg`）',
      '输出独立的 2048×1180 `.svg` 文件到 `<subject_path>/reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg`（向下兼容根目录历史旧导图）',
    )
    .replaceAll('reference/每日复盘导图-<日期>.svg', 'reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg');
}

export function adaptAntigravityAgent(skillContent, name) {
  skillContent = normalizeLfText(skillContent);
  const { body } = splitFrontmatter(skillContent);
  const tools = AGENT_TOOLS[name] || ['view_file', 'write_to_file', 'run_command'];
  const displayName = AGENT_DISPLAY_NAMES[name] || `StudyMate · ${name}`;
  // 角色描述的唯一出处是 SKILL_DESCRIPTIONS 映射表——与技能描述同一份，别再抄一遍。
  const description = getSkillDescription(name, `StudyMate ${name} 角色`);
  const rolePrompt = (ROLE_PROMPTS[name] || '').replace('{{TOOL_GUIDE}}', toolGuide(name));

  const yamlTools = tools.map(t => `  - ${t}`).join('\n');
  const frontmatter = [
    '---',
    `name: ${name}`,
    `description: ${JSON.stringify(description)}`,
    'tools:',
    yamlTools,
    'mainAgent: false',
    'subagent: true',
    'commandExecutionPolicy: auto',
    '---',
  ].join('\n');

  let cleanBody = body.replaceAll('skills/roles/', 'skills/').replaceAll('skills/roles', 'skills')
    .replace(/\]\(references\//g, `](../skills/${name}/references/`);
  if (name === 'learning-coach') {
    cleanBody = adaptAntigravityCoachInput(cleanBody);
  }
  cleanBody = applyCommonRewrites(cleanBody);
  const isDirectWrite = name === 'image-scout' || name === 'learning-coach';
  const stageTag = roleStagePlaceholder(name);
  const deliveryLine = isDirectWrite
    ? `- **直接交付与隔离暂存**：按角色规格**写盘即交付**到对应正式落点（\`image-scout\` 落 \`assets/img/pool/\` 与 \`pool.md\`；\`learning-coach\` 落 \`lessons/<NNNN>-<node_id>.md\`），禁止越权修改大纲、进度表或题库；中间草稿与临时抓取文件隔离在 \`<subject_path>/.stage/${name}-${stageTag}/\`。`
    : `- **隔离暂存与交付路径**：正式交付物必须写入 \`<subject_path>/.stage/${name}-${stageTag}/deliver/<相对路径>\` 并配套 \`handoff.json\`，内部层级与正式科目目录一一对应，严禁直接覆盖正式科目文件（\`resource-scout\` 的 \`reference/\` 与 \`sources/\` 及各角色收尾直写「积累」节的两项既有豁免除外）。`;

  const instructions = `# ${displayName} (Google Antigravity Subagent)

${rolePrompt}

## 宿主执行规范
- **插件根目录定位与只读原则**：根目录记为 \`<root>\`，包含 \`skills/\`、\`agents/\`、\`templates/\`、\`schemas/\`；本地源码/CLI 根目录记为 \`<ENGINE_ROOT>\`（由总控在派工 Prompt 中传入）。插件目录属于只读静态资产，严禁在 \`<root>\` 下写临时脚本、数据、测试文件或编译缓存。
- **规范与 Schema 查阅**：查阅规范协议使用 \`view_file\` 查阅 \`<root>/skills/<规范名>/SKILL.md\`；查验数据结构查阅 \`<root>/schemas/<名称>.schema.json\`。
- **命令规范**：本插件不含引擎脚本；需要跑宿主命令（如本地 CLI \`studymate export --workspace "<LEARN_WORKSPACE>"\` / \`studymate summary-map\` 或 \`node "<ENGINE_ROOT>/bin/studymate.mjs"\`；禁止使用 \`npx -y @yunmiao/studymate@latest\` 拉取旧版）时，所有路径参数使用绝对路径并正确加单引号，严禁未转义拼接学生输入。
${deliveryLine}
- **质量防线与交稿自检**：交付前必须逐项自查（按 \`<root>/schemas/*.schema.json\`、内容格式与图片库规范），并把自查结论（逐条问题与放行判断）写进报告；说不清的一律不算通过。
- **交互边界与汇报清单**：作为专业子代理在后台独立运行，无面向用户的交互通道，不向用户提问，不调用 \`ask_question\`。任务完成后直接向父智能体汇报交付清单（相对路径 + 一句话内容）、关键决策判断与自检结论，由总控负责校验与合并搬移。

---

## 详细工作流与规范

${cleanBody}`;

  return `${frontmatter}\n\n${instructions}\n`;
}
