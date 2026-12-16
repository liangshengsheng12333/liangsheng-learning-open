import vm from 'node:vm';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { main } from '../../bin/studymate.mjs';
import { parseYaml } from '../../lib/util/yaml.ts';
import { hasMathInProse } from '../../lib/util/math.ts';
import { validateAgainstSchema } from '../../lib/core/schema.ts';
import { readLibrary } from '../../lib/data/library.ts';
import { attemptsVersion, readAttempts, writeAttempts } from '../../lib/data/attempts.ts';
import { readReference, referenceVersion, writeReference } from '../../lib/data/reference.ts';
import { isDirectPath } from '../../lib/util/paths.ts';
import { planExport } from '../../lib/export/plan.ts';
import { resolveOutDir, writeUnder } from '../../lib/export/run.ts';
import * as maps from '../../lib/export/summary-map.ts';
import { fakeReactRoot, writeExportWorkspace } from './fixtures/export_workspace.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const read = file => fs.readFileSync(file, 'utf8');
function temporary(t) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'studymate-cli-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
async function cli(args, status = 0, env = {}) {
  const { log } = console;
  const { exitCode } = process;
  const previous = process.env.STUDYMATE_REACT_DIR;
  const lines = [];
  try {
    if (env.STUDYMATE_REACT_DIR) process.env.STUDYMATE_REACT_DIR = env.STUDYMATE_REACT_DIR;
    process.exitCode = 0;
    console.log = line => lines.push(line);
    await main([...args, '--json']);
    assert.equal(process.exitCode, status, lines.join('\n'));
    assert.equal(lines.length, 1);
    return JSON.parse(lines[0]);
  } finally {
    console.log = log;
    process.exitCode = exitCode;
    if (previous === undefined) delete process.env.STUDYMATE_REACT_DIR;
    else process.env.STUDYMATE_REACT_DIR = previous;
  }
}

test('离线数据内嵌思维模型，切换单科只清理清单中未修改的旧图', async t => {
  const workspace = temporary(t);
  const env = { STUDYMATE_REACT_DIR: fakeReactRoot(workspace) };
  const { subjectDir } = writeExportWorkspace(workspace, { math: false });
  writeExportWorkspace(workspace, { slug: 'other', math: false });
  const out = path.join(workspace, 'export');
  const model = path.join(subjectDir, 'reference', '思维模型');
  fs.mkdirSync(model);
  fs.writeFileSync(path.join(model, '图.svg'), '<svg><text>模型正文</text></svg>');
  fs.writeFileSync(path.join(subjectDir, 'reference', '错题本.md'), read(path.join(root, 'templates/reference/ERROR_BOOK.md')));
  const src = path.join(subjectDir, 'assets/img/pool');
  fs.writeFileSync(path.join(src, 'old.png'), 'old');
  fs.writeFileSync(path.join(src, 'edited.png'), 'old');
  const command = ['export', '--workspace', workspace];
  await cli(command, 0, env);
  const pool = path.join(out, 'assets/demo/assets/img/pool');
  const other = path.join(out, 'assets/other/assets/img/pool/dot.png');
  assert.ok(fs.existsSync(other));
  fs.writeFileSync(path.join(pool, 'private.png'), 'mine');
  fs.writeFileSync(path.join(pool, 'edited.png'), 'new');
  for (const name of ['edited.png', 'old.png']) fs.unlinkSync(path.join(src, name));
  await cli([...command, '--subject', 'demo'], 0, env);
  const data = read(path.join(out, 'data.js'));
  assert.match(data, /思维模型\/图\.svg/);
  assert.match(data, /模型正文/);
  assert.equal(fs.existsSync(other), false);
  assert.equal(fs.existsSync(path.join(pool, 'old.png')), false);
  assert.equal(read(path.join(pool, 'private.png')), 'mine');
  assert.equal(read(path.join(pool, 'edited.png')), 'new');
  assert.ok(fs.existsSync(path.join(pool, 'dot.png')));
  assert.equal(fs.existsSync(path.join(out, 'assets/katex')), false);
});

test('模板能直接追加缩进条目，勾选框不触发数学排版', () => {
  for (const file of ['records/MEMORY.yaml', 'records/subject-MEMORY.yaml', 'personas/registry.yaml']) {
    const source = read(path.join(root, 'templates', file));
    const initial = parseYaml(source);
    const section = file.startsWith('records') ? '积累' : 'subjects';
    assert.ok(Object.hasOwn(initial, section));
    assert.deepEqual(parseYaml(source + '\n  demo: "mentor"\n'), { ...initial, [section]: { demo: 'mentor' } });
    if (initial.personas) {
      const mentor = initial.personas.mentor;
      assert.ok(mentor.controller_voice_hint.length > 0 && mentor.controller_voice_hint.length <= 150);
      assert.match(mentor.lore_file, /lore\/.+\.md$/);
      assert.doesNotMatch(mentor.written_tone_hint, /紧随.*比喻/);
    }
  }
  assert.equal(hasMathInProse(read(path.join(root, 'templates/reference/ERROR_BOOK.md'))), false);
  const ignore = read(path.join(root, 'templates/records/workspace.gitignore')).split(/\r?\n/);
  for (const line of ['export/', '.learning/local-env.yaml', '.learning/subjects/*/.stage/', '.DS_Store', 'Thumbs.db']) {
    assert.ok(ignore.includes(line));
  }
});

test('导图共用结构校验与布局校验，写入前拒绝坏数据', t => {
  const schema = JSON.parse(read(path.join(root, 'schemas/summary-map.schema.json')));
  for (const [data, valid] of [
    [{ branches: [{ error: '错题', fix: '订正' }] }, true],
    [{ date: '2026-01-01', title: '导图', branches: [{ side: 'right', error: { reason: '原因' } }] }, true],
    [{ nodes: [] }, false], [{ branches: [] }, false], [{ branches: [{ side: 'up' }] }, false],
    [{ branches: [{ error: 0 }] }, false], [{ branches: [{}], date: '2026-02-30' }, false],
    [{ branches: [{}], title: false }, false],
  ]) {
    assert.equal(validateAgainstSchema(data, schema).length === 0, valid, JSON.stringify(data));
    for (const fn of [maps.validateSummaryMapInput, maps.renderSummaryMapSvg]) {
      if (valid) assert.doesNotThrow(() => fn(data));
      else assert.throws(() => fn(data));
    }
  }
  const dir = temporary(t);
  const file = path.join(dir, 'data.json');
  const output = path.join(dir, 'out.svg');
  const rendered = maps.renderSummaryMapSvg({
    date: '2026-01-02', branches: [{ nodes: ['核心点'] }, {}, {}, { side: 'left' }, { side: 'left' }, { side: 'left' }],
  });
  assert.match(rendered, /2026-01-02/);
  assert.match(rendered, /核心点/);
  for (const branches of [Array(7).fill({}), Array(4).fill({ side: 'left' }), [{ side: 'wrong' }]]) {
    fs.writeFileSync(file, JSON.stringify({ branches }));
    assert.throws(() => maps.writeSummaryMapSvg(file, output));
    assert.equal(fs.existsSync(output), false);
  }
});

