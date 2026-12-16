/* 技能正文 ↔ 代码对账（Antigravity 适配层 + lib/core/rules.ts 词表与 schema 对齐）。
   ────────────────────────────────────────────────────────────────────────
   确保：
     · 源技能正文里点名的所有历史 `studymate_*` 工具在 Antigravity 适配层 `NATIVE_TOOL_FALLBACK` 中都有等价落点；
     · Antigravity 导出件里不残留任何 `studymate_*`、Python 调用或引擎脚本路径；
     · 12 份技能正文里无引擎脚本命令与已退役的旧档位/旧层级词；
     · `layered-practice` 与 `evidence-check` 的四层、四种题型、证据资格清单与 `lib/core/rules.ts`、`schemas/question.schema.json` 逐字对齐。 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { adaptAntigravitySkill, NATIVE_TOOL_FALLBACK as AGY_FALLBACK }
  from '../../bin/antigravity/antigravity-skill-compat.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SKILLS_DIR = path.join(ROOT, 'skills', 'roles');
const {
  LAYERS, LAYER_RULES, QUESTION_KINDS, QUESTION_KIND_SHAPES, QUESTION_RULES,
  EVIDENCE_BY_TRUST, NON_INDEPENDENT_EVIDENCE,
} = await import(pathToFileURL(path.join(ROOT, 'lib/core/rules.ts')).href);

const sources = new Map(fs.readdirSync(SKILLS_DIR, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => [entry.name, fs.readFileSync(path.join(SKILLS_DIR, entry.name, 'SKILL.md'), 'utf8')]));

/** 七份核心教学协议与角色：两个教学协议 + 五个角色。 */
const OWNED = ['layered-practice', 'evidence-check', 'resource-scout',
  'image-scout', 'curriculum-designer', 'learning-coach', 'practice-evaluator'];

/** 技能正文里点名的工具占位：**反引号包起来的** `studymate_*`。 */
function referencedTools(text) {
  return [...new Set([...text.matchAll(/`(studymate_[a-z_]+)`/g)].map(match => match[1]))];
}

const referenced = new Map([...sources].map(([name, text]) => [name, referencedTools(text)]));
const allReferenced = [...new Set([...referenced.values()].flat())].sort();

test('调用面守卫自身不空转：至少四份技能点名了待适配工具占位', () => {
  const owners = [...referenced].filter(([, names]) => names.length > 0).map(([name]) => name);
  assert.ok(owners.length >= 4, `点名工具占位的技能只有 ${owners.length} 份：${owners}`);
  assert.ok(allReferenced.length >= 3, `点名的工具种类只有 ${allReferenced.length} 种：${allReferenced}`);
});

test('Antigravity 适配层为点名的每个工具占位留了等价落点', () => {
  for (const tool of allReferenced) {
    const landing = AGY_FALLBACK[tool];
    assert.ok(landing, `Antigravity 适配层没有 ${tool} 的落点（源技能点名了它）`);
    assert.ok(landing.length >= 8 && !/studymate_/.test(landing) && !/python3/.test(landing),
      `Antigravity 的 ${tool} 落点不是一句可照做的做法：${landing}`);
  }
});

test('Antigravity 导出件里不留原生工具名，也不留引擎脚本命令', () => {
  for (const [name, text] of sources) {
    const tools = referencedTools(text);
    if (tools.length === 0) continue;
    const exported = adaptAntigravitySkill(text, name);
    assert.doesNotMatch(exported, /studymate_[a-z_]+/,
      `Antigravity 导出件里还留着原生工具名（${name}）`);
    assert.doesNotMatch(exported, /python3/,
      `Antigravity 导出件里还留着 Python 调用（${name}）`);
    assert.doesNotMatch(exported, /scripts\/[\w-]+\.py/,
      `Antigravity 导出件里还留着引擎脚本路径（${name}）`);
  }
});

test('12 份技能里都没有引擎脚本命令', () => {
  const offenders = [];
  for (const [name, text] of sources) {
    for (const match of text.matchAll(/python3[^\n]*/g)) offenders.push(`${name}: ${match[0].trim()}`);
    for (const match of text.matchAll(/<root>\/scripts\/[\w-]+/g)) offenders.push(`${name}: ${match[0]}`);
  }
  assert.deepEqual(offenders, [],
    `技能里还写着引擎脚本命令/路径：\n${offenders.join('\n')}`);
});

test('七份技能不再出现旧档位与旧层级词', () => {
  const stale = ['初步理解', '能独立应用', '需要复习', '已通过项目验证',
    'L1 理解', 'L2 改造', 'L3 排错', 'L4 应用', '评估题', '课型限层级'];
  const offenders = [];
  for (const name of OWNED) {
    for (const word of stale) {
      if (sources.get(name).includes(word)) offenders.push(`${name}: ${word}`);
    }
  }
  assert.deepEqual(offenders, [], `旧词表残留在技能里：${offenders.join('、')}`);
});

