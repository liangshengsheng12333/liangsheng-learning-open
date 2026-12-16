import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { adaptAntigravitySkill, adaptAntigravityAgent, AGENT_ROLES, AGENT_TOOLS } from '../../bin/antigravity/antigravity-skill-compat.mjs';
import { AGY_HOST_GUIDE, AGY_RECORD_CONTINUITY } from '../../bin/antigravity/antigravity-interaction.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const skillsDir = path.join(root, 'skills', 'roles');
const skills = fs.readdirSync(skillsDir).filter(name => fs.statSync(path.join(skillsDir, name)).isDirectory()).sort();
const sources = new Map(skills.map(name => [name, fs.readFileSync(path.join(skillsDir, name, 'SKILL.md'), 'utf8')]));
const adapted = new Map(skills.map(name => [name, adaptAntigravitySkill(sources.get(name), name)]));
const agents = new Map(AGENT_ROLES.map(role => [role, adaptAntigravityAgent(sources.get(role), role)]));
// Host-level placeholders an agent cannot resolve on its own must be defined in the host guide.
const HOST_PLACEHOLDERS = ['<root>', '<LEARN_WORKSPACE>', '<SESSION_DIR>', '<STUDYMATE_SCRATCH>'];
const DSH_ONLY = ['~/.dsh/studymate-config.yaml', '<WS>', 'xdg-open', 'disable-model-invocation', 'user-invocable', 'ask_user_question', 'bwrap'];
// Lines containing these get rewritten on purpose, so they cannot act as "text survived" sentinels.
const REWRITTEN = ['/tmp', '<WS>', 'python3', '`cp', '`grep', 'ask_user_question', '`present`', 'xdg-open', '`read`', './run_tests.sh', '面板不可用时', '面板不承担', '随引用 chip', '答疑预设的人设', '每日复盘导图-<日期>.svg', '归档至科目 `reference/`'];

test('teaching text survives export for every skill', () => {
  assert.equal(skills.length, 12);
  for (const [name, content] of adapted) {
    const body = sources.get(name).replaceAll('\r\n', '\n').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
    const adaptedBody = content.replace(/^---\n[\s\S]*?\n---\n/, '').trim();
    const tail = body.split('\n').filter(line => line.trim())
      .reverse().find(line => !REWRITTEN.some(token => line.includes(token)));
    assert.ok(tail && content.includes(tail), `${name}: teaching text at the end of the skill was lost`);
    assert.ok(adaptedBody.length > 0, `${name}: exported skill body must not be empty`);
    assert.match(adaptedBody, /^#{1,3} /m, `${name}: exported skill must preserve markdown heading structure`);
  }
  assert.ok(
    adapted.get('record-keeping').includes('reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg'),
    'record-keeping export must rewrite summary-map archive path to reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg',
  );
});

test('exported skills only carry the frontmatter Antigravity understands', () => {
  for (const [name, content] of adapted) {
    const frontmatter = content.match(/^---\n([\s\S]*?)\n---\n/)?.[1];
    assert.ok(frontmatter, `${name}: missing frontmatter`);
    const keys = frontmatter.split('\n').map(line => line.split(':')[0].trim());
    assert.deepEqual(keys, ['name', 'description'], `${name}: unexpected frontmatter keys`);
  }
});

test('no DSH-only fact leaks into the Antigravity skills or agents', () => {
  for (const [name, content] of [...adapted, ...agents]) {
    for (const token of DSH_ONLY) {
      assert.ok(!content.includes(token), `${name}: DSH-only text leaked: ${token}`);
    }
  }
});

test('every host placeholder used in the export is defined in the host guide', () => {
  for (const [name, content] of [...adapted, ...agents]) {
    for (const placeholder of HOST_PLACEHOLDERS) {
      if (!content.includes(placeholder)) continue;
      assert.ok(AGY_HOST_GUIDE.includes(placeholder), `${name}: ${placeholder} is used but never defined`);
    }
  }
});

test('导出件里没有引擎脚本：只剩宿主做得到的做法与 Node CLI', () => {
  // Python 引擎随 #83 退役。这条以前守「python3 一定带 -B」；现在守的是更强的那个性质：
  // 导出件里**一处脚本调用都不该有**。需要跑命令的地方只有导出这一条 Node CLI。
  for (const [name, content] of [...adapted, ...agents]) {
    assert.doesNotMatch(content, /python3/, `${name}: 导出件里不该再有 python3`);
    assert.doesNotMatch(content, /scripts\/[\w-]+\.py/, `${name}: 导出件里不该再有引擎脚本路径`);
    for (const stale of ['check_curriculum', 'check_pool', 'check_lesson', 'check_handoff',
      'render_lesson', 'renumber_lessons', 'apply_empty_reasons', 'build_examples']) {
      assert.ok(!content.includes(stale), `${name}: 导出件里还留着引擎脚本名 ${stale}`);
    }
  }
  // 导出与导图生成必须调用本地 CLI（禁止 npx 拉取上游覆盖本地强化版）。
  assert.match(AGY_HOST_GUIDE, /\bstudymate export\b/);
  assert.match(AGY_HOST_GUIDE, /\bstudymate summary-map\b/);
  for (const [name, content] of [...adapted, ...agents]) {
    const npxLines = content.split('\n').filter(line => /npx\s+-y\s+@yunmiao\/studymate/.test(line));
    for (const line of npxLines) {
      assert.match(line, /禁止|不要|不得/, `${name}: 不得调用 npx 上游包：${line}`);
    }
    // 禁止出现反斜杠转义反引号（\`）、双层反引号嵌套或未闭合的行内反引号
    assert.ok(!content.includes('\\`'), `${name}: 含坏掉的转义反引号 \\\` `);
    assert.doesNotMatch(content, /` `[a-z_]+|`[a-z_]+` `/, `${name}: 含嵌套反引号残片`);
    let inFence = false;
    content.split('\n').forEach((line, index) => {
      if (/^\s*```/.test(line)) { inFence = !inFence; return; }
      if (inFence) return;
      let pos = 0;
      while (pos < line.length) {
        const open = line.indexOf('`', pos);
        if (open === -1) break;
        let end = open;
        while (end < line.length && line[end] === '`') end++;
        const len = end - open;
        let scan = end;
        let closed = false;
        while (scan < line.length) {
          const next = line.indexOf('`', scan);
          if (next === -1) break;
          let nextEnd = next;
          while (nextEnd < line.length && line[nextEnd] === '`') nextEnd++;
          if (nextEnd - next === len) { pos = nextEnd; closed = true; break; }
          scan = nextEnd;
        }
        assert.ok(closed, `${name} 第 ${index + 1} 行存在未闭合的反引号片段：${line}`);
      }
    });
  }
});