test('sanitize-svg 清洗嵌套节点、文本与样式，重复执行结果稳定', async t => {
  const dir = temporary(t);
  const file = path.join(dir, 'input.svg');
  const out = path.join(dir, 'model.svg');
  fs.writeFileSync(file, '<svg width="100%" viewBox="-2,0,640,480" onload="x()">'
    + '<script>if(a < b) x()</script><g opacity="0"><g><text>gone</text></g></g>'
    + '<g data-step="3-3">gone</g><path style="opacity: 0;"/><path opacity="0.42"/>'
    + '<a href="java&#115;cript:x"><text style="opacity: 0.42;fill:var(--ink)" title="a & b">'
    + 'a && b &amp; &lt; &#123; &#x1F600;</text></a><rect fill="var(--custom, #abc)"/></svg>');
  const result = await cli(['sanitize-svg', file, out]);
  const svg = read(out);
  assert.equal(result.output, out);
  assert.equal(result.bytes, Buffer.byteLength(svg));
  assert.equal(result.width, 640);
  assert.equal(result.height, 480);
  assert.ok(result.fixesApplied.length);
  for (const token of ['xmlns="http://www.w3.org/2000/svg"', 'width="640"', 'height="480"', 'opacity="1"',
    'a &amp; b', 'a &amp;&amp; b &amp; &lt; &#123; &#x1F600;', '#1e293b', '#abc']) assert.ok(svg.includes(token), token);
  assert.doesNotMatch(svg, /gone|<script|onload|href|var\(|opacity:\s*0|<path style/);
  await cli(['sanitize-svg', '--input', out, '--in-place']);
  assert.equal(read(out), svg);
  await cli(['sanitize-svg', '--input', file, '--output', out]);
  assert.equal(read(out), svg);
  await cli(['sanitize-svg', file], 1);
  for (const bad of ['<html/>', '<svg><g></svg>', '<svg/><svg/>', '<svg a="a<b"/>', '<svg>2 < 3</svg>']) {
    fs.writeFileSync(file, bad);
    await cli(['sanitize-svg', file, '--in-place'], 1);
    assert.equal(read(file), bad);
  }
});

test('SVG 保留静态外文内容和局部引用，补全画布，去掉交互与嵌入对象', async t => {
  const dir = temporary(t);
  const file = path.join(dir, 'static.svg');
  fs.writeFileSync(file, '<svg width="550px" height="250"><use xlink:href="#shape"/>'
    + '<foreignObject><div xmlns="http://www.w3.org/1999/xhtml" onclick="x()">说明 & 注释<iframe src="x"/></div></foreignObject>'
    + '<style>.card{fill:var(--foo,var(--card));opacity:.42}</style><text fill="var(--foo, rgb(16,32,48))">正文</text></svg>');
  await cli(['sanitize-svg', file, '--in-place']);
  const output = read(file);
  assert.match(output, /viewBox="0 0 550 250"/);
  assert.match(output, /xlink:href="#shape"/);
  assert.match(output, /xmlns:xlink=/);
  assert.match(output, /说明 &amp; 注释/);
  assert.match(output, /fill:#f8fafc;opacity:1/);
  assert.match(output, /fill="#102030"/);
  assert.doesNotMatch(output, /onclick|iframe/);
});

test('sanitize-svg 语义色表不撞色、引号局部 url 放行且文本节点保留字面 var(--)', async t => {
  const dir = temporary(t);
  const file = path.join(dir, 'theme.svg');
  fs.writeFileSync(file, '<svg width="320" height="200">'
    + '<defs><linearGradient id="g"><stop stop-color="var(--primary)"/></linearGradient></defs>'
    + '<rect id="bg" fill="var(--background)" stroke="var(--card-border)"/>'
    + '<rect id="fg" fill="var(--foreground)" stroke="var(--border)"/>'
    + '<rect id="card" fill="var(--card)" stroke="var(--card-foreground)"/>'
    + '<rect id="muted" fill="var(--muted)" stroke="var(--muted-foreground)"/>'
    + '<rect id="status" fill="var(--success)" stroke="var(--warning)" color="var(--error)"/>'
    + '<rect id="danger" fill="var(--danger)" stroke="var(--accent)"/>'
    + '<rect id="c1" fill="var(--chart-1)"/><rect id="c2" fill="var(--chart-2)"/>'
    + '<rect id="c3" fill="var(--chart-3)"/><rect id="c4" fill="var(--chart-4)"/>'
    + '<rect id="c5" fill="var(--chart-5)"/><rect id="c6" fill="var(--chart-6)"/>'
    + '<rect id="fb1" fill="var(--theme-muted-foreground)" stroke="var(--theme-card-border)"/>'
    + '<rect id="fb2" fill="var(--theme-background)" stroke="var(--theme-foreground)"/>'
    + '<rect id="local1" style=\'fill: url("#g")\'/>'
    + '<rect id="local2" style="fill: url(&quot;#g&quot;)"/>'
    + '<rect id="local3" style="fill: url(&apos;#g&apos;)"/>'
    + '<style>.bar{fill:var(--chart-2);stroke:url("#g")}</style>'
    + '<text fill="var(--foreground)">var(--demo)</text>'
    + '</svg>');
  await cli(['sanitize-svg', file, '--in-place']);
  const output = read(file);
  const expected = [
    'id="bg" fill="#ffffff" stroke="#cbd5e1"',
    'id="fg" fill="#0f172a" stroke="#cbd5e1"',
    'id="card" fill="#f8fafc" stroke="#0f172a"',
    'id="muted" fill="#f1f5f9" stroke="#64748b"',
    'id="status" fill="#16a34a" stroke="#d97706" color="#dc2626"',
    'id="danger" fill="#dc2626" stroke="#2563eb"',
    'id="fb1" fill="#64748b" stroke="#cbd5e1"',
    'id="fb2" fill="#ffffff" stroke="#0f172a"',
    'id="local1" style="fill: url(&quot;#g&quot;)"',
    'id="local2" style="fill: url(&quot;#g&quot;)"',
    'id="local3" style="fill: url(&apos;#g&apos;)"',
    '.bar{fill:#0d9488;stroke:url("#g")}',
    '<text fill="#0f172a">var(--demo)</text>',
  ];
  for (const snippet of expected) assert.ok(output.includes(snippet), snippet);
  const charts = ['#2563eb', '#0d9488', '#d97706', '#7c3aed', '#e11d48', '#0284c7'];
  assert.equal(new Set(charts).size, 6);
  for (let i = 0; i < charts.length; i++) {
    assert.ok(output.includes(`id="c${i + 1}" fill="${charts[i]}"`), `chart-${i + 1}`);
  }
  fs.writeFileSync(file, '<svg><rect style="fill: url(&quot;javascript:alert(1)&quot;)"/></svg>');
  const stripped = await cli(['sanitize-svg', file, '--in-place']);
  assert.ok(stripped.fixesApplied.includes('unsafe'));
  assert.doesNotMatch(read(file), /javascript:|style=/i);
  for (const dangerous of [
    '<svg><rect style=\'fill: url("http://evil.example/x")\'/></svg>',
    '<svg><style>.bad{fill:url("javascript:alert(1)")}</style></svg>',
    '<svg><rect style="width: expression(alert(1))"/></svg>',
    '<svg><rect fill="var(--unclosed"/></svg>',
  ]) {
    fs.writeFileSync(file, dangerous);
    await cli(['sanitize-svg', file, '--in-place'], 1);
  }
});

function lesson(t) {
  const workspace = temporary(t);
  const subject = path.join(workspace, '.learning/subjects/demo');
  const dir = path.join(subject, 'handoffs');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'n-handoff.md');
  function put(name, extra = '', status = 'completed', body = '') {
    fs.writeFileSync(path.join(dir, name), '---\nworkspace: "X:/old"\nsubject: demo\nnode_id: n\nstatus: '
      + status + '\n' + extra + '\n---\n' + body);
  }
  const run = (action, code) => cli(['handoff-' + action, '--workspace', workspace, '--file', file], code);
  return { dir, file, put, run, progress: path.join(subject, 'progress.yaml') };
}

test('跨设备交接先核验再归档，汇总断点，不覆盖同名归档', async t => {
  const { dir, file, put, run } = lesson(t);
  const archive = path.join(dir, 'archive');
  fs.mkdirSync(archive);
  fs.writeFileSync(path.join(archive, 'n-handoff.md'), '历史记录');
  const slice = 'part: full\ntotal_parts: ["full"]\nhandoff_batch: alpha';
  put('n-handoff.md', slice + '\ndispatch_file: handoffs/dispatch-n.md');
  put('dispatch-n.md', slice, 'dispatch');
  put('n-checkpoint.md', slice + '\nmistakes: [M1]\nevidence: [E1]', 'checkpoint', '错因 M2');
  const check = await run('check');
  assert.equal(check.ok, true);
  assert.ok(check.warnings.some(w => w.includes('workspace')));
  for (const token of ['M1', 'M2', 'E1']) assert.ok(JSON.stringify(check.checkpoints).includes(token));
  assert.ok(fs.existsSync(file));
  assert.deepEqual(check.archived, []);
  const applied = await run('apply');
  assert.equal(applied.archived.length, 3);
  assert.deepEqual(fs.readdirSync(dir), ['archive']);
  assert.equal(fs.readdirSync(archive).length, 4);
  assert.equal(read(path.join(archive, 'n-handoff.md')), '历史记录');
});

test('切片、批次、状态、缺失前置和同日复验均拦在归档前', async t => {
  const { dir, put, run } = lesson(t);
  for (const [fields, status = 'completed', expected = 'blocked'] of [
    ['part: 3\ntotal_parts: 2'], ['part: 1\ntotal_parts: 2'], ['part: 2\ntotal_parts: 2'],
    ['part: 1.5\ntotal_parts: 2'], ['', 'checkpoint'], ['required_prerequisites: [a]\nverified_prerequisites: [b]'],
    ['required_prerequisites:\n  - id: a\n    point: x\n  - id: a\n    point: y\nverified_prerequisites:\n  - id: a\n    point: x\n    passed: true'],
    ['session_date: "2026-12-01"\nrequired_prerequisites: [a]\nverified_prerequisites:\n  - point: a\n    verified_at: "2026-12-01T12:00:00Z"\n    passed: true', 'completed', 'needs_delayed_recheck'],
  ]) {
    put('n-handoff.md', fields, status);
    for (const action of ['check', 'apply']) {
      const result = await run(action, 1);
      assert.equal(result.status, expected);
      assert.equal(result.ok, false);
      assert.deepEqual(result.archived, []);
      assert.deepEqual(fs.readdirSync(dir), ['n-handoff.md']);
    }
  }
  put('n-handoff.md', 'part: 2\ntotal_parts: 2\nhandoff_batch: new');
  put('n-p1-handoff.md', 'part: 1\ntotal_parts: 2\nhandoff_batch: old');
  assert.match((await run('apply', 1)).errors.join(), /handoff_batch/);
  assert.equal(fs.readdirSync(dir).length, 2);
  put('n-p1-handoff.md', 'part: 1\ntotal_parts: 2\nhandoff_batch: new\nverified_prerequisites: [a]');
  put('n-handoff.md', 'part: 2\ntotal_parts: 2\nhandoff_batch: new\nrequired_prerequisites: [a]');
  assert.equal((await run('apply')).archived.length, 2);
});

test('前置失败只报告降级建议，保留进度和待办原文', async t => {
  const { progress, put, run, file } = lesson(t);
  const before = 'nodes:\n  a:\n    status: 已学完\n    notes: 保留\n';
  fs.writeFileSync(progress, before);
  put('n-handoff.md', 'verified_prerequisites:\n  - id: a\n    passed: false');
  const result = await run('apply', 1);
  assert.deepEqual(result.downgrades, [{ node_id: 'a', from: '已学完', to: '学习中' }]);
  assert.equal(read(progress), before);
  assert.ok(fs.existsSync(file));
});

test('延迟核验支持结构化核心点，旧归档不参与当前批次', async t => {
  const { dir, put, run } = lesson(t);
  fs.mkdirSync(path.join(dir, 'archive'));
  put('archive/old-handoff.md', 'handoff_batch: stale');
  put('n-handoff.md', 'handoff_batch: current\nrequired_prerequisites: [a, b]\n'
    + 'verified_prerequisites:\n  - a\n  - point: b\n    error_date: "2026-12-01"\n    verified_at: "2026-12-02"\n    passed: true');
  assert.equal((await run('apply')).archived.length, 1);
});

test('进度按明确请求更新，归档中途失败时恢复原始字节和待办文件', async t => {
  const { dir, progress, put, run } = lesson(t);
  const before = 'updated_at: "2026-01-01T10:00:00Z"\r\nnodes:\r\n  a:\r\n    status: 学习中\r\n'
    + '  n:\r\n    status: 学习中 # 备注\r\n    notes: 保留\r\nproject:\r\n  current: n\r\n';
  fs.writeFileSync(progress, before);
  put('n-handoff.md', 'update_progress: true\nevidence_kind: 运行结果');
  put('n-checkpoint.md', 'mistakes: [M1]', 'checkpoint');
  assert.equal((await run('check')).ok, true);
  assert.equal(read(progress), before);
  const rename = fs.renameSync;
  const stub = t.mock.method(fs, 'renameSync', (from, to) => {
    if (from === path.join(dir, 'n-handoff.md')) throw new Error('归档中断');
    rename(from, to);
  });
  const failed = await run('apply', 1);
  stub.mock.restore();
  assert.match(failed.errors.join(), /归档中断/);
  assert.equal(read(progress), before);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'archive')), []);
  assert.ok(fs.existsSync(path.join(dir, 'n-checkpoint.md')));
  const success = await run('apply');
  assert.equal(success.progressUpdated, true);
  assert.equal(success.archived.length, 2);
  const after = read(progress);
  assert.ok(after.includes('已学完 # 备注\r\n'));
  assert.deepEqual(parseYaml(after).nodes, { a: { status: '学习中' }, n: { status: '已学完', notes: '保留' } });
});

