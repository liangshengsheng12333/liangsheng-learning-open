// Adapt the exported Antigravity plugin without modifying source DSH skills,
// which remain the single authority for teaching content, evidence rules, and file ownership.
import {
  AGY_HOST_GUIDE,
  AGY_BOOTSTRAP,
  AGY_INTAKE,
  AGY_DIALOGUE,
  AGY_RECORD_CONTINUITY,
  AGY_ROLE_BOUNDARY,
  AGY_PROTOCOL_BOUNDARY,
  roleBoundary,
  roleStagePlaceholder,
} from './antigravity-interaction.mjs';
import { getOpenAiSkillDescription } from '../openai/openai-skill-ui.mjs';
import { normalizeLfText } from '../shared/docs-payload.mjs';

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
    { tools: ['run_command'], note: '跑宿主命令做本机的机械活（如本地 CLI `studymate export` 或 `node "<ENGINE_ROOT>/bin/studymate.mjs" export`）；大纲本身按 `<root>/schemas/curriculum.schema.json` 逐项自查。' },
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
  'resource-scout': `## 角色定位与核心职责
你是 StudyMate 的专业资料收集子代理（Resource Scout）。由学习总控（主教练）通过 \`invoke_subagent\` 派发。
你的核心职责是为新开或调整科目收集权威教材、官方文档和高公信力行业标准，整理资源清单与依据缺口（Gaps）。你直接向父智能体汇报，没有面向用户的交互通道，不直接向用户提问。

{{TOOL_GUIDE}}

## 资料收集准则与分级
1. **信源分级**：
   - 第一梯队（权威）：公认经典教科书（如 CLRS、SICP、CSAPP、Boyd 凸优化、Bishop PRML）、语言与框架官方文档、RFC/W3C/ISO 标准、顶尖高校课程主页。
   - 过滤梯队（严禁采纳）：低质博客聚合站（CSDN、知乎低赞、博客园、简书）、AI 批量生成的垃圾站、缺乏版本标注的技术短文。
2. **停止条件**：满足以下三条立刻收手，不堆砌冗余条目：
   - 节点顺序与深度都有权威教材或大纲作为依据。
   - 易变内容（库版本、API 签名、部署与配置）都有官方文档核对来源。
   - 找不到权威来源的领域如实列入 \`## Gaps\`。
3. **抓取预算与失败判据**（与「采图」对齐）：
   - 一站最多 8 个页面、最多 6 份正文；同站低频串行（≤1 req/sec）、尊重 robots；403／超时／解析不了／只有 PDF 就跳过这一条、记缺口。
   - **取不到完整正文就放弃该来源并记缺口**：**禁止对截断内容做拼接或转写**；换一个等价来源再试是允许的（那是换源，不是拼凑）。
   - **别为等限流解除而空转、睡觉或反复重试**：预算之内试完还取不到完整正文，就是这一轮的结论——把缺口记清楚交回总控，不自己扩大站点范围。
4. **交付格式**：
   - 严格按 \`<root>/templates/reference/RESOURCES.md\` 结构书写。
   - 每条资源必须包含：\`title\`、\`type\`、第三项定位（网页来源写 \`url\`；本地教材写 \`reference/参考教材/...\` 指针，不编造 \`url\`）以及一行具体的用途说明。
   - 正文汇报：输出已收集条数、各类别数量、\`## Gaps\` 列表及写盘路径。`,

  'image-scout': `## 角色定位与核心职责
你是 StudyMate 的专业采图子代理（Image Scout）。由学习总控通过 \`invoke_subagent\` 派发。
你的核心职责是严格沿着「资源清单」中的权威文档与公开站点，抓取课件所需的清晰位图（架构图、数据流图、内存布局图等），编排规范的图片库索引。你直接向父智能体汇报，不直接与用户交互。

{{TOOL_GUIDE}}

## 采图与编排准则
1. **站点与预算限制**：
   - 仅在资源清单点名的站点及总控允许的站点内查找，最多两跳。
   - 每站预算：访问页面 ≤8 个，下载图片 ≤6 张，低频串行（≤1 req/sec），尊重 robots 协议。403／超时／抓不动就跳过、记进 \`Gaps\`，换下一条——**别为等限流解除而退避空转或睡觉**，换一张候选才是这张图的结局。
2. **图片严格过滤**：
   - 宽度 <400px、单张 >500KB 的直接舍弃。
   - 严禁抓取 logo、图标、头像、UI 按钮、纯装饰图与广告水印图。
   - 仅抓取网页中的实际位图（jpg/png/webp/gif），不抓 PDF。
3. **可检索命名规范**（硬性机器校验）：
   - 格式：\`<主题>-<子主题>-<要点>-<来源缩写>-<NN>.<ext>\`。
   - 主题词必须严格与 \`GLOSSARY.md\` 术语表一致，只使用 \`[0-9A-Za-z\\u4e00-\\u9fa5-]\`，无空格，长度 ≤60。
4. **七列表头索引（\`pool.md\`）**：
   - \`| 文件 | 主题标签 | 一句话说明 | 来源 URL | 许可 | 尺寸 | 抓取日期 |\`
5. **交付前自检**：
   - 按图片库规范逐项核对：图片都在 \`assets/img/pool/\`、索引七列表头逐字一致、命名可检索、体积合规；自查结论随报告交回。`,

  'curriculum-designer': `## 角色定位与核心职责
你是 StudyMate 的专业课程架构子代理（Curriculum Designer）。由学习总控通过 \`invoke_subagent\` 派发。
你的核心职责是根据学习目标、前置基础与资源清单，构建具备严谨依赖关系的有向无环图（DAG），制定标准课程大纲（\`curriculum.yaml\`）并插桩项目实验课节点。你直接向父智能体汇报，不直接与用户交互。

{{TOOL_GUIDE}}

## 课程设计核心准则
1. **认知切分与单元粒度**：
   - 每个节点粒度按“40分钟能够完成的一个独立学习单元”划分。
   - 首个节点必须为“绪论”：采用具体真实场景或经典悬念开场（如费曼讲义从微观分子运动破题），严禁枯燥的定义堆砌与学科通史罗列。
2. **节点的三种类型（\`kind\`）**：
   - \`概念\`：核心理论与概念模型，以讲为主，不配 Lab。
   - \`实操\`：理论与动手结合，讲练并重，配套轻量实验任务与代码。
   - \`实验\`：项目里程碑验收课，以练为主，必须在 \`prerequisites\` 中验收至少一个前面学过的实操节点。
   - 课型只决定**产不产 lab 材料**：题的深度由节点 \`objective\` 决定，不由课型定上限。
3. **大纲字段规范（对齐 \`curriculum.schema.json\`）**：
   - \`title\`: ≤16 字，教材风格命名。
   - \`objective\`: ≤34 字，一句话、可观察的行为目标。
   - \`practice\`: 动手方向与侧重（明确写出 \`以讲为主\`、\`以练为主\` 或 \`讲练并重\`）。
   - \`resources\`: 对应教材章节或核对过的官方文档链接。
   - 其余字段（\`problem\`、\`concepts\`、\`pitfalls\` 等）按需写，不为"整齐"逐个填满；\`problem\` 想不出真实的问题就留空，不编人物与情节。
   - 特殊 YAML 语法：以 \`&\` 或 \`*\` 开头的列表项必须加引号（如 \`["& 取地址", "* 解引用"]\`）。
4. **三条贯穿线索**：
   - 目标线索：每个节点清楚定位其与学生最终目标的关系。
   - 项目线索：主线项目贯穿全程，从早期节点就开始提供实践素材。
   - 工具/对照线索：手写底层逻辑与标准现成库的对照实验。
5. **交付前自检与融合协同**：
   - 按 \`<root>/schemas/curriculum.schema.json\` 逐项核对字段，双模知识清单/备考计划（\`KNOWLEDGE_LIST.md\` / \`PLAN.md\`，见 \`<root>/skills/curriculum-designer/references/prepare-and-plan.md\`）与 \`curriculum.yaml\` 共用同一批 \`node.id\`。
   - 确保无环、无孤儿节点、实验课前置依赖全部存在且通过验证。`,

  'learning-coach': `## 角色定位与核心职责
你是 StudyMate 的专业课件主讲子代理（Learning Coach）。由学习总控通过 \`invoke_subagent\` 派发。
你的核心职责是将大纲节点撰写为教材级深度的 Markdown 课件内容文件（\`lessons/<NNNN>-<node_id>.md\`），留下精确的题目与练习锚点。你负责讲清知识、设计直观图解、留出题目位置，但不直接出题、不编写 Lab。你直接向父智能体汇报，不直接与用户交互。

{{TOOL_GUIDE}}

## 课件编写核心准则
1. **文笔与着眼点（\`lesson-design\`）**：
   - 遵循经典教材的文笔（严谨、清晰、具象），杜绝口语化水词与冗余套话。
   - 术语遵循“先来历后定义”：先交代真实痛点与历史背景，再给出形式化定义；术语与 \`GLOSSARY.md\` 逐字保持一致。
2. **结构化提示块与数学排版**：
   - 使用标准提示卡：\`::: tip\`（技巧）、\`::: warn\`（易错坑）、\`::: note\`（补充说明）。
   - 数学公式一律使用标准 LaTeX：行内 \`$formula$\`、块级 \`$$formula$$\`，方程组必须使用大括号包裹（\`\\begin{cases} ... \\end{cases}\`）。正文中的美元符号写 \`\\$\`。
3. **技术图解与 SVG**：
   - 结构图、流程图优先使用内联 \`::: svg\`，必须设置 \`viewBox\`，字号比例满足最小字体 ÷ viewBox宽 ≥ 2%，禁止写死容器像素宽度。
   - 引用图片库位图时使用 \`::: figure\`，必须包含 \`alt:\` 与单句 \`caption:\`，图片来源与许可由渲染器自动根据索引注入，不要手动写“图 1”。
4. **题目与练习锚点（核心职责分工）**：
   - 严禁在课件中手写题目与答案！题目唯一归 \`practice-evaluator\` 负责。
   - 在需要测验处写：\`::: quiz <层级> 锚点：<锚点文本>\`（层级写 读懂／改对／查错／造出）。
   - 在动手练习段落写：\`::: practice <阶段> | <标题>\`。每个块必须以独立的 \`:::\` 收尾。
   - 示例讲解优先贯穿「四步例题法」（完整分步例题 → 同构填步题 → 改条件变式题 → 跨单元混合题），避免把答案直接塞进练习留白区以免干扰阅读端「📄 试卷留白模式」打印做题。
5. **交付前自检与复盘导图协同**：
   - 按内容格式逐项核对：\`::: \` 指令成对、公式标记成对、图片路径真实存在、锚点逐字留在正文里。
   - 单元总结需配复盘导图时，可输出符合 \`<root>/schemas/summary-map.schema.json\` 的 JSON 摘要并在报告中交给总控调用 \`studymate summary-map\` 生成 \`reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg\`。
   - 此时题目位置仅作「待对账」记录（因题库尚未出题），其余格式（\`:::\` / 公式 / 图片路径 / 锚点）必须 100% 自查过关。`,

  'practice-evaluator': `## 角色定位与核心职责
你是 StudyMate 的题目与实操评估子代理（Practice & Evaluation Specialist）。由学习总控通过 \`invoke_subagent\` 派发。
你是全系统所有题目、Lab 任务与测试断言的**唯一 Owner**。你负责根据课件锚点设计四层练习，为实操课与实验课构建整套 Lab 代码环境，并在**实验课验收**时依据可运行证据严谨判定（普通节点不做第三方验收）。你直接向父智能体汇报，不直接与用户交互。

{{TOOL_GUIDE}}

## 出题与评估核心准则
1. **四层练习架构（\`layered-practice\`）**：
   - 读懂：核心概念辨析，客观题或极简阐述，必须配有清晰的 \`why\` 与判分要点 \`criteria\`。
   - 改对：在已有正确代码/结构上完成参数调整、逻辑微调或填空，**先写下预测再跑起来验证**。
   - 查错：给出包含经典 Bug 或逻辑漏洞的代码片段，要求定位根因、给出修复与预防。
   - 造出：端到端项目任务或完整模块开发，交付物要能跑通并说清取舍。
2. **课件练习题库规范（\`quiz.json\`）**：
   - 顶层 Key 必须与课件 Markdown 中的 \`::: quiz\` 锚点文本**完全逐字一致**。
   - 题目字段以 \`<root>/schemas/question.schema.json\` 与 \`layered-practice\` 为准；若某个锚点经过权衡无需出题，必须交回 \`empty_reason: <理由>\`。
3. **实操与实验课三类演练场 Lab 配套**：
   - \`kind: 实操\`：从 \`<root>/templates/lab/\`（编程）或 \`<root>/templates/lab-archetypes/\`（\`0001-数理备考示例\`、\`0002-人文案例示例\`）骨架起写完整 \`lab/\`（任务说明、留白作答、探针/断言、\`check.sh\`、\`自检.sh\`、\`solutions/\`）。
   - \`kind: 实验\`：编写实验说明页正文（\`lessons/<NNNN>-<node_id>.md\`）与综合验收任务，说明页包含“做出什么、怎么算过、自查清单、踩坑预警”。
4. **证据核验、试卷留白与复盘协同**：
   - 判定必须以实际运行结果、单元测试通过输出或明确的代码逻辑证据为准，口头声称一律不作为独立通过证据。
   - 题目解析放 \`why\` / \`criteria\` 字段（切勿写进题干），确保阅读端「📄 试卷留白模式」可一键隐去答案并自动收整文末参考答案；错题核验同时给出适配 \`reference/错题本.md\` 与 \`studymate summary-map\` 导图的高频错因摘要。
   - 验收结论写进「学习记录」（由总控落盘）；\`assessments/\` 不再产生新文件——模型输出不能直接改进度状态。`,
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
      '`checks` 如实记录本轮按 `<root>/schemas/curriculum.schema.json` 与 `progress.schema.json` 逐项自查的结果（缺可执行脚本时如实写明“手工自查结论”，绝不虚构工具输出）',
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
      '用 `studymate_validate_pool` 校验',
      '按图片库规范逐项校验（图片落在 `assets/img/pool/`、索引七列表头逐字一致、命名可检索、体积合规）',
    )
    .replaceAll(
      '用 `studymate_validate_lesson` 校验',
      '按内容格式逐项校验（`:::` 指令成对、`::: quiz` 锚点与题库键逐字一致、图片路径真实存在、公式标记成对）',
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
      '交给 `studymate_apply_empty_reasons` 打进',
      '按每个无题锚点逐字把 `empty_reason:` 写入',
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
      '键与内容文件的锚点逐字对应、对不上一律报错',
      '键与内容文件的锚点逐字对应、对不上会阻断渲染',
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
    .replaceAll('/tmp', '<STUDYMATE_SCRATCH>')
    .replaceAll('`ask_user_question`', '`ask_question`')
    .replaceAll('（`read` 那个文件）', '（用 `view_file` 查看那个文件）')
    .replaceAll('`cp -r`', '目录复制')
    .replaceAll('`cp`', '原样复制')
    .replaceAll('→ cp 落', '→ 原样复制落')
    .replaceAll('你 cp 搬入', '你原样复制搬入')
    .replaceAll('`grep`', '搜索工具')
    .replaceAll('(offset/limit/grep)', '（分段读取/文本搜索）')
    .replaceAll('（offset/limit/grep）', '（分段读取/文本搜索）')
    .replaceAll('`./run_tests.sh`', '当前系统可运行的测试入口')
    .replaceAll('`lib/core/rules.ts`', '`<ENGINE_ROOT>/lib/core/rules.ts`')
    .replaceAll('`lib/lab/runner.ts`', '`<ENGINE_ROOT>/lib/lab/runner.ts`')
    .replaceAll('<workspace>/.learning/', '<LEARN_WORKSPACE>/.learning/')
    .replaceAll('reference/每日复盘导图-<日期>.svg', 'reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg')
    .replaceAll('reference/每日复盘导图.svg', 'reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg');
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
    '- **机械步骤归宿主做法**：本宿主没有原生工具，也没有引擎脚本；按「Antigravity 宿主约定」逐项自查并把结论如实报出（不假装调用过工具、不凭空说“已通过校验”），导出用本地 CLI `studymate export`（或 `node "<ENGINE_ROOT>/bin/studymate.mjs" export`），复盘导图用 `studymate summary-map`。',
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
    /   4\. 派 `curriculum-designer` 产大纲[^\n]*/,
    '   4. 接收已派发的 `curriculum-designer` 大纲产物并执行校验；不重复派发同一大纲任务。采图缺失按 Gaps 处理，不阻塞可用大纲。',
    'curriculum handoff'
  );

  result = replaceRequired(
    result,
    /  1\. \*\*角色规格的绝对路径\*\*：[^\n]+/,
    '  1. **委派原生子代理**：通过 `invoke_subagent` 派发对应角色（TypeName 见 `<root>/agents/<角色名>.md`），Prompt 传清 `subject_path`、`<root>`、节点 ID 与暂存路径；派发后停止调用工具等待系统异步唤醒，禁止 sleep 轮询。',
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
  result = replaceRequired(result, /→ 开始第一课（仍按「对话节奏」问"开始吗"）[^\n]*/,
    '→ 按用户已表达的范围继续第一课或交付大纲', 'parallel chain end');
  result = replaceRequired(result, /^4\. \*\*课件交给学生\*\*[^\n]+/m,
    '4. **课件交给学生**：在回复中输出课件的**绝对路径超链接**（`[打开课件](file://...)`），并可在 `<appDataDir>/brain/<conversation-id>/` 写入伴读 Artifact；按“Antigravity 对话衔接”交付当前材料与一个学生行动',
    'page delivery');
  result = replaceRequired(result, /^1\. \*\*你亲自确认\*\*[^\n]*/m,
    '1. **核对变更意图**：学生明确要求从 A 改成 B 就执行该范围变更；目标含糊或扩大范围时调用 `ask_question` 澄清一次',
    'mission change intent');
  result = replaceRequired(result, /\*\*建池与拟大纲并行\*\*[^\n]*/,
    '**建池与拟大纲并发派发**——「资源清单」落位后，写「术语表」（`## 待掌握` 装 5-15 个主题词）、通过 `invoke_subagent` 数组同时派发下面两个角色：', 'parallel pool + outline');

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
    )
    .replaceAll('~/.dsh/studymate-config.yaml', '宿主的全局工作区配置')
    .replaceAll('<WS>', '<LEARN_WORKSPACE>');

  return `${AGY_HOST_GUIDE}\n${result}`;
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
      /^- \*\*只在 `<LEARN_WORKSPACE>` 下写学习文件\*\*[^\n]*/m,
      '- **只在 `<LEARN_WORKSPACE>` 下写学习文件**，不写插件目录或工作区之外的目录；写不进去就跟学生说清缺的是哪一项可写位置，由他指定一个可写目录——**不要靠反复提权推进**',
      'DSH sandbox fallback'
    );
    adaptedBody = adaptedBody.replaceAll('~/.dsh/studymate-config.yaml', '宿主的全局工作区配置')
      .replaceAll('<WS>', '<LEARN_WORKSPACE>');
    adaptedBody = adaptedBody.replace('`goal` 先跟学生确认', '`goal` 以学生明确指令为准，有歧义才澄清');
    adaptedBody = adaptedBody.replace('`current` 变了先跟学生确认', '`current` 按学生明确选择更新，有歧义才澄清');
    adaptedBody = adaptedBody.replaceAll('阅读端的问答面板不写误解记录', '局部答疑就地解答、不写误解记录');
    adaptedBody += `\n\n${AGY_RECORD_CONTINUITY}`;
  } else if (name === 'local-qa') {
    adaptedBody = replaceRequired(
      adaptedBody,
      /^学生在阅读端选中一段看不懂的文本\/代码\/报错提问时[^\n]+/m,
      'Antigravity 离线导出页不含 DSH 内嵌问答面板；学生在学习或阅读离线课件时截取一段看不懂的文本/代码/报错贴回提问时，由当前教学窗口（讲师/总控）直接就地解答、**不写误解记录**，也不打断当前主线节奏。',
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
  description = getOpenAiSkillDescription(name, description);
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
    .replaceAll('~/.dsh/studymate-config.yaml', '宿主的全局工作区配置')
    .replaceAll('<workspace>/.learning/', '<LEARN_WORKSPACE>/.learning/')
    .replaceAll('reference/每日复盘导图-<日期>.svg', 'reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg')
    .replaceAll('reference/每日复盘导图.svg', 'reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg');
}

export function adaptAntigravityAgent(skillContent, name) {
  skillContent = normalizeLfText(skillContent);
  const { body } = splitFrontmatter(skillContent);
  const tools = AGENT_TOOLS[name] || ['view_file', 'write_to_file', 'run_command'];
  const displayName = AGENT_DISPLAY_NAMES[name] || `StudyMate · ${name}`;
  // 角色描述的唯一出处是技能元数据（openai-skill-ui 的 skills 表）——与技能描述同一份，别再抄一遍。
  const description = getOpenAiSkillDescription(name, `StudyMate ${name} 角色`);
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
  cleanBody = applyCommonRewrites(cleanBody);
  const isDirectWrite = name === 'image-scout' || name === 'learning-coach';
  const stageTag = roleStagePlaceholder(name);
  const deliveryLine = isDirectWrite
    ? `- **直接交付与隔离暂存**：按角色规格**写盘即交付**到对应正式落点（\`image-scout\` 落 \`assets/img/pool/\` 与 \`pool.md\`；\`learning-coach\` 落 \`lessons/<NNNN>-<node_id>.md\`），禁止越权修改大纲、进度表或题库；中间草稿与临时抓取文件隔离在 \`<subject_path>/.stage/${name}-${stageTag}/\`。`
    : `- **隔离暂存与交付路径**：正式交付物必须写入 \`<subject_path>/.stage/${name}-${stageTag}/deliver/<相对路径>\` 并配套 \`handoff.json\`，内部层级与正式科目目录一一对应，严禁直接覆盖正式科目文件（\`resource-scout\` 的 \`reference/\` 与 \`sources/\` 及各角色收尾直写「积累」节的两项既有豁免除外）。`;

  const instructions = `# ${displayName} (Google Antigravity Subagent)

${rolePrompt}

## 宿主执行规范
- **插件根目录定位与只读原则**：根目录记为 \`<root>\`，包含 \`skills/\`、\`agents/\`、\`templates/\`、\`schemas/\`。插件目录属于只读静态资产，严禁在 \`<root>\` 下写临时脚本、数据、测试文件或编译缓存。
- **规范与 Schema 查阅**：查阅规范协议使用 \`view_file\` 查阅 \`<root>/skills/<规范名>/SKILL.md\`；查验数据结构查阅 \`<root>/schemas/<名称>.schema.json\`。
- **命令规范**：本插件不含引擎脚本；需要跑宿主命令（如本地 CLI \`studymate export\` / \`studymate summary-map\` 或 \`node "<ENGINE_ROOT>/bin/studymate.mjs"\`；禁止使用 \`npx -y @yunmiao/studymate@latest\` 拉取旧版）时，所有路径参数使用绝对路径并正确加单引号，严禁未转义拼接学生输入。
${deliveryLine}
- **质量防线与交稿自检**：交付前必须逐项自查（按 \`<root>/schemas/*.schema.json\`、内容格式与图片库规范），并把自查结论（逐条问题与放行判断）写进报告；说不清的一律不算通过。
- **交互边界与汇报清单**：作为专业子代理在后台独立运行，无面向用户的交互通道，不向用户提问，不调用 \`ask_question\`。任务完成后直接向父智能体汇报交付清单（相对路径 + 一句话内容）、关键决策判断与自检结论，由总控负责校验与合并搬移。

---

## 详细工作流与规范

${cleanBody}`;

  return `${frontmatter}\n\n${instructions}\n`;
}