test('generated agents declare the host frontmatter and stay complete', () => {
  assert.equal(AGENT_ROLES.length, 5);
  for (const [role, content] of agents) {
    assert.match(content, /^---\nname: [\w-]+\ndescription: ".+"\n/);
    assert.match(content, /^subagent: true$/m);
    assert.match(content, /^mainAgent: false$/m);
    assert.match(content, /^commandExecutionPolicy: auto$/m);
    for (const tool of AGENT_TOOLS[role]) assert.ok(content.includes(`  - ${tool}\n`), `${role}: tool ${tool} missing`);
    // 角色可派工是预设层的既定能力，工具表里少一项就等于把它悄悄关掉。
    assert.ok(AGENT_TOOLS[role].includes('invoke_subagent'), `${role}: 工具表丢了派工工具 invoke_subagent`);
    assert.ok(content.includes('<subject_path>/.stage/'), `${role}: staging path missing`);
    // 正文那段「工具使用指南」必须与工具表逐个相等：表给权限、指南教怎么用。
    // 这两份分开写过就会漂——learning-coach 的 read_url_content 漏了整整一轮才被发现。
    const guide = content.split('## 工具使用指南')[1]?.split('\n## ')[0] || '';
    const listed = [...guide.matchAll(/^- ((?:`[a-z_]+`(?: & )?)+):/gm)]
      .flatMap(match => [...match[1].matchAll(/`([a-z_]+)`/g)].map(tool => tool[1]));
    assert.deepEqual(listed.slice().sort(), AGENT_TOOLS[role].slice().sort(),
      `${role}: 指南列的工具与工具表不一致（指南 [${listed}] vs 表 [${AGENT_TOOLS[role]}]）`);
  }
    assert.ok(agents.get('learning-coach').includes('read_url_content'),
    'learning-coach 必须能在 Antigravity 里读来源原文');
  // agents/*.md 里的相对 references 链接必须能从 agents/ 目录真实指到 skills/<role>/references/
  for (const [role, content] of agents) {
    const body = content.replace(/^```[\s\S]*?^```/gm, '');
    for (const match of body.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
      const target = match[1];
      if (!target.includes('references/')) continue;
      assert.ok(target.startsWith(`../skills/${role}/references/`),
        `${role} agent 里 references 链接路径未重写到 ../skills/${role}/references/：${target}`);
      const resolved = path.resolve(root, 'skills/roles', role, target.replace(`../skills/${role}/`, ''));
      assert.ok(fs.existsSync(resolved), `${role} agent 引用了不存在的文件：${target} -> ${resolved}`);
    }
  }
});

test('宿主的状态清单由 schema 生成，一个都不少', () => {
  // 这段原先手写成 4/6（少了「初步理解」与「已通过项目验证」），而模型照它写就会
  // 产出 schema 不认的状态。现在由导出时从 schema 读，这条守把两端钉在一起。
  const schema = JSON.parse(fs.readFileSync(path.join(root, 'schemas', 'progress.schema.json'), 'utf8'));
  const statuses = schema.properties.nodes.additionalProperties.properties.status.enum;
  for (const status of statuses) {
    assert.ok(AGY_RECORD_CONTINUITY.includes(status), `宿主状态清单少了：${status}`);
  }
  assert.ok(AGY_RECORD_CONTINUITY.includes('学习状态'), '状态那句还在');
});