test('不能从 archive/ 反向归档，也不能使用其他科目的交接稿', async t => {
  const { dir, run, file } = lesson(t);
  fs.writeFileSync(file, '---\nsubject: other\nnode_id: n\nstatus: completed\n---');
  assert.equal((await run('apply', 1)).ok, false);
  assert.deepEqual(fs.readdirSync(dir), ['n-handoff.md']);
  const archived = path.join(dir, 'archive/n-handoff.md');
  fs.mkdirSync(path.dirname(archived));
  fs.writeFileSync(archived, '---\nsubject: demo\nnode_id: n\nstatus: completed\n---');
  const result = await cli(['handoff-apply', '--workspace', path.resolve(dir, '../../../..'), '--file', archived], 1);
  assert.equal(result.ok, false);
  assert.ok(fs.existsSync(archived));
});

test('非数字 lesson_number 同值不误报，异值或混合空串仍拦截', async t => {
  const { dir, put, run } = lesson(t);
  put('n-handoff.md', 'part: 2\ntotal_parts: 2\nlesson_number: "L01"');
  put('n-p1-handoff.md', 'part: 1\ntotal_parts: 2\nlesson_number: " L01 "');
  put('dispatch-n.md', 'part: 2\ntotal_parts: 2\nlesson_number: "L01"', 'dispatch');
  const ok = await run('check');
  assert.equal(ok.ok, true, ok.errors.join('; '));

  put('n-p1-handoff.md', 'part: 1\ntotal_parts: 2\nlesson_number: "L02"');
  const diff = await run('check', 1);
  assert.match(diff.errors.join(), /lesson_number/);

  put('n-handoff.md', 'part: 2\ntotal_parts: 2\nlesson_number: 3');
  put('n-p1-handoff.md', 'part: 1\ntotal_parts: 2\nlesson_number: "03"');
  put('dispatch-n.md', 'part: 2\ntotal_parts: 2\nlesson_number: "3"', 'dispatch');
  assert.equal((await run('check')).ok, true);

  put('n-handoff.md', 'part: 2\ntotal_parts: 2\nlesson_number: 0');
  put('n-p1-handoff.md', 'part: 1\ntotal_parts: 2\nlesson_number: ""');
  assert.match((await run('check', 1)).errors.join(), /lesson_number/);
  assert.equal(fs.readdirSync(dir).length, 3);
});

