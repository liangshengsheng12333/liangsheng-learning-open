import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { main } from '../../bin/studymate.mjs';
import { parseYaml } from '../../lib/util/yaml.ts';
import { hasMathInProse } from '../../lib/util/math.ts';
import { validateAgainstSchema } from '../../lib/core/schema.ts';
import * as maps from '../../lib/export/summary-map.ts';
import { fakeReactRoot, writeExportWorkspace } from './fixtures/export_workspace.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const read = file => fs.readFileSync(file, 'utf8');
function temporary(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studymate-cli-'));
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
  const unlink = fs.unlinkSync;
  const stub = t.mock.method(fs, 'unlinkSync', file => {
    if (file === path.join(dir, 'n-handoff.md')) throw new Error('归档中断');
    unlink(file);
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