test('宿主约定点名的角色与 AGENT_ROLES 逐个一致', () => {
  // 宿主约定里那张「TypeName 为 …」的名单是写给模型看的派工入口；它与生成清单必须同源。
  const listed = [...AGY_HOST_GUIDE.matchAll(/TypeName 为([^）)]*)/g)]
    .flatMap(match => [...match[1].matchAll(/`([a-z-]+)`/g)].map(tool => tool[1]));
  assert.deepEqual(listed.slice().sort(), AGENT_ROLES.slice().sort(),
    `宿主约定里的角色名单与 AGENT_ROLES 不一致：${listed}`);
});

test('adaptation fails loudly when a skill anchor drifts', () => {
  assert.throws(
    () => adaptAntigravitySkill(sources.get('learning-system').replace('0. **定位工作区与引擎**', '0. **新的启动结构**'), 'learning-system'),
    /Antigravity skill adaptation error/
  );
  assert.throws(
    () => adaptAntigravitySkill(sources.get('record-keeping').replace('学习状态由你（主教练）亲自读写', '学习状态由执行者读写'), 'record-keeping'),
    /Antigravity skill adaptation error/
  );
  assert.throws(() => adaptAntigravitySkill('没有 frontmatter 的正文', 'learning-system'), /Antigravity skill adaptation error/);
});

test('Antigravity 技能与子代理无工具拼接病句且阶段目录占位符区分科目与节点角色', () => {
  for (const [name, content] of [...adapted, ...agents]) {
    assert.ok(!content.includes('调 按'), `${name}: 发现别扭拼接词 "调 按"`);
    assert.ok(!content.includes('按工具回报'), `${name}: 发现自相矛盾提示 "按工具回报"`);
    assert.ok(!content.includes('也没有"考考我"'), `${name}: 发现过期契约说法`);
    assert.ok(!content.includes('npx @yunmiao/studymate install'), `${name}: 不应保留过期安装命令`);
  }

  for (const subjectRole of ['resource-scout', 'image-scout', 'curriculum-designer']) {
    const skillText = adapted.get(subjectRole);
    const agentText = agents.get(subjectRole);
    assert.doesNotMatch(skillText, /\.stage\/[^/\s]*<节点id>/, `${subjectRole} skill 不应使用 <节点id>`);
    assert.doesNotMatch(skillText, /\.stage\/[^/\s]*<node_id>/, `${subjectRole} skill 不应使用 <node_id>`);
    assert.doesNotMatch(agentText, /\.stage\/[^/\s]*<节点id>/, `${subjectRole} agent 不应使用 <节点id>`);
    assert.doesNotMatch(agentText, /\.stage\/[^/\s]*<node_id>/, `${subjectRole} agent 不应使用 <node_id>`);
    assert.ok(agentText.includes(`.stage/${subjectRole}-<slug>/`), `${subjectRole} agent 应使用科目级占位符 .stage/${subjectRole}-<slug>/`);
  }

  for (const nodeRole of ['learning-coach', 'practice-evaluator']) {
    const skillText = adapted.get(nodeRole);
    const agentText = agents.get(nodeRole);
    assert.doesNotMatch(skillText, /\.stage\/[^/\s]*<节点id>/, `${nodeRole} skill 不应保留中文占位符 <节点id>`);
    assert.doesNotMatch(agentText, /\.stage\/[^/\s]*<节点id>/, `${nodeRole} agent 不应保留中文占位符 <节点id>`);
    assert.doesNotMatch(agentText, /\.stage\/[^/\s]*<slug>/, `${nodeRole} agent 不应误用科目占位符 <slug>`);
    assert.ok(agentText.includes(`.stage/${nodeRole}-<node_id>/`), `${nodeRole} agent 应使用节点级占位符 .stage/${nodeRole}-<node_id>/`);
  }

  const tplReadme = fs.readFileSync(path.join(root, 'templates', 'README.md'), 'utf8');
  for (const entry of ['records/workspace.gitignore', 'KNOWLEDGE_LIST.md', 'PLAN.md', 'ERROR_BOOK.md', 'lab/', 'lab-archetypes/']) {
    assert.ok(tplReadme.includes(entry), `templates/README.md 缺少模板清单项：${entry}`);
  }
  assert.ok(!tplReadme.includes('空映射 `{}`'), 'templates/README.md 不应将 MEMORY.yaml 积累描述为空映射 {}');
  assert.ok(!sources.get('learning-system').includes('jupyer'), 'learning-system/SKILL.md 不应残留拼写错误 jupyer');

  const dailyStudy = fs.readFileSync(path.join(root, 'skills/roles/layered-practice/references/daily-study.md'), 'utf8');
  assert.ok(!dailyStudy.includes('题干 prompt'), 'daily-study.md 应使用字段名 q 而不是 prompt');
});