test('sanitize-svg 拦截 <style> 分段拼接、CSS 注释/转义绕过与非局部 url 属性', async t => {
  const dir = temporary(t);
  const file = path.join(dir, 'bypass.svg');
  for (const dangerous of [
    '<svg><style>.a{background:image-set("external.png" 1x)}</style></svg>',
    '<svg><rect style="background:-webkit-image-set(&quot;external.png&quot; 1x)"/></svg>',
    '<svg><rect style="background:src(&quot;external.png&quot;)"/></svg>',
    '<svg><style>.a{background:im/**/age-set("external.png" 1x)}</style></svg>',
    '<svg><style>.a{fill:u<!-- -->rl(https://evil.example/a)}</style></svg>',
    '<svg><style><![CDATA[u]]>rl(https://evil.example/b)</style></svg>',
    '<svg><style>@im<!-- -->port "https://evil.example/c.css";</style></svg>',
    '<svg><style>.a{fill:u/**/rl(https://evil.example/d)}</style></svg>',
    '<svg><style>.a{fill:\\75rl(https://evil.example/e)}</style></svg>',
    '<svg><style>.a{fill:\\000075 rl(https://evil.example/f)}</style></svg>',
    '<svg><style>@\\69mport "https://evil.example/g.css";</style></svg>',
    '<svg><rect style="fill: \\75rl(https://evil.example/h)"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><style>.a{content:"/*";background:url(https://evil.test/x);content:"*/"}</style></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><rect style=\'content:"/*";background:url(https://evil.test/x);content:"*/"\'/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><rect style=\'content:"&#47;*";background:\\75rl(https://evil.test/x);content:"*&#47;"\'/></svg>',
  ]) {
    fs.writeFileSync(file, dangerous);
    await cli(['sanitize-svg', file, '--in-place'], 1);
  }
  fs.writeFileSync(
    file,
    '<svg width="100" height="100">'
    + '<defs><linearGradient id="g"/></defs>'
    + '<rect id="ok" fill="url(#g)" clip-path="url(#g)"/>'
    + '<rect id="bad" fill="url(https://evil.example/x#g)" stroke="url(http://evil.example/s)"'
    + ' filter="url(https://evil.example/f#x)" mask="url(https://evil.example/m#x)"'
    + ' clip-path="url(https://evil.example/c#x)" marker-end="url(https://evil.example/k#x)"'
    + ' cursor="url(https://evil.example/a.cur), auto"/>'
    + '</svg>',
  );
  const res = await cli(['sanitize-svg', file, '--in-place']);
  const out = read(file);
  assert.ok(res.fixesApplied.includes('unsafe'));
  assert.ok(out.includes('id="ok" fill="url(#g)" clip-path="url(#g)"'));
  assert.doesNotMatch(out, /evil\.example|filter=|mask=|marker-end=|cursor=/);
});