test('layered-practice 的四层与四种题型与代码词表逐字对齐', () => {
  const text = sources.get('layered-practice');
  assert.ok(text, '技能目录里没有 layered-practice');
  for (const layer of LAYERS) {
    assert.ok(text.includes(`**${layer}**`), `layered-practice 少了四层里的「${layer}」`);
    assert.ok(text.includes(LAYER_RULES[layer].display),
      `layered-practice 的「${layer}」通过标准与 LAYER_RULES 不一致：${LAYER_RULES[layer].display}`);
  }
  for (const kind of QUESTION_KINDS) {
    assert.ok(text.includes(`**${kind}**`), `layered-practice 少了四种题型里的「${kind}」`);
    for (const field of QUESTION_KIND_SHAPES[kind].required) {
      assert.ok(text.includes(field), `「${kind}」的必备字段 ${field} 没写进 layered-practice`);
    }
    for (const layer of QUESTION_RULES[kind].layers) {
      assert.ok(new RegExp(`\\*\\*${kind}\\*\\*[^\\n]*${layer}`).test(text),
        `layered-practice 里「${kind}」没有标出它服务「${layer}」`);
    }
  }
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas', 'question.schema.json'), 'utf8'));
  assert.deepEqual(schema.properties.kind.enum, [...QUESTION_KINDS],
    'schema 的 kind.enum 与 rules.ts 的 QUESTION_KINDS 分叉了');
});

test('evidence-check 的证据资格清单与代码常量逐条对齐', () => {
  const text = sources.get('evidence-check');
  for (const kind of EVIDENCE_BY_TRUST) {
    assert.ok(text.includes(kind), `evidence-check 少了可信度排序里的「${kind}」`);
  }
  for (const kind of NON_INDEPENDENT_EVIDENCE) {
    assert.ok(text.includes(kind), `evidence-check 少了排除清单里的「${kind}」`);
  }
});

test('角色参考资料、双入口与工作区模板不能引用退役工具或安装命令', () => {
  const scanned = [];
  for (const dir of ['skills/roles', 'skills/liangsheng', 'templates']) {
    const base = path.join(ROOT, dir);
    for (const relative of fs.readdirSync(base, { recursive: true })) {
      const file = path.join(base, relative);
      const name = dir + '/' + relative.split(path.sep).join('/');
      if (dir === 'skills/roles' && !name.includes('/references/')) continue;
      if (!fs.statSync(file).isFile()) continue;
      scanned.push(name);
      assert.doesNotMatch(fs.readFileSync(file, 'utf8'),
        /studymate_|\bstudymate(?:\.mjs)?["']?\s+install\b|render_summary_map\.py/, name);
    }
  }
  assert.ok(scanned.includes('templates/reference/RESOURCES.md'));
  const guide = 'skills/roles/learning-system/references/tools.md';
  assert.ok(scanned.includes(guide));
  const text = fs.readFileSync(path.join(ROOT, guide), 'utf8');
  assert.doesNotMatch(text, /DSH|Codex|ChatGPT Work|两个适配器/i);
  for (const cli of ['build-antigravity', 'export', 'summary-map', 'sanitize-svg', 'handoff-check', 'handoff-apply']) {
    assert.ok(text.includes('studymate.mjs" ' + cli + ' '), cli);
  }
});

test('每日学习手册显式传工作区，双入口参数边界与前置字段对齐代码', () => {
  for (const rel of [
    'skills/roles/layered-practice/references/daily-study.md',
    'skills/roles/lesson-design/references/daily-study.md',
  ]) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.doesNotMatch(text, /`studymate export`/, `${rel} 不应保留裸 studymate export`);
    assert.match(text, /`studymate export --workspace <学习工作区>`/, `${rel} 应显式传 --workspace`);
  }

  const learningSkill = fs.readFileSync(path.join(ROOT, 'skills/liangsheng/liangsheng-learning/SKILL.md'), 'utf8');
  assert.match(learningSkill, /build-antigravity.*--output <目录>.*--install.*两者互斥/);

  const dispatchRef = fs.readFileSync(path.join(ROOT, 'skills/liangsheng/liangsheng-learning/references/dispatch-and-sync.md'), 'utf8');
  const handoffRef = fs.readFileSync(path.join(ROOT, 'skills/liangsheng/liangsheng-tutor/references/handoff-template.md'), 'utf8');
  const tutorSkill = fs.readFileSync(path.join(ROOT, 'skills/liangsheng/liangsheng-tutor/SKILL.md'), 'utf8');
  assert.match(dispatchRef, /^required_prerequisites:\s*\[\]/m, 'dispatch-and-sync.md 模板应使用 required_prerequisites');
  assert.doesNotMatch(dispatchRef, /^prerequisites:\s*\[\]/m, 'dispatch-and-sync.md 模板不应使用裸 prerequisites');
  assert.match(handoffRef, /^required_prerequisites:\s*\[\]/m, 'handoff-template.md 模板应使用 required_prerequisites');
  assert.match(handoffRef, /校验阻断/, 'handoff-template.md 应说明错误断点后缀会触发校验阻断');
  assert.doesNotMatch(handoffRef, /漏扫/, 'handoff-template.md 不应残留错误“漏扫”说法');
  assert.match(tutorSkill, /校验阻断/, 'liangsheng-tutor/SKILL.md 应说明错误断点后缀会触发校验阻断');
  assert.doesNotMatch(tutorSkill, /漏扫/, 'liangsheng-tutor/SKILL.md 不应残留错误“漏扫”说法');
});