test('handoff 修复：date 同日延迟复验拦截、忽略同目录损坏草稿、回滚异常仍恢复 progress', async t => {
  const { dir, progress, put, run } = lesson(t);
  // 1) 仅写 date（无 session_date）+ 同日 error_date 仍须进入 needs_delayed_recheck
  put(
    'n-handoff.md',
    'date: "2026-12-01"\nrequired_prerequisites: [a]\nverified_prerequisites:\n  - point: a\n    error_date: "2026-12-01"\n    passed: true',
  );
  const sameDay = await run('check', 1);
  assert.equal(sameDay.status, 'needs_delayed_recheck');
  assert.equal(sameDay.ok, false);

  // 2) 同目录其他节点的无 frontmatter / 损坏 YAML 草稿跳过告警，不阻断当前正常节点；
  //    但当前节点自身损坏的断点（按文件名或首部 node_id 归属当前节点）必须进 errors 阻断，避免静默丢失断点
  fs.writeFileSync(path.join(dir, 'other-handoff.md'), '没有 frontmatter 的草稿正文\n');
  fs.writeFileSync(path.join(dir, 'broken-checkpoint.md'), '---\nfoo: *alias\n---\n');
  put('n-handoff.md', 'part: 1\ntotal_parts: 1');
  const checked = await run('check');
  assert.equal(checked.ok, true, checked.errors.join('; '));
  assert.ok(checked.warnings.some(w => w.includes('other-handoff.md')));
  assert.ok(checked.warnings.some(w => w.includes('broken-checkpoint.md')));

  // 2a) 当前节点自身损坏断点（缺闭合 ---，按文件名命中 node_id=n）必须阻断
  const ownBrokenByName = path.join(dir, '0002-n-full-checkpoint.md');
  fs.writeFileSync(ownBrokenByName, '---\nsubject: demo\n未闭合 frontmatter\n');
  const blockedByName = await run('check', 1);
  assert.equal(blockedByName.ok, false);
  assert.ok(blockedByName.errors.some(e => e.includes('0002-n-full-checkpoint.md')), blockedByName.errors.join('; '));
  fs.unlinkSync(ownBrokenByName);

  // 2b) 文件名不含 node_id 但首部声明了当前 node_id 且 YAML 损坏的断点同样必须阻断
  const ownBrokenByHeader = path.join(dir, 'draft-checkpoint.md');
  fs.writeFileSync(ownBrokenByHeader, '---\nsubject: demo\nnode_id: n\nbad: *alias\n---\n');
  const blockedByHeader = await run('check', 1);
  assert.equal(blockedByHeader.ok, false);
  assert.ok(blockedByHeader.errors.some(e => e.includes('draft-checkpoint.md')), blockedByHeader.errors.join('; '));
  fs.unlinkSync(ownBrokenByHeader);

  fs.unlinkSync(path.join(dir, 'other-handoff.md'));
  fs.unlinkSync(path.join(dir, 'broken-checkpoint.md'));

  // 3) archive 回滚中某个 rename 抛错（模拟 Windows 锁文件）时仍须还原 progress.yaml 且重抛原始异常
  const before = 'updated_at: "2026-01-01T10:00:00Z"\nnodes:\n  n:\n    status: 学习中\nproject:\n  current: n\n';
  fs.writeFileSync(progress, before);
  put('n-handoff.md', 'update_progress: true\nevidence_kind: 运行结果');
  put('n-checkpoint.md', 'mistakes: [M1]', 'checkpoint');
  const realRename = fs.renameSync;
  const stub = t.mock.method(fs, 'renameSync', (from, to) => {
    if (from === path.join(dir, 'n-handoff.md')) throw new Error('原始归档中断');
    if (String(from).includes(`${path.sep}archive${path.sep}`)) throw new Error('回滚锁文件');
    realRename(from, to);
  });
  const failed = await run('apply', 1);
  stub.mock.restore();
  assert.match(failed.errors.join('; '), /原始归档中断/);
  assert.match(failed.errors.join('; '), /回滚锁文件/);
  assert.ok(failed.errors.join().includes(path.join(dir, 'archive', 'n-checkpoint.md')));
  assert.equal(read(progress), before, '回滚循环单条失败时也必须还原 progress.yaml');
});

test('课件精确匹配不碰撞后缀，且 attempts 支持原型键名与原子落盘', async t => {
  const rootDir = temporary(t);
  const workspace = path.join(rootDir, 'ws');
  const subjectDir = path.join(workspace, '.learning', 'subjects', 'demo');
  const lessonsDir = path.join(subjectDir, 'lessons');
  fs.mkdirSync(lessonsDir, { recursive: true });
  fs.mkdirSync(path.join(subjectDir, 'lab', '0002-basics'), { recursive: true });
  fs.writeFileSync(path.join(subjectDir, 'subject.yaml'), 'slug: demo\nname: 碰撞测试\n');
  fs.writeFileSync(
    path.join(subjectDir, 'curriculum.yaml'),
    'nodes:\n  - id: intro-basics\n    title: 导论\n  - id: basics\n    title: 基础\n',
  );
  fs.writeFileSync(path.join(lessonsDir, '0001-intro-basics.md'), '# 导论\n');
  fs.writeFileSync(path.join(lessonsDir, '0002-basics.md'), '# 基础\n');
  fs.writeFileSync(path.join(lessonsDir, '0002-basics.quiz.json'), '{"基础":[{"q":"ok"}]}\n');

  const [subject] = readLibrary({ workspace }).subjects;
  const basicsNode = subject.nodes.find(n => n.id === 'basics');
  assert.equal(basicsNode.lesson, 'demo/0002-basics.md');
  assert.equal(basicsNode.number, '0002');
  assert.equal(basicsNode.lesson_md, '# 基础\n');

  // attempts 写到 0002-basics.json（而非 0001-basics.json），且原型键名不崩溃、无残留 .tmp
  const expectedVersion = attemptsVersion({ workspace, subject: 'demo', node: 'basics' });
  const questions = Object.create(null);
  questions.constructor = { 选: 0, 对: true };
  questions.toString = { 选: 1, 对: false };
  questions.__proto__ = { 选: 2, 对: true };
  const written = writeAttempts({
    workspace,
    subject: 'demo',
    node: 'basics',
    questions,
    expectedVersion,
    operationId: `proto-keys-${Date.now()}`,
  });
  assert.equal(written.ok, true);
  const attemptsDir = path.join(subjectDir, 'attempts');
  assert.deepEqual(fs.readdirSync(attemptsDir), ['0002-basics.json']);
  const reloaded = readAttempts({ workspace, subject: 'demo', node: 'basics' });
  assert.equal(Object.hasOwn(reloaded.data.题, 'constructor'), true);
  assert.equal(Object.hasOwn(reloaded.data.题, 'toString'), true);
  assert.equal(Object.hasOwn(reloaded.data.题, '__proto__'), true);
  assert.equal(reloaded.data.题.__proto__.上次结果.选, 2);
  const out = path.join(workspace, 'export');
  const payload = await cli(['export', '--workspace', workspace], 0, { STUDYMATE_REACT_DIR: fakeReactRoot(rootDir) });
  assert.ok(payload.ok);
  const window = {};
  vm.runInNewContext(read(path.join(out, 'data.js')), { window });
  const exported = window.__STUDYMATE_EXPORT__.library.subjects[0].nodes.find(n => n.id === 'basics').attempts.questions;
  assert.ok(Object.hasOwn(exported, '__proto__'));
  assert.equal(exported.__proto__.上次结果.选, 2);
  assert.equal(exported.上次结果, undefined);
});

test('实验课按派单和全部终稿合并前置，普通课保留字符串核验兼容性', async t => {
  const { put, run } = lesson(t);
  const part = 'part: "full"\ntotal_parts: ["full"]\n';
  const base = part + 'required_prerequisites: [b]\nverified_prerequisites: ';
  put('n-handoff.md', base + '[a, b]');
  assert.equal((await run('check')).ok, true);
  put('dispatch-n.md', part + 'kind: 实验\nrequired_prerequisites: [a]', 'dispatch');
  assert.equal((await run('check', 1)).status, 'blocked');
  const proof = key => '\n  - id: ' + key + '\n    passed: true\n    evidence: 独立复现\n    lesson_date: "2026-12-01"\n    verified_at: "2026-12-03"';
  for (const bad of ['', proof('a').replace('true', 'false'), proof('a').replace('独立复现', '" "'),
    proof('a').split('\n    verified_at')[0], proof('a').replace('\n    lesson_date: "2026-12-01"', ''),
    proof('a').replace('12-03', '02-30')]) {
    put('n-handoff.md', base + bad + proof('b'));
    assert.equal((await run('apply', 1)).status, 'blocked');
  }
  put('n-handoff.md', base + proof('a') + proof('b'));
  assert.equal((await run('apply')).archived.length, 2);
});

test('实验课逐个检查两个日期，不能用另一日期或 verified_at 覆盖同日复验', async t => {
  const { put, run } = lesson(t);
  for (const [session, date] of [['01', '02'], ['02', '01'], ['01', '01']]) {
    put('n-handoff.md', 'kind: 实验\nsession_date: "2026-12-' + session + '"\ndate: "2026-12-' + date + '"\n'
      + 'required_prerequisites: [a]\nverified_prerequisites:\n  - id: a\n    passed: true\n'
      + '    evidence: 独立操作\n    lesson_date: "2026-12-01"\n    verified_at: "2026-12-03"');
    assert.equal((await run('check', 1)).status, 'needs_delayed_recheck');
  }
});

test('节点文件名按完整 ID 归属，冲突声明、错误命名与损坏断点阻止归档', async t => {
  const { dir, put, run } = lesson(t);
  put('n-handoff.md');
  fs.writeFileSync(path.join(dir, 'n-other-checkpoint.md'), '---\nnode_id: n-other\nbad: *a\n---\nnode_id: n\n');
  fs.writeFileSync(path.join(dir, 'draft-checkpoint.md'), '正文\nnode_id: n\n');
  assert.equal((await run('check')).warnings.filter(w => w.includes('checkpoint')).length, 2);
  for (const [file, header] of [
    ['n-full-r2-checkpoint.md', 'node_id: other'],
    ['n-full-r2-checkpoint.md', 'node_id: other\nnode_id: n'],
    ['n-full-r2-checkpoint.md', 'node_id: n\nnode_id: other'],
    ['draft3-checkpoint.md', 'node_id: n\nnode_id: other'],
    ['0001-n-p1-checkpoint.md', 'node_id: other\nbad: *a'],
    ['draft2-checkpoint.md', 'node_id: other\nlesson_id: n\nbad: *a'],
    ['n-checkpoint-20261216.md', 'node_id: n'],
  ]) {
    const target = path.join(dir, file);
    fs.writeFileSync(target, '---\n' + header + '\nstatus: checkpoint\n---\n');
    const report = await run('apply', 1);
    assert.equal(report.status, 'blocked');
    assert.ok(report.errors.join().includes(file));
    fs.unlinkSync(target);
  }
});

test('日期和证据数组按类型校验，模拟断点不进入汇总，模板多切片可归档', async t => {
  const { put, run } = lesson(t);
  const parts = '\ntotal_parts: ["p1", "p2"]\n';
  put('n-p1-handoff.md', 'part: "p1"' + parts);
  put('n-handoff.md', 'part: "p2"' + parts);
  for (const invalid of ['session_date: "2026-02-30"', 'date: "2026-12-01T12:00:00Z"',
    'mistakes: [1]', 'evidence: example', 'simulated: true']) {
    put('n-p1-checkpoint.md', 'part: "p1"' + parts + invalid, 'checkpoint', '不可汇总');
    const blocked = await run('apply', 1);
    assert.deepEqual(blocked.checkpoints, []);
  }
  put('n-p1-checkpoint.md', 'part: "p1"' + parts + 'evidence: [E]', 'checkpoint');
  assert.equal((await run('apply')).archived.length, 3);
});

test('回滚进度失败回报两次异常及残留路径', async t => {
  const { progress, file, put, run } = lesson(t);
  fs.writeFileSync(progress, 'updated_at: "2026-01-01T10:00:00Z"\nnodes:\n  n:\n    status: 学习中\nproject:\n  current: n\n');
  put('n-handoff.md', 'update_progress: true\nevidence_kind: 运行结果');
  const rename = fs.renameSync;
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (from !== file) return rename(from, to);
    fs.writeFileSync(progress, '外部修改');
    throw new Error('中断归档');
  });
  const report = await run('apply', 1);
  assert.match(report.errors.join(), /中断归档/);
  assert.match(report.errors.join(), /其他窗口修改/);
  assert.ok(report.errors.join().includes(progress));
  assert.equal(read(progress), '外部修改');
});

test('归档移动前被并发替换的待办不会被误移或误删，且支持 EXDEV 跨设备安全回退', async t => {
  const { dir, file, put, run } = lesson(t);
  put('n-handoff.md');
  put('n-checkpoint.md', 'mistakes: [M1]', 'checkpoint');
  const rename = fs.renameSync;
  const swapStub = t.mock.method(fs, 'renameSync', (from, to) => {
    rename(from, to);
    if (from === path.join(dir, 'n-checkpoint.md')) {
      fs.renameSync(file, file + '.old');
      fs.writeFileSync(file, '并发写入');
    }
  });
  assert.equal((await run('apply', 1)).status, 'blocked');
  swapStub.mock.restore();
  assert.equal(read(file), '并发写入');
  assert.ok(fs.existsSync(path.join(dir, 'n-checkpoint.md')), '并发中断后已移走断点须回滚');
  assert.deepEqual(fs.readdirSync(path.join(dir, 'archive')), []);

  // EXDEV 跨设备回退：先独占写入目标再移除原文件
  fs.unlinkSync(file + '.old');
  put('n-handoff.md');
  const exdevStub = t.mock.method(fs, 'renameSync', () => {
    const err = new Error('cross-device link');
    err.code = 'EXDEV';
    throw err;
  });
  const ok = await run('apply');
  exdevStub.mock.restore();
  assert.equal(ok.status, 'ready');
  assert.equal(ok.archived.length, 2);
  assert.deepEqual(fs.readdirSync(dir), ['archive']);
});

test('实验前置历史日期取派单、进度和核验项的并集，逐个核心点核对', async t => {
  const { progress, put, run } = lesson(t);
  const item = '\n  - id: a\n    point: 递推';
  put('dispatch-n.md', 'kind: 实验\nrequired_prerequisites:' + item + '\n    lesson_date: "2026-12-01"', 'dispatch');
  fs.writeFileSync(progress, 'nodes:\n  a:\n    status: 已学完\n    completed_at: "2026-12-02T10:00:00Z"\n');
  const proof = 'verified_prerequisites:' + item + '\n    evidence: 手算\n    passed: true\n    verified_at: "2026-12-03"';
  put('n-handoff.md', 'date: "2026-12-02"\n' + proof);
  assert.equal((await run('check', 1)).status, 'needs_delayed_recheck');
  put('n-handoff.md', 'date: "2026-12-03"\n' + proof.replace('递推', '递归'));
  assert.equal((await run('check', 1)).status, 'blocked');
  put('n-handoff.md', 'date: "2026-12-03"\n' + proof);
  assert.equal((await run('check')).status, 'ready');
});

test('真实派单模板 prerequisites 与 curriculum.yaml 前置均纳入实验课强制核验，支持 verified_date/recheck_date/date', async t => {
  const { dir, put, run } = lesson(t);
  const subjectDir = path.dirname(dir);
  fs.writeFileSync(
    path.join(subjectDir, 'curriculum.yaml'),
    'nodes:\n  - id: n\n    title: 综合实验\n    kind: 实验\n    prerequisites: [c]\n',
  );
  // 真实派单模板使用 prerequisites: [a, b]（不含 required_prerequisites）
  put(
    'dispatch-0001-n-full.md',
    'kind: 实验\npart: "full"\ntotal_parts: ["full"]\nhandoff_batch: b1\nprerequisites: [a, b]',
    'dispatch',
  );
  const itemA = '\n  - id: a\n    passed: true\n    evidence: 独立跑通 A\n    lesson_date: "2026-12-01"\n    verified_date: "2026-12-03"';
  const itemB = '\n  - id: b\n    passed: true\n    evidence: 独立跑通 B\n    completed_date: "2026-12-01"\n    recheck_date: "2026-12-03"';
  const itemC = '\n  - id: c\n    passed: true\n    evidence: 独立跑通 C\n    date: "2026-12-01"\n    verified_at: "2026-12-03"';
  const common = 'part: "full"\ntotal_parts: ["full"]\nhandoff_batch: b1\ndispatch_file: handoffs/dispatch-0001-n-full.md\n';

  // 漏掉派单 prerequisites 中的 b 或 curriculum.yaml 中的 c 均必须阻断
  put('n-handoff.md', common + 'verified_prerequisites:' + itemA);
  const missingB = await run('check', 1);
  assert.equal(missingB.status, 'blocked');
  assert.match(missingB.errors.join('; '), /缺少前置核验：b/);
  assert.match(missingB.errors.join('; '), /缺少前置核验：c/);

  // 复验日与历史日同日（recheck_date === completed_date）必须进入 needs_delayed_recheck
  put('n-handoff.md', common + 'verified_prerequisites:' + itemA + itemB.replace('2026-12-03', '2026-12-01') + itemC);
  assert.equal((await run('check', 1)).status, 'needs_delayed_recheck');

  // 三项全部满足结构化证明 + 跨日复验时放行并归档
  put('n-handoff.md', common + 'verified_prerequisites:' + itemA + itemB + itemC);
  const applied = await run('apply');
  assert.equal(applied.status, 'ready');
  assert.equal(applied.archived.length, 2);
});

test('集中文件名解析：合法 checkpoint 节点 ID 不误拦、时间戳断点归属准确、非法终稿与伪装状态均拦截', async t => {
  const workspace = temporary(t);
  const dir = path.join(workspace, '.learning/subjects/demo/handoffs');
  fs.mkdirSync(dir, { recursive: true });
  const writeDoc = (name, nodeId, extra = '', status = 'completed', body = '') => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, `---\nsubject: demo\nnode_id: ${nodeId}\nstatus: ${status}\n${extra}\n---\n${body}`);
    return file;
  };
  const runFile = (action, file, code = 0) => cli(['handoff-' + action, '--workspace', workspace, '--file', file], code);

  // 1) 合法节点 ID 包含 checkpoint（checkpoint / model-checkpoint / model-checkpoint-save / model-checkpoint.v1）均正常放行
  for (const nodeId of ['checkpoint', 'model-checkpoint', 'model-checkpoint-save', 'model-checkpoint.v1']) {
    const batch = `batch-${nodeId}`;
    const sliceFields = `part: "full"\ntotal_parts: ["full"]\nhandoff_batch: ${batch}`;
    const dispatchName = `dispatch-0001-${nodeId}-full.md`;
    const cpName = `0001-${nodeId}-full-20261216-checkpoint.md`;
    const handoffName = `0001-${nodeId}-full-handoff.md`;
    writeDoc(dispatchName, nodeId, sliceFields, 'dispatch');
    writeDoc(cpName, nodeId, sliceFields + '\nerrors: [E1]\nevidence_summary: [S1]', 'checkpoint', '断点摘要');
    const handoffFile = writeDoc(handoffName, nodeId, sliceFields + `\ndispatch_file: handoffs/${dispatchName}`);
    const checked = await runFile('check', handoffFile, 0);
    assert.equal(checked.status, 'ready', `${nodeId}: ${checked.errors.join('; ')}`);
    assert.equal(checked.checkpoints.length, 1);
    const applied = await runFile('apply', handoffFile, 0);
    assert.equal(applied.archived.length, 3);
  }

  // 2) 时间戳损坏断点（缺闭合 ---，仅靠文件名 0002-n-p1-20261216-checkpoint.md 归属当前节点 n）必须阻断
  const nHandoff = writeDoc('0002-n-full-handoff.md', 'n', 'part: "full"\ntotal_parts: ["full"]');
  const brokenTsCp = path.join(dir, '0002-n-p1-20261216-checkpoint.md');
  fs.writeFileSync(brokenTsCp, '---\nsubject: demo\n未闭合 frontmatter\n');
  const blockedTs = await runFile('check', nHandoff, 1);
  assert.equal(blockedTs.status, 'blocked');
  assert.ok(blockedTs.errors.some(e => e.includes('0002-n-p1-20261216-checkpoint.md')), blockedTs.errors.join('; '));
  fs.unlinkSync(brokenTsCp);

  // 3) 断点文件声明 status: completed 必须拦截且不混入 checkpoints
  const disguisedCp = writeDoc('0002-n-full-checkpoint.md', 'n', 'part: "full"\ntotal_parts: ["full"]', 'completed');
  const blockedCp = await runFile('check', nHandoff, 1);
  assert.equal(blockedCp.status, 'blocked');
  assert.deepEqual(blockedCp.checkpoints, []);
  assert.ok(blockedCp.errors.some(e => e.includes('0002-n-full-checkpoint.md')), blockedCp.errors.join('; '));
  fs.unlinkSync(disguisedCp);

  // 4) 终稿文件名必须匹配交接格式且节点/切片与 frontmatter 一致
  const badName = writeDoc('notes.md', 'n');
  assert.equal((await runFile('check', badName, 1)).status, 'blocked');
  fs.unlinkSync(badName);
  const wrongNodeFile = writeDoc('other-handoff.md', 'n');
  assert.equal((await runFile('check', wrongNodeFile, 1)).status, 'blocked');
  fs.unlinkSync(wrongNodeFile);
  const wrongSliceFile = writeDoc('n-p1-handoff.md', 'n', 'part: 2\ntotal_parts: 2');
  assert.equal((await runFile('check', wrongSliceFile, 1)).status, 'blocked');
  fs.unlinkSync(wrongSliceFile);

  // 5) errors / evidence_summary 数组类型校验，以及 simulated 字符串 "true" 与重复 simulated 键拦截
  for (const badExtra of [
    'errors: [123]',
    'evidence_summary: "not-array"',
    'simulated: "true"',
    'simulated: "false"',
    'simulated: true\nsimulated: false',
  ]) {
    writeDoc('0002-n-full-handoff.md', 'n', 'part: "full"\ntotal_parts: ["full"]\n' + badExtra);
    assert.equal((await runFile('check', nHandoff, 1)).status, 'blocked', badExtra);
  }

  // 6) full/p1 与断点文件名声明错配必须拦截，且实验课空前置集合不得放行
  writeDoc('0002-n-full-handoff.md', 'n', 'part: "full"\ntotal_parts: ["full"]');
  const badPartName = writeDoc('0002-n-p1-handoff.md', 'n', 'part: "full"\ntotal_parts: ["full"]');
  assert.equal((await runFile('check', badPartName, 1)).status, 'blocked');
  fs.unlinkSync(badPartName);

  const badCpNode = writeDoc('0002-other-full-checkpoint.md', 'n', 'part: "full"\ntotal_parts: ["full"]', 'checkpoint');
  assert.equal((await runFile('check', nHandoff, 1)).status, 'blocked');
  fs.unlinkSync(badCpNode);

  const badCpPart = writeDoc('0002-n-p5-checkpoint.md', 'n', 'part: "full"\ntotal_parts: ["full"]', 'checkpoint');
  assert.equal((await runFile('check', nHandoff, 1)).status, 'blocked');
  fs.unlinkSync(badCpPart);

  writeDoc('0002-n-full-handoff.md', 'n', 'kind: 实验\npart: "full"\ntotal_parts: ["full"]\nrequired_prerequisites: []');
  const emptyLab = await runFile('check', nHandoff, 1);
  assert.equal(emptyLab.status, 'blocked');
  assert.match(emptyLab.errors.join('; '), /实验课必须声明并核验至少一项前置依赖/);
});

test('跨平台路径校验、工作区 subjects 联接越界拦截与损坏 export.json 自愈', async t => {
  const dir = temporary(t);
  if (process.platform === 'win32') {
    // 首个不存在目录之后的 Windows 非法分量（ADS / 尾点 / 尾空格）不得被 break 放过
    assert.equal(isDirectPath(path.join(dir, 'nonexistent-xyz', 'bad:ads')), false);
    assert.equal(isDirectPath(path.join(dir, 'nonexistent-xyz', 'sub.', 'file.txt')), false);
    assert.equal(isDirectPath(dir, path.join(dir, 'nonexistent-xyz', 'bad:ads')), false);
    const ws = path.join(dir, 'ws-win');
    writeExportWorkspace(ws, { math: false });
    assert.throws(() => resolveOutDir(ws, path.join(ws, 'nonexistent-xyz', 'bad:ads')), /EXPORT_OUT/);
    const outDir = resolveOutDir(ws);
    assert.throws(() => writeUnder(outDir, 'newdir/sub./file.txt', 'x'), /EXPORT_ESCAPE/);
    assert.equal(fs.existsSync(path.join(outDir, 'newdir')), false, '拦截非法分量前不应创建残余目录');
  }

  // 工作区 .learning/subjects 联接到工作区外时，readLibrary / planExport / reference 均拒绝
  const linkType = process.platform === 'win32' ? 'junction' : 'dir';
  const outside = path.join(dir, 'outside-subjects');
  const outsideWs = path.join(dir, 'outside-ws');
  writeExportWorkspace(outsideWs, { math: false });
  fs.cpSync(path.join(outsideWs, '.learning', 'subjects'), outside, { recursive: true });
  const linkedWs = path.join(dir, 'linked-ws');
  fs.mkdirSync(path.join(linkedWs, '.learning'), { recursive: true });
  fs.symlinkSync(outside, path.join(linkedWs, '.learning', 'subjects'), linkType);
  assert.throws(() => readLibrary({ workspace: linkedWs }), /符号链接|非法路径/);
  assert.throws(
    () => planExport({ workspace: linkedWs, react: { root: '', version: '0', source: 'x', react: '', reactDom: '', reactDomClient: '', scheduler: '' } }),
    /符号链接|非法路径/,
  );
  assert.equal(readReference({ workspace: linkedWs, subject: 'demo', relPath: 'notes.md' }), null);
  assert.equal(referenceVersion({ workspace: linkedWs, subject: 'demo' }), '');
  const refWrite = writeReference({
    workspace: linkedWs, subject: 'demo', title: '越界', markdown: '正文',
    expectedVersion: '0000000000000000', operationId: `linked-subjects-${Date.now()}`,
  });
  assert.equal(refWrite.ok, false);

  // 旧 export.json 损坏时，--subject 覆盖导出应容错自愈并重写合法 export.json
  const healWs = path.join(dir, 'heal-ws');
  const env = { STUDYMATE_REACT_DIR: fakeReactRoot(dir) };
  writeExportWorkspace(healWs, { math: false });
  writeExportWorkspace(healWs, { slug: 'other', math: false });
  const healOut = path.join(healWs, 'export');
  await cli(['export', '--workspace', healWs], 0, env);
  fs.writeFileSync(path.join(healOut, 'export.json'), '{损坏的 JSON');
  const healed = await cli(['export', '--workspace', healWs, '--subject', 'demo'], 0, env);
  assert.equal(healed.ok, true);
  assert.equal(JSON.parse(read(path.join(healOut, 'export.json'))).subjects[0].slug, 'demo');
});
