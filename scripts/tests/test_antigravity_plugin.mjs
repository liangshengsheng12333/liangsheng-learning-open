import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { buildAntigravityPlugin, installAntigravityBundle, installAntigravityTopSkill, prepareAntigravityTopSkills, replaceTargets, syncDirectoryInPlace, TOP_LEVEL_SKILLS } from '../../bin/antigravity/antigravity-plugin.mjs';
import { AGENT_ROLES, AGENT_TOOLS, adaptAntigravitySkill, adaptAntigravityAgent } from '../../bin/antigravity/antigravity-skill-compat.mjs';
import { installPayload } from '../../bin/studymate.mjs';
import { readLibrary } from '../../lib/data/library.ts';
import { planExport } from '../../lib/export/plan.ts';
import { resolveReact } from '../../lib/export/react.ts';
import { parseYaml } from '../../lib/util/yaml.ts';
import { extractZip } from './fixtures/zip.mjs';
import { fakeReactRoot, writeExportWorkspace } from './fixtures/export_workspace.mjs';
import { missingTemplateFiles } from './fixtures/templates.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const cli = path.join(root, 'bin/studymate.mjs');

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'studymate-agy-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test('导出的 Antigravity ZIP 是一份完整的插件：角色、技能、schema、文档与数据骨架', t => {
  const directory = fixture(t);
  const output = path.join(directory, "输出 Antigravity #1");
  const result = buildAntigravityPlugin({ output });
  const extracted = path.join(directory, 'unpacked');
  // 解包用**独立于写入端**的读取器（fixtures/zip.mjs）：自己解自己不算验证。
  extractZip(result.archive, extracted);
  const plugin = path.join(extracted, 'studymate');

  // 1. Manifest
  const manifest = JSON.parse(fs.readFileSync(path.join(plugin, 'plugin.json'), 'utf8'));
  assert.equal(manifest.name, 'studymate');
  assert.equal(manifest.displayName, 'StudyMate');
  assert.equal(manifest.version, JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version);

  // 2. Agents (5 dedicated subagents)
  assert.equal(fs.existsSync(path.join(plugin, 'agents')), true);
  for (const role of AGENT_ROLES) {
    const agentFile = path.join(plugin, 'agents', `${role}.md`);
    assert.ok(fs.existsSync(agentFile), `Agent file must exist: ${role}.md`);
    const content = fs.readFileSync(agentFile, 'utf8');
    assert.match(content, /subagent:\s*true/);
    assert.match(content, /mainAgent:\s*false/);
    assert.match(content, /commandExecutionPolicy:\s*auto/);
    for (const tool of AGENT_TOOLS[role]) {
      assert.ok(content.includes(`- ${tool}`), `Agent ${role} must declare tool ${tool}`);
    }
  }

  // Verify lean agent structure, <ENGINE_ROOT> handoff, no duplicated headers, and preserved SKILL.md contracts
  const roleCoreContracts = {
    'resource-scout': '四类信源分类深搜',
    'image-scout': 'assets/img/pool/',
    'curriculum-designer': '生成课程',
    'learning-coach': '配图（本文件是配图规范的唯一 owner）',
    'practice-evaluator': '实验课验收',
  };
  const removedDuplicateHeaders = ['资料收集准则与分级', '采图与编排准则', '课程设计核心准则', '课件编写核心准则', '四层练习架构'];
  for (const role of AGENT_ROLES) {
    const agentContent = fs.readFileSync(path.join(plugin, 'agents', `${role}.md`), 'utf8');
    for (const section of ['## 角色定位', '## 工具使用指南', '## 宿主执行规范', '## 详细工作流与规范']) {
      assert.ok(agentContent.includes(section), `Agent ${role} must contain section ${section}`);
    }
    assert.ok(agentContent.includes('<ENGINE_ROOT>'), `Agent ${role} must reference <ENGINE_ROOT>`);
    const [preamble, workflow = ''] = agentContent.split('## 详细工作流与规范');
    for (const oldHeader of removedDuplicateHeaders) {
      assert.equal(preamble.includes(oldHeader), false, `Agent ${role} preamble must not duplicate removed header: ${oldHeader}`);
    }
    assert.ok(workflow.includes(roleCoreContracts[role]), `Agent ${role} must preserve core SKILL.md contract: ${roleCoreContracts[role]}`);
  }

  // 3. Skills (12 skills)
  assert.equal(fs.readdirSync(path.join(plugin, 'skills')).length, 12);
  for (const name of fs.readdirSync(path.join(plugin, 'skills'))) {
    const skillContent = fs.readFileSync(path.join(plugin, 'skills', name, 'SKILL.md'), 'utf8');
    const fm = skillContent.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(fm, `Skill ${name} must have valid frontmatter`);
    assert.doesNotMatch(fm[1], /disable-model-invocation/, `Skill ${name} must not have disable-model-invocation`);
    assert.doesNotMatch(fm[1], /user-invocable/, `Skill ${name} must not have user-invocable`);
  }
  const controller = fs.readFileSync(path.join(plugin, 'skills/learning-system/SKILL.md'), 'utf8');
  assert.ok(controller.includes('invoke_subagent'), 'Controller should mention invoke_subagent');
  assert.ok(controller.includes('ask_question'), 'Controller should use ask_question');
  assert.ok(controller.includes('Antigravity 宿主约定'), 'Controller should include Antigravity host guide');
  // Python 引擎随 #83 退役：导出件里没有脚本命令，只有「按 schema 自查」与本地 CLI（studymate export / summary-map）。
  assert.ok(controller.includes('studymate export'), 'Controller should say how to export via local CLI');
  assert.ok(controller.includes('studymate summary-map'), 'Controller should say how to render summary-map via local CLI');
  for (const line of controller.split('\n')) {
    if (/npx\s+-y\s+@yunmiao\/studymate/.test(line)) {
      assert.match(line, /禁止|不要|不得/, `Controller must not invoke npx upstream CLI: ${line}`);
    }
  }
  assert.ok(!controller.includes('python3'), 'Controller must not invoke Python any more');

  // 3b. Nothing may ship empty: a referenced-but-empty file is a broken plugin.
  const empty = [];
  const collectEmpty = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) collectEmpty(full);
      else if (fs.statSync(full).size === 0) empty.push(path.relative(plugin, full));
    }
  };
  collectEmpty(plugin);
  assert.deepEqual(empty, [], `插件内不得有 0 字节文件：${empty.join('、')}`);

  // 4. Rules
  assert.ok(fs.existsSync(path.join(plugin, 'rules/AGENTS.md')), 'rules/AGENTS.md must exist');

  // 5. 静态材料：schema、工作区数据骨架、文档、logo
  for (const asset of [
    'assets/logo.png',
    'templates/records/MEMORY.yaml',
    'templates/reference/MISSION.md',
    'templates/reference/GLOSSARY.md',
    'templates/reference/RESOURCES.md',
    'templates/records/subject.yaml',
    'schemas/curriculum.schema.json',
    'schemas/progress.schema.json',
    'schemas/agent-handoff.schema.json',
    'schemas/summary-map.schema.json',
    'docs/规范/文件归属.md',
    'README.md',
    'LICENSE',
  ]) {
    assert.ok(fs.existsSync(path.join(plugin, asset)), `Asset must exist: ${asset}`);
  }

  // 6. 不该进产物的东西：源码、模板页、前端资源、Python、以及任何引擎脚本
  for (const unwanted of ['node_modules', '.git', 'workspace', '.dsh', 'preset', 'skills/dsh', 'skills/roles', 'skills/liangsheng', 'skills/platforms', 'scripts',
    'templates/lesson.html', 'templates/home-index.html', 'templates/assets']) {
    assert.equal(fs.existsSync(path.join(plugin, unwanted)), false, `Unwanted asset present: ${unwanted}`);
  }
  // 工作区数据骨架（含 #197 的 lab 骨架）要**一份不落**地进产物：清单从源取，不手抄文件名。
  assert.deepEqual(missingTemplateFiles(plugin), [], '导出的插件少了工作区数据骨架里的文件');
  const shipped = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(full); else shipped.push(path.relative(plugin, full));
    }
  };
  walk(plugin);
  const offenders = shipped.filter(name => /\.py$/.test(name));
  assert.deepEqual(offenders, [], `插件里不该再有 Python 文件：${offenders.join('、')}`);
});

test('rebuild produces identical Antigravity ZIP bytes', t => {
  const directory = fixture(t);
  const output = path.join(directory, 'output');
  const first = buildAntigravityPlugin({ output });
  const firstBytes = fs.readFileSync(first.archive);
  const second = buildAntigravityPlugin({ output });
  const secondBytes = fs.readFileSync(second.archive);
  assert.ok(firstBytes.equals(secondBytes), 'ZIP bytes should be deterministic');
});

test('buildAntigravityPlugin refuses output inside source directories', () => {
  // 技能源在 skills/roles：产物落进 skills/ 就是把构建输入当成输出目录
  assert.throws(() => buildAntigravityPlugin({ output: path.join(root, 'skills') }), /输出目录不能位于构建源文件内/);
  assert.throws(() => buildAntigravityPlugin({ output: path.join(root, 'scripts') }), /输出目录不能位于构建源文件内/);
});

test('已被占用的输出目录不会被静默清空', t => {
  const directory = fixture(t);
  const managed = path.join(directory, 'managed');
  const occupied = path.join(managed, 'studymate');
  fs.mkdirSync(occupied, { recursive: true });
  fs.writeFileSync(path.join(occupied, 'important.txt'), 'user data\n');
  assert.throws(() => buildAntigravityPlugin({ output: managed }), /输出目录已有非构建文件/);
  assert.equal(fs.readFileSync(path.join(occupied, 'important.txt'), 'utf8'), 'user data\n');

  // 宿主预建的空插件目录（--install 的落点）可以接管
  const empty = path.join(directory, 'empty-install', 'studymate');
  fs.mkdirSync(empty, { recursive: true });
  const result = buildAntigravityPlugin({ output: empty });
  assert.equal(result.plugin, empty);
  // 自己上一次的产物可以覆盖
  const again = buildAntigravityPlugin({ output: empty });
  assert.equal(again.plugin, empty);
});

test('CLI exports Antigravity plugin via build-antigravity and --install deploys dual top skills', t => {
  const directory = fixture(t);
  const output = path.join(directory, 'cli-output');
  const result = spawnSync(process.execPath, [cli, 'build-antigravity', '--output', output], {
    encoding: 'utf8', windowsHide: true,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Antigravity 插件已构建/);
  assert.ok(fs.existsSync(path.join(output, 'studymate/plugin.json')));
  assert.ok(fs.existsSync(path.join(output, 'studymate-antigravity.zip')));

  // Reject simultaneous --output and --install
  const conflict = spawnSync(process.execPath, [cli, 'build-antigravity', '--output', output, '--install'], {
    encoding: 'utf8', windowsHide: true,
  });
  assert.notEqual(conflict.status, 0);
  assert.match(conflict.stderr, /不能同时指定 --output 与 --install/);

  // Test --install inside isolated HOME / USERPROFILE
  const fakeHome = path.join(directory, 'fake-home');
  fs.mkdirSync(fakeHome, { recursive: true });
  const installedRun = spawnSync(process.execPath, [cli, 'build-antigravity', '--install'], {
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, HOME: fakeHome, USERPROFILE: fakeHome },
  });
  assert.equal(installedRun.status, 0, installedRun.stderr);
  assert.match(installedRun.stdout, /顶层入口 Skill \(liangsheng-learning\)/);
  assert.match(installedRun.stdout, /顶层入口 Skill \(liangsheng-tutor\)/);
  const configRoot = path.join(fakeHome, '.gemini', 'config');
  assert.ok(fs.existsSync(path.join(configRoot, 'plugins', 'studymate', 'rules', 'AGENTS.md')));
  assert.ok(fs.existsSync(path.join(configRoot, 'skills', 'liangsheng-learning', 'SKILL.md')));
  assert.ok(fs.existsSync(path.join(configRoot, 'skills', 'liangsheng-tutor', 'SKILL.md')));
});

test('syncDirectoryInPlace and installAntigravityTopSkill guard against stale files and symlinks', t => {
  const directory = fixture(t);
  const srcDir = path.join(directory, 'src');
  const dstDir = path.join(directory, 'dst');
  const outsideDir = path.join(directory, 'outside');
  fs.mkdirSync(path.join(srcDir, 'sub'), { recursive: true });
  fs.mkdirSync(path.join(dstDir, 'stale-dir'), { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });
  fs.writeFileSync(path.join(srcDir, 'README.md'), 'hello\n', 'utf8');
  fs.writeFileSync(path.join(srcDir, 'sub', 'item.txt'), 'ok\n', 'utf8');
  fs.writeFileSync(path.join(dstDir, 'stale-dir', 'old.txt'), 'stale\n', 'utf8');
  fs.writeFileSync(path.join(dstDir, 'readme.md'), 'wrong-case\n', 'utf8');
  fs.writeFileSync(path.join(outsideDir, 'keep.txt'), 'do-not-delete\n', 'utf8');

  const dirLinkType = process.platform === 'win32' ? 'junction' : 'dir';
  fs.symlinkSync(outsideDir, path.join(dstDir, 'sub'), dirLinkType);

  syncDirectoryInPlace(srcDir, dstDir);
  assert.equal(fs.existsSync(path.join(dstDir, 'stale-dir')), false, 'Stale dir should be removed');
  assert.ok(fs.readdirSync(dstDir).includes('README.md'), 'Exact filename casing README.md should exist');
  assert.equal(fs.lstatSync(path.join(dstDir, 'sub')).isSymbolicLink(), false, 'Symlink subdir must be replaced');
  assert.equal(fs.readFileSync(path.join(dstDir, 'sub', 'item.txt'), 'utf8'), 'ok\n');
  assert.equal(fs.readFileSync(path.join(outsideDir, 'keep.txt'), 'utf8'), 'do-not-delete\n', 'External target must remain untouched');

  // prepareAntigravityTopSkills rejects symlinked skillsDir root, destDir, and destFile
  const symlinkCases = fixture(t);
  const linkRoot = path.join(symlinkCases, 'root-is-link');
  fs.symlinkSync(outsideDir, linkRoot, dirLinkType);
  assert.throws(
    () => prepareAntigravityTopSkills({ pluginDir: path.join(directory, 'p'), skillsDir: linkRoot, engineRoot: root }),
    /不能是符号链接/,
  );

  const fileLinkRoot = path.join(symlinkCases, 'destfile-is-link');
  fs.mkdirSync(path.join(fileLinkRoot, 'liangsheng-learning'), { recursive: true });
  fs.symlinkSync(outsideDir, path.join(fileLinkRoot, 'liangsheng-learning', 'SKILL.md'), dirLinkType);
  assert.throws(
    () => prepareAntigravityTopSkills({ pluginDir: path.join(directory, 'p'), skillsDir: fileLinkRoot, engineRoot: root }),
    /不能是符号链接/,
  );

  // installAntigravityTopSkill rejects symlinked skill directory
  const skillsRoot = path.join(directory, 'skills-root');
  fs.mkdirSync(skillsRoot, { recursive: true });
  fs.symlinkSync(outsideDir, path.join(skillsRoot, 'liangsheng-tutor'), dirLinkType);
  assert.throws(
    () => installAntigravityTopSkill({ pluginDir: path.join(directory, 'p'), skillsDir: skillsRoot, engineRoot: root }),
    /不能是符号链接/,
  );
});

test('CRLF line endings in source skills adapt cleanly without residual carriage returns', () => {
  const source = fs.readFileSync(path.join(root, 'skills/roles/learning-system/SKILL.md'), 'utf8');
  const crlf = source.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n');
  const adapted = adaptAntigravitySkill(crlf, 'learning-system');
  assert.ok(adapted.includes('Antigravity 宿主约定'));
  assert.doesNotMatch(adapted, /\r/);

  for (const role of AGENT_ROLES) {
    const roleSource = fs.readFileSync(path.join(root, 'skills/roles', role, 'SKILL.md'), 'utf8');
    const roleCrlf = roleSource.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n');
    const agent = adaptAntigravityAgent(roleCrlf, role);
    assert.doesNotMatch(agent, /\r/);
  }
});

test('installAntigravityTopSkill renders both top-level entry SKILL.md cleanly', t => {
  const directory = fixture(t);
  const pluginDir = path.join(directory, 'plugins', 'studymate');
  const skillsDir = path.join(directory, 'skills');
  buildAntigravityPlugin({ output: pluginDir });
  const installed = installAntigravityTopSkill({ pluginDir, skillsDir, engineRoot: root });

  assert.equal(installed.skills.length, TOP_LEVEL_SKILLS.length);
  assert.deepEqual(installed.skills.map(item => item.name), TOP_LEVEL_SKILLS);
  assert.equal(installed.skillDir, installed.skills[0].skillDir);
  assert.equal(installed.skillFile, installed.skills[0].skillFile);
  assert.equal(installed.tutorSkillDir, installed.skills[1].skillDir);
  assert.equal(installed.tutorSkillFile, installed.skills[1].skillFile);

  const pluginPosix = pluginDir.split(path.sep).join('/');
  const enginePosix = root.split(path.sep).join('/');
  const byName = new Map();

  for (const item of installed.skills) {
    assert.ok(fs.existsSync(item.skillFile), `Missing rendered top-level skill: ${item.skillFile}`);
    const rawBuf = fs.readFileSync(item.skillFile);
    assert.equal(rawBuf[0] === 0xef && rawBuf[1] === 0xbb && rawBuf[2] === 0xbf, false, `${item.name} must not have UTF-8 BOM`);
    const content = rawBuf.toString('utf8');
    assert.doesNotMatch(content, /\r/, `${item.name} must use LF without CR`);
    byName.set(item.name, content);
    const fm = content.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(fm, `${item.name} must have valid LF frontmatter`);
    const parsedMeta = parseYaml(fm[1], { file: `${item.name}/SKILL.md` });
    assert.deepEqual(Object.keys(parsedMeta), ['name', 'description'], `${item.name} must only expose name & description frontmatter keys`);
    assert.equal(parsedMeta.name, item.name);
    assert.ok(typeof parsedMeta.description === 'string' && parsedMeta.description.trim());
    assert.equal('disable-model-invocation' in parsedMeta, false, `${item.name} must not have disable-model-invocation`);
    assert.equal('user-invocable' in parsedMeta, false, `${item.name} must not have user-invocable`);
    assert.doesNotMatch(content, /\{\{[^}]+\}\}/, `${item.name} must have no unreplaced placeholders`);
    assert.ok(content.includes(pluginPosix), `${item.name} missing rendered PLUGIN_ROOT`);
    assert.ok(content.includes(enginePosix), `${item.name} missing rendered ENGINE_ROOT`);
    // 校验 rendered 顶层入口中的插件内引用路径真实存在于构建出的 pluginDir
    for (const match of content.matchAll(new RegExp(pluginPosix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/([^\\s)`"\',。；：（]+)', 'g'))) {
      const rel = match[1].replace(/[)`"',。；：）]+$/, '');
      assert.ok(fs.existsSync(path.join(pluginDir, rel)), `${item.name} references missing plugin asset: ${rel}`);
    }
    // 校验 rendered 顶层入口中的引擎仓路径真实存在于 root
    for (const match of content.matchAll(new RegExp(enginePosix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/([^\\s)`"\',。；：（]+)', 'g'))) {
      const rel = match[1].replace(/[)`"',。；：）]+$/, '');
      assert.ok(fs.existsSync(path.join(root, rel)), `${item.name} references missing engine asset: ${rel}`);
    }
  }

  const controllerSkill = byName.get('liangsheng-learning');
  for (const token of ['studymate export', 'studymate summary-map', 'liangsheng-tutor', 'handoffs/', 'handoffs/archive/', 'local-env.yaml', 'personas/registry.yaml', '已学完']) {
    assert.ok(controllerSkill.includes(token), `liangsheng-learning missing expected token: ${token}`);
  }

  const tutorSkill = byName.get('liangsheng-tutor');
  for (const token of ['handoffs/', 'personas', 'generative_ui', 'generate_image', '<agent-embed', 'local-env.yaml', '*-handoff.md', '*-checkpoint.md']) {
    assert.ok(tutorSkill.includes(token), `liangsheng-tutor missing expected token: ${token}`);
  }

  const rulesBuf = fs.readFileSync(path.join(pluginDir, 'rules', 'AGENTS.md'));
  assert.equal(rulesBuf[0] === 0xef && rulesBuf[1] === 0xbb && rulesBuf[2] === 0xbf, false, 'Built rules/AGENTS.md must not have UTF-8 BOM');
  const rules = rulesBuf.toString('utf8');
  assert.doesNotMatch(rules, /\r/, 'Built rules/AGENTS.md must use LF');
  assert.ok(rules.includes('liangsheng-learning'), 'Built rules/AGENTS.md must route liangsheng-learning');
  assert.ok(rules.includes('liangsheng-tutor'), 'Built rules/AGENTS.md must route liangsheng-tutor');

  const adaptedLearningSystem = fs.readFileSync(path.join(pluginDir, 'skills', 'learning-system', 'SKILL.md'), 'utf8');
  assert.ok(
    adaptedLearningSystem.includes('写「术语表」（`## 待掌握` 装 5-15 个主题词）'),
    'Adapted learning-system skill must preserve GLOSSARY creation step before parallel subagent dispatch',
  );

  // 公开仓脱敏检查（使用 SHA-256 摘要，避免测试文件本身出现任何敏感明文；跳过第三方打包库 lib/katex）
  const PRIVATE_TOKEN_DIGESTS = new Set([
    'c8084e061b5846d4112b314f6af88639c2b0d831a81eee69ceed35c32e4f7e50',
    '5f94a576399fc9624dc02b2f073a9f7fb48436f10a1e72d1efd4f082a3c37aa4',
    'e9145d6ff19278548b32007f0f9e93e18fdde4901b4295f6cac20a2018107bbf',
    'efe9f6c1c73ef8b45894c5227049ffd5e6fe8a78ad315c7d91e5ec432e267b11',
    'c690fe6240419c660085033ab46d8fd7a71c95f32da22d48e107267b9faec133',
    '86f2ecf10b3755bb3091df0c66ce060409378ec1f0f64827866452d98e7b0a3e',
    'e3b95703c519bfec24da63f0e581ffa94f963adc81165c0152abb3a33ebbff13',
    '4294165c9a4613806d86d1b31bcbb364725020c10e146205472e1ee1a0283c53',
    'c796e6429a8b420e23172743369f7200cb826e8162dfbb5313fb99edf682c5b9',
    '0327accee6ea9c1f5828f4f430f2eb7d2f9142c6d55b829c5c0e88496ddedac5',
    'e6f47e008cc58b38596e6fdf2f50a0fea93fd10543e652522aeab3aa71355719',
    '0fdbc438e906a5aecf2718335f2119520e1400b83bb7fae2b2fa036df85c5aff',
  ]);
  const TEXT_EXTS = new Set(['.md', '.json', '.mjs', '.ts', '.js', '.yaml', '.yml', '.txt', '.css', '.html', '.py', '.sh', '.cmd', '.bat', '.svg']);
  const sha256Hex = value => createHash('sha256').update(value, 'utf8').digest('hex');
  const checkedSafe = new Set();
  const checkSanitized = (targetPath) => {
    if (!fs.existsSync(targetPath)) return;
    const relPosix = path.relative(root, targetPath).split(path.sep).join('/');
    if (relPosix === 'lib/katex' || relPosix.startsWith('lib/katex/')) return;
    const stat = fs.statSync(targetPath);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
        checkSanitized(path.join(targetPath, entry.name));
      }
      return;
    }
    if (!TEXT_EXTS.has(path.extname(targetPath))) return;
    const lower = fs.readFileSync(targetPath, 'utf8').toLowerCase();
    const seen = new Set();
    for (const m of lower.matchAll(/[a-z0-9_-]{3,20}/g)) {
      seen.add(m[0]);
    }
    for (const len of [2, 3, 7]) {
      for (let i = 0; i <= lower.length - len; i += 1) {
        seen.add(lower.slice(i, i + len));
      }
    }
    for (const token of seen) {
      if (checkedSafe.has(token)) continue;
      const digest = sha256Hex(token);
      assert.equal(PRIVATE_TOKEN_DIGESTS.has(digest), false, `${relPosix} leaked private token (sha256:${digest.slice(0, 12)})`);
      checkedSafe.add(token);
    }
  };
  for (const relTarget of [
    'skills',
    'bin',
    'templates',
    'lib',
    'schemas',
    'docs',
    'scripts/good-learning',
    'scripts/tests',
    'scripts/release',
    'cordis.patch.yml',
    'GLOSSARY.md',
    'CONTRIBUTING.md',
    'AGENTS.md',
    'README.md',
    'README.en.md',
    'package.json',
  ]) {
    checkSanitized(path.join(root, relTarget));
  }
});

test('已构建 Antigravity 插件与双顶层入口无相对路径 404 断链且无裸仓库 TS 路径', t => {
  const directory = fixture(t);
  const pluginDir = path.join(directory, 'plugins', 'studymate');
  const skillsDir = path.join(directory, 'skills');
  buildAntigravityPlugin({ output: pluginDir });
  const installed = installAntigravityTopSkill({ pluginDir, skillsDir, engineRoot: root });

  const walk = (dir, ext) => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full, ext));
      else if (entry.name.endsWith(ext)) out.push(full);
    }
    return out;
  };

  const topSkillFiles = new Set(installed.skills.map(item => item.skillFile));
  const mdFiles = [...walk(pluginDir, '.md'), ...topSkillFiles];
  const brokenLinks = [];
  const bareRepoPaths = [];
  const brokenEngineRefs = [];
  const mangledDocRefs = [];
  const stalePhrases = [];
  const toolContradictions = [];

  const existsInRepo = (rel) => {
    const clean = rel.replace(/\/+$/, '').replace(/[.,;:!?)]+$/, '');
    if (!clean) return true;
    if (clean.includes('{') && clean.includes('}')) {
      const m = /^(.*)\{([^}]+)\}(.*)$/.exec(clean);
      if (m) return m[2].split(',').map((s) => s.trim()).filter(Boolean).every((alt) => existsInRepo(`${m[1]}${alt}${m[3]}`));
    }
    if (clean.includes('*') && !/[<>?…]|\.\.\./.test(clean.replace(/\*/g, ''))) {
      const starIdx = clean.indexOf('*');
      const slashIdx = clean.lastIndexOf('/', starIdx);
      const dirRel = slashIdx >= 0 ? clean.slice(0, slashIdx) : '.';
      const suffix = clean.slice(clean.lastIndexOf('*') + 1);
      const absDir = path.join(root, dirRel);
      if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) return false;
      const walkFiles = (d) => {
        let hit = false;
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          if (e.isDirectory()) { if (walkFiles(path.join(d, e.name))) hit = true; }
          else if (!suffix || e.name.endsWith(suffix)) hit = true;
        }
        return hit;
      };
      return walkFiles(absDir);
    }
    if (/[<>?…]|\.\.\./.test(clean)) return true;
    return fs.existsSync(path.join(root, clean));
  };

  const contradictionNeedles = [
    '由工具管',
    '对照由工具完成',
    '调工具校验',
    '校验器按文件头',
    '校验器 PASS',
    '工具按它校验',
    '校验器直接报错',
    '数据层校验器',
    '取课件工具',
    '开场那次工具',
    '门禁的返回里',
    '调 按',
    '此时题库相关报错为预期',
    '每条资源必须包含：`title`、`type`、`url`',
    '阅读端那段答疑会话',
    '更新交互断点',
  ];
  const pluginOnlyContradictionNeedles = [
    '交互断点',
    '阅读端的问答面板',
    '别自己再答一遍',
    '随引用 chip',
    '面板不可用时',
    '面板不承担',
    '答疑预设的人设',
    '每日复盘导图.svg',
    '<workspace>/',
  ];

  for (const file of mdFiles) {
    const raw = fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    const kept = [];
    let fenceState = null;
    for (const line of raw.split('\n')) {
      if (fenceState) {
        const closeMatch = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(line);
        if (closeMatch && closeMatch[1][0] === fenceState.char && closeMatch[1].length >= fenceState.len) {
          fenceState = null;
        }
        continue;
      }
      const openFence = /^\s{0,3}(`{3,})[^`]*$/.exec(line) || /^\s{0,3}(~{3,}).*$/.exec(line);
      if (openFence) {
        fenceState = { char: openFence[1][0], len: openFence[1].length };
        continue;
      }
      kept.push(line);
    }
    const noFences = kept.join('\n');
    const clickableOnly = noFences.replace(/`[^`\n]+`/g, '');
    const relFile = path.relative(directory, file).split(path.sep).join('/');

    for (const match of clickableOnly.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      const target = match[1];
      if (/^(?:https?:|file:|mailto:|#|\{\{)|<[^>]+>/.test(target) || target === 'url') continue;
      const clean = target.split('#')[0].split('?')[0];
      if (!clean) continue;
      const resolved = path.resolve(path.dirname(file), clean);
      if (!fs.existsSync(resolved)) brokenLinks.push(`${relFile} -> ${target}`);
    }

    for (const match of noFences.matchAll(/(?<![<>{}\w/])`((?:lib|bin|scripts|skills\/(?:roles|dsh|liangsheng|platforms))\/[^`\s]+)`/g)) {
      bareRepoPaths.push(`${relFile} -> ${match[1]}`);
    }

    for (const match of noFences.matchAll(/<ENGINE_ROOT>\/([^`\s)>'"，。；：、）】]+)/g)) {
      const rel = match[1].split('#')[0].split('?')[0];
      if (!existsInRepo(rel)) {
        brokenEngineRefs.push(`${relFile} -> <ENGINE_ROOT>/${rel}`);
      }
    }

    if (/（见\s*`?<ENGINE_ROOT>\/docs\/(?!images\/)/.test(noFences)) {
      mangledDocRefs.push(relFile);
    }

    if (
      noFences.includes('npx @yunmiao/studymate install')
      || noFences.includes('调 按')
      || noFences.includes('也没有"考考我"')
      || (noFences.includes('Sayo UI') && (relFile.includes('/skills/') || relFile.includes('/agents/') || relFile.includes('/docs/使用/') || relFile.endsWith('/README.md') || topSkillFiles.has(file)) && !relFile.includes('/templates/'))
    ) {
      stalePhrases.push(relFile);
    }

    if (relFile.includes('/skills/') || relFile.includes('/agents/') || topSkillFiles.has(file)) {
      for (const needle of contradictionNeedles) {
        if (noFences.includes(needle)) toolContradictions.push(`${relFile} -> ${needle}`);
      }
      if (!topSkillFiles.has(file)) {
        for (const needle of pluginOnlyContradictionNeedles) {
          if (noFences.includes(needle)) toolContradictions.push(`${relFile} -> ${needle}`);
        }
      }
      const noMarkdownLinks = noFences.replace(/\[[^\]]*\]\([^)]+\)/g, '');
      for (const match of noMarkdownLinks.matchAll(/(?<![<>{}\w/.:-])((?:lib|bin|scripts|skills\/(?:roles|dsh|liangsheng|platforms))\/[A-Za-z0-9_./-]+)/g)) {
        bareRepoPaths.push(`${relFile} -> ${match[1]}`);
      }
    }
  }

  for (const jsonFile of walk(path.join(pluginDir, 'schemas'), '.json')) {
    const raw = fs.readFileSync(jsonFile, 'utf8');
    if (/(?<![<>{}\w/])(?:lib|bin|scripts)\/[\w./-]+/.test(raw)) {
      bareRepoPaths.push(`${path.relative(directory, jsonFile)} -> unprefixed repo path in schema`);
    }
  }

  // Recursive UTF-8 no-BOM + LF check across all text artifacts in built pluginDir
  const pluginTextExts = new Set(['.md', '.json', '.yaml', '.yml', '.sh', '.txt']);
  const bomOrCrFiles = [];
  const checkCleanLf = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        checkCleanLf(full);
        continue;
      }
      if (!pluginTextExts.has(path.extname(entry.name).toLowerCase()) && entry.name !== 'LICENSE') continue;
      const buf = fs.readFileSync(full);
      const hasBom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
      const hasCr = buf.includes(0x0d);
      if (hasBom || hasCr) {
        bomOrCrFiles.push(`${path.relative(pluginDir, full).split(path.sep).join('/')} (bom=${hasBom}, cr=${hasCr})`);
      }
    }
  };
  checkCleanLf(pluginDir);

  assert.deepEqual(brokenLinks, [], `插件/顶层入口存在相对路径断链：\n${brokenLinks.join('\n')}`);
  assert.deepEqual(bareRepoPaths, [], `插件/顶层入口存在未加 <ENGINE_ROOT>/ 前缀的仓库路径：\n${bareRepoPaths.join('\n')}`);
  assert.deepEqual(brokenEngineRefs, [], `插件/顶层入口存在指向不存在仓库路径的 <ENGINE_ROOT>/ 引用：\n${brokenEngineRefs.join('\n')}`);
  assert.deepEqual(mangledDocRefs, [], `插件/顶层入口存在被退化成纯文本的内部 docs 引用：\n${mangledDocRefs.join('\n')}`);
  assert.deepEqual(stalePhrases, [], `插件/顶层入口仍含过期文案：\n${stalePhrases.join('\n')}`);
  assert.deepEqual(toolContradictions, [], `插件 skills/agents/top-skill 仍含工具/校验器矛盾表述：\n${toolContradictions.join('\n')}`);
  assert.deepEqual(bomOrCrFiles, [], `已构建插件存在 UTF-8 BOM 或 CR(\\r) 换行文件：\n${bomOrCrFiles.join('\n')}`);
});

test('replaceTargets handles EPERM in-place fallback, backup failure without wiping dest, and multi-target rollback', t => {
  const directory = fixture(t);

  // 1. EPERM fallback in-place sync + second file replacement
  const staging1 = path.join(directory, 'staging1');
  const freshDir1 = path.join(staging1, 'fresh-dir');
  const destDir1 = path.join(directory, 'dest-dir-1');
  const freshFile1 = path.join(staging1, 'fresh.zip');
  const destFile1 = path.join(directory, 'dest-1.zip');
  fs.mkdirSync(freshDir1, { recursive: true });
  fs.mkdirSync(path.join(destDir1, 'old'), { recursive: true });
  fs.writeFileSync(path.join(freshDir1, 'fresh.txt'), 'new\n');
  fs.writeFileSync(path.join(destDir1, 'stale.txt'), 'old\n');
  fs.writeFileSync(path.join(destDir1, 'old', 'inner.txt'), 'old\n');
  fs.writeFileSync(freshFile1, 'zip-v2');
  fs.writeFileSync(destFile1, 'zip-v1');

  replaceTargets(
    [[freshDir1, destDir1, true], [freshFile1, destFile1, false]],
    staging1,
    {
      rename: (src, dst) => {
        if (src === destDir1) throw Object.assign(new Error('locked'), { code: 'EPERM' });
        fs.renameSync(src, dst);
      },
    },
  );
  assert.equal(fs.readFileSync(path.join(destDir1, 'fresh.txt'), 'utf8'), 'new\n');
  assert.equal(fs.existsSync(path.join(destDir1, 'stale.txt')), false);
  assert.equal(fs.existsSync(path.join(destDir1, 'old')), false);
  assert.equal(fs.readFileSync(destFile1, 'utf8'), 'zip-v2');

  // 2. Backup failure before mutation must not wipe or sync untouched destination
  const staging2 = path.join(directory, 'staging2');
  const freshDir2 = path.join(staging2, 'fresh-dir');
  const destDir2 = path.join(directory, 'dest-dir-2');
  fs.mkdirSync(freshDir2, { recursive: true });
  fs.mkdirSync(destDir2, { recursive: true });
  fs.writeFileSync(path.join(freshDir2, 'fresh.txt'), 'overwrite\n');
  fs.writeFileSync(path.join(destDir2, 'original.txt'), 'keep-me\n');
  fs.writeFileSync(path.join(staging2, 'backup-0'), 'blocker');

  let syncCalled = false;
  assert.throws(() => {
    replaceTargets([[freshDir2, destDir2, true]], staging2, {
      rename: (src, dst) => {
        if (src === destDir2) throw Object.assign(new Error('locked'), { code: 'EPERM' });
        fs.renameSync(src, dst);
      },
      syncDir: () => {
        syncCalled = true;
        throw new Error('syncDir should not run when backup fails');
      },
    });
  });
  assert.equal(syncCalled, false, 'backup failure must abort before mutating destination');
  assert.equal(fs.readFileSync(path.join(destDir2, 'original.txt'), 'utf8'), 'keep-me\n');

  // 3a. Multi-target rollback when first entry used in-place sync and second fails
  const staging3 = path.join(directory, 'staging3');
  const freshDir3 = path.join(staging3, 'fresh-dir');
  const destDir3 = path.join(directory, 'dest-dir-3');
  const freshFile3 = path.join(staging3, 'fresh.zip');
  const destFile3 = path.join(directory, 'dest-3.zip');
  fs.mkdirSync(freshDir3, { recursive: true });
  fs.mkdirSync(destDir3, { recursive: true });
  fs.writeFileSync(path.join(freshDir3, 'after.txt'), 'new\n');
  fs.writeFileSync(path.join(destDir3, 'before.txt'), 'orig\n');
  fs.writeFileSync(freshFile3, 'zip-new');

  assert.throws(() => {
    replaceTargets([[freshDir3, destDir3, true], [freshFile3, destFile3, false]], staging3, {
      rename: (src, dst) => {
        if (src === destDir3) throw Object.assign(new Error('locked'), { code: 'EPERM' });
        if (src === freshFile3) throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
        fs.renameSync(src, dst);
      },
    });
  }, /ENOSPC|disk full/);
  assert.equal(fs.readFileSync(path.join(destDir3, 'before.txt'), 'utf8'), 'orig\n');
  assert.equal(fs.existsSync(path.join(destDir3, 'after.txt')), false);
  assert.equal(fs.existsSync(destFile3), false);

  // 3b. Multi-target rollback when first entry used atomic rename and second fails
  const staging4 = path.join(directory, 'staging4');
  const freshDir4 = path.join(staging4, 'fresh-dir');
  const destDir4 = path.join(directory, 'dest-dir-4');
  const freshFile4 = path.join(staging4, 'fresh.zip');
  const destFile4 = path.join(directory, 'dest-4.zip');
  fs.mkdirSync(freshDir4, { recursive: true });
  fs.mkdirSync(destDir4, { recursive: true });
  fs.writeFileSync(path.join(freshDir4, 'after.txt'), 'new\n');
  fs.writeFileSync(path.join(destDir4, 'before.txt'), 'orig\n');
  fs.writeFileSync(freshFile4, 'zip-new');

  assert.throws(() => {
    replaceTargets([[freshDir4, destDir4, true], [freshFile4, destFile4, false]], staging4, {
      rename: (src, dst) => {
        if (src === freshFile4) throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
        fs.renameSync(src, dst);
      },
    });
  }, /ENOSPC|disk full/);
  assert.equal(fs.readFileSync(path.join(destDir4, 'before.txt'), 'utf8'), 'orig\n');
  assert.equal(fs.existsSync(path.join(destDir4, 'after.txt')), false);
});

test('installAntigravityTopSkill rolls back already-written skill and prepareAntigravityTopSkills validates target types', t => {
  const directory = fixture(t);
  const pluginDir = path.join(directory, 'plugins', 'studymate');
  buildAntigravityPlugin({ output: pluginDir });

  // Preflight: reject regular file for skillsDir, regular file for destDir, and directory for destFile
  const rootAsFile = path.join(directory, 'skills-root-file');
  fs.writeFileSync(rootAsFile, 'not-a-dir', 'utf8');
  assert.throws(
    () => prepareAntigravityTopSkills({ pluginDir, skillsDir: rootAsFile, engineRoot: root }),
    /顶层技能根目录不是目录/,
  );

  const dirOccupiedByFile = path.join(directory, 'skills-dir-occupied');
  fs.mkdirSync(dirOccupiedByFile, { recursive: true });
  fs.writeFileSync(path.join(dirOccupiedByFile, 'liangsheng-tutor'), 'not-a-dir', 'utf8');
  assert.throws(
    () => prepareAntigravityTopSkills({ pluginDir, skillsDir: dirOccupiedByFile, engineRoot: root }),
    /存在同名非目录文件/,
  );
  assert.equal(fs.existsSync(path.join(dirOccupiedByFile, 'liangsheng-learning')), false);

  const fileOccupiedByDir = path.join(directory, 'skills-file-occupied');
  fs.mkdirSync(path.join(fileOccupiedByDir, 'liangsheng-tutor', 'SKILL.md'), { recursive: true });
  assert.throws(
    () => prepareAntigravityTopSkills({ pluginDir, skillsDir: fileOccupiedByDir, engineRoot: root }),
    /不是普通文件/,
  );
  assert.equal(fs.existsSync(path.join(fileOccupiedByDir, 'liangsheng-learning')), false);

  // Case A: pre-existing first skill is restored verbatim on second-skill failure
  const skillsDirA = path.join(directory, 'skills-a');
  fs.mkdirSync(path.join(skillsDirA, 'liangsheng-learning'), { recursive: true });
  fs.writeFileSync(path.join(skillsDirA, 'liangsheng-learning', 'SKILL.md'), 'EXISTING_CONTENT\n', 'utf8');

  let writesA = 0;
  assert.throws(() => {
    installAntigravityTopSkill({
      pluginDir,
      skillsDir: skillsDirA,
      engineRoot: root,
      writeFile: (file, data, enc) => {
        writesA += 1;
        if (writesA === 2) throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
        fs.writeFileSync(file, data, enc);
      },
    });
  }, /ENOSPC|disk full/);
  assert.equal(
    fs.readFileSync(path.join(skillsDirA, 'liangsheng-learning', 'SKILL.md'), 'utf8'),
    'EXISTING_CONTENT\n',
  );

  // Case B: freshly created first skill file and empty directory are removed on second-skill failure
  const skillsDirB = path.join(directory, 'skills-b');
  fs.mkdirSync(skillsDirB, { recursive: true });

  let writesB = 0;
  assert.throws(() => {
    installAntigravityTopSkill({
      pluginDir,
      skillsDir: skillsDirB,
      engineRoot: root,
      writeFile: (file, data, enc) => {
        writesB += 1;
        if (writesB === 2) throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
        fs.writeFileSync(file, data, enc);
      },
    });
  }, /ENOSPC|disk full/);
  assert.equal(fs.existsSync(path.join(skillsDirB, 'liangsheng-learning', 'SKILL.md')), false);
  assert.equal(fs.existsSync(path.join(skillsDirB, 'liangsheng-learning')), false);
});

test('workspace handoffs/, personas/, and local-env.yaml stay isolated from readLibrary and planExport', t => {
  const directory = fixture(t);
  const workspace = path.join(directory, 'vault');
  const { subjectDir } = writeExportWorkspace(workspace);

  fs.mkdirSync(path.join(workspace, '.learning', 'personas'), { recursive: true });
  fs.mkdirSync(path.join(subjectDir, 'handoffs', 'archive'), { recursive: true });
  fs.writeFileSync(path.join(workspace, '.learning', 'local-env.yaml'), 'os: "windows"\n', 'utf8');
  fs.writeFileSync(
    path.join(workspace, '.learning', 'personas', 'registry.yaml'),
    'default_persona: "mentor"\nsubjects:\n  demo: "mentor"\n',
    'utf8',
  );
  fs.writeFileSync(path.join(workspace, '.learning', 'personas', 'mentor.md'), '# Mentor\n', 'utf8');
  fs.writeFileSync(path.join(subjectDir, 'handoffs', 'dispatch-demo-var.md'), '# dispatch\n', 'utf8');
  fs.writeFileSync(path.join(subjectDir, 'handoffs', 'demo-var-checkpoint.md'), '# checkpoint\n', 'utf8');
  fs.writeFileSync(path.join(subjectDir, 'handoffs', 'demo-var-handoff.md'), '# handoff\n', 'utf8');
  fs.writeFileSync(path.join(subjectDir, 'handoffs', 'archive', 'demo-old-handoff.md'), '# archived\n', 'utf8');

  const lib = readLibrary({ workspace });
  assert.deepEqual(lib.unreadable, []);
  assert.deepEqual(lib.subjects.map(s => s.slug), ['demo']);

  const react = resolveReact({
    env: { ...process.env, STUDYMATE_REACT_DIR: fakeReactRoot(directory) },
    probeGlobal: false,
  });
  const plan = planExport({ workspace, react });
  assert.deepEqual(plan.manifest.subjects.map(s => s.slug), ['demo']);
  for (const product of plan.products) {
    assert.equal(product.path.includes('handoffs'), false, `Unexpected handoffs path in export: ${product.path}`);
    assert.equal(product.path.includes('personas'), false, `Unexpected personas path in export: ${product.path}`);
    assert.equal(product.path.includes('local-env'), false, `Unexpected local-env path in export: ${product.path}`);
    if (product.from) {
      assert.equal(product.from.includes('handoffs'), false);
      assert.equal(product.from.includes('personas'), false);
      assert.equal(product.from.includes('local-env'), false);
    }
  }
});

test('installAntigravityBundle rolls back pluginDir, archive, and first top skill if second top skill fails', t => {
  const directory = fixture(t);
  const pluginDir = path.join(directory, 'plugins', 'studymate');
  const archive = path.join(directory, 'plugins', 'studymate-antigravity.zip');
  const skillsDir = path.join(directory, 'skills');

  fs.mkdirSync(pluginDir, { recursive: true });
  fs.writeFileSync(path.join(pluginDir, '.studymate-build.json'), JSON.stringify({ generator: '@yunmiao/studymate', version: '0.0.0' }), 'utf8');
  fs.writeFileSync(path.join(pluginDir, 'PREV_PLUGIN.txt'), 'keep-prev-plugin\n', 'utf8');
  fs.writeFileSync(archive, 'PREV_ZIP_BYTES', 'utf8');
  fs.mkdirSync(path.join(skillsDir, 'liangsheng-learning'), { recursive: true });
  fs.writeFileSync(path.join(skillsDir, 'liangsheng-learning', 'SKILL.md'), 'PREV_TOP_SKILL\n', 'utf8');

  let writes = 0;
  assert.throws(() => {
    installAntigravityBundle({
      pluginDir,
      skillsDir,
      engineRoot: root,
      writeFile: (file, data, enc) => {
        writes += 1;
        if (writes === 2) throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
        fs.writeFileSync(file, data, enc);
      },
    });
  }, /ENOSPC|disk full/);

  assert.equal(fs.readFileSync(path.join(pluginDir, 'PREV_PLUGIN.txt'), 'utf8'), 'keep-prev-plugin\n');
  assert.equal(fs.existsSync(path.join(pluginDir, 'plugin.json')), false);
  assert.equal(fs.readFileSync(archive, 'utf8'), 'PREV_ZIP_BYTES');
  assert.equal(fs.readFileSync(path.join(skillsDir, 'liangsheng-learning', 'SKILL.md'), 'utf8'), 'PREV_TOP_SKILL\n');
  assert.equal(fs.existsSync(path.join(skillsDir, 'liangsheng-tutor')), false);
});

test('installPayload respects LIANGSHENG_STUDY_WORKSPACE > STUDYMATE_WORKSPACE > LEARN_WORKSPACE priority and handoff templates stay aligned', t => {
  const directory = fixture(t);
  const dshHome = path.join(directory, 'dsh-home');
  const wsLearn = path.join(directory, 'ws-learn');
  const wsStudymate = path.join(directory, 'ws-studymate');
  const wsLiangsheng = path.join(directory, 'ws-liangsheng');
  fs.mkdirSync(dshHome, { recursive: true });
  fs.mkdirSync(wsLearn, { recursive: true });
  fs.mkdirSync(wsStudymate, { recursive: true });
  fs.mkdirSync(wsLiangsheng, { recursive: true });

  const prevEnv = {
    LIANGSHENG_STUDY_WORKSPACE: process.env.LIANGSHENG_STUDY_WORKSPACE,
    STUDYMATE_WORKSPACE: process.env.STUDYMATE_WORKSPACE,
    LEARN_WORKSPACE: process.env.LEARN_WORKSPACE,
  };
  t.after(() => {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  process.env.LEARN_WORKSPACE = wsLearn;
  delete process.env.STUDYMATE_WORKSPACE;
  delete process.env.LIANGSHENG_STUDY_WORKSPACE;
  const r1 = installPayload({ dshHome, profile: 'web', version: '2.0.4' });
  assert.equal(r1.workspace, fs.realpathSync(wsLearn));

  process.env.STUDYMATE_WORKSPACE = wsStudymate;
  const r2 = installPayload({ dshHome, profile: 'web', version: '2.0.4' });
  assert.equal(r2.workspace, fs.realpathSync(wsStudymate));

  process.env.LIANGSHENG_STUDY_WORKSPACE = wsLiangsheng;
  const r3 = installPayload({ dshHome, profile: 'web', version: '2.0.4' });
  assert.equal(r3.workspace, fs.realpathSync(wsLiangsheng));

  // Cross-file parity between dispatch-*.md and *-handoff.md templates rendered in references/*.md
  const topPrepared = prepareAntigravityTopSkills({
    pluginDir: path.join(directory, 'plugins', 'studymate'),
    skillsDir: path.join(directory, 'skills-rendered'),
    engineRoot: root,
  });
  const learningPrep = topPrepared.prepared.find(item => item.name === 'liangsheng-learning');
  const tutorPrep = topPrepared.prepared.find(item => item.name === 'liangsheng-tutor');
  const dispatchRef = learningPrep?.files.find(file => file.relPosix === 'references/dispatch-and-sync.md')?.content || '';
  const handoffRef = tutorPrep?.files.find(file => file.relPosix === 'references/handoff-template.md')?.content || '';
  assert.ok(dispatchRef.length > 0, 'liangsheng-learning must render references/dispatch-and-sync.md');
  assert.ok(handoffRef.length > 0, 'liangsheng-tutor must render references/handoff-template.md');

  const extractTemplateFrontmatter = (markdown, label) => {
    const match = markdown.match(/```markdown\n---\n([\s\S]*?)\n---\n/);
    assert.ok(match, `${label} must contain a fenced markdown YAML frontmatter template`);
    return parseYaml(match[1], { file: label });
  };
  const dispatchYaml = extractTemplateFrontmatter(dispatchRef, 'dispatch-and-sync.md');
  const handoffYaml = extractTemplateFrontmatter(handoffRef, 'handoff-template.md');

  for (const field of ['dispatch_id', 'workspace', 'subject', 'subject_path', 'lesson_number', 'node_id', 'kind', 'part', 'total_parts', 'handoff_batch', 'visual_metaphors', 'persona', 'persona_file']) {
    assert.ok(Object.hasOwn(dispatchYaml, field), `liangsheng-learning dispatch template missing field: ${field}`);
    assert.ok(Object.hasOwn(handoffYaml, field), `liangsheng-tutor handoff template missing field: ${field}`);
  }
});

test('prepareAntigravityTopSkills recursively renders references/*.md without leftover uppercase placeholders and preserves $&/$$ paths', t => {
  const directory = fixture(t);
  const pluginDir = path.join(directory, 'plug-$&-$$-dir', 'studymate');
  const engineRoot = path.join(directory, 'eng-$&-$$-root');
  const skillsDir = path.join(directory, 'skills');
  const pluginPosix = path.resolve(pluginDir).split(path.sep).join('/');
  const enginePosix = path.resolve(engineRoot).split(path.sep).join('/');

  const { prepared } = prepareAntigravityTopSkills({ pluginDir, skillsDir, engineRoot });
  const expectedRefs = {
    'liangsheng-learning': ['SKILL.md', 'references/dispatch-and-sync.md'],
    'liangsheng-tutor': ['SKILL.md', 'references/handoff-template.md', 'references/visualization.md'],
  };

  for (const [skillName, relPaths] of Object.entries(expectedRefs)) {
    const item = prepared.find(entry => entry.name === skillName);
    assert.ok(item, `Missing prepared top skill: ${skillName}`);
    const renderedRelPaths = item.files.map(file => file.relPosix);
    for (const rel of relPaths) {
      assert.ok(renderedRelPaths.includes(rel), `${skillName} missing companion file: ${rel}`);
    }
    for (const file of item.files) {
      if (!file.relPosix.endsWith('.md')) continue;
      assert.equal(typeof file.content, 'string');
      assert.doesNotMatch(file.content, /\{\{[A-Z0-9_]+\}\}/, `${skillName}/${file.relPosix} has unreplaced uppercase placeholder`);
    }
  }

  // Verify literal $& and $$ path segments are never corrupted by String.prototype.replaceAll replacement patterns
  const learningSkill = prepared.find(entry => entry.name === 'liangsheng-learning');
  const tutorSkill = prepared.find(entry => entry.name === 'liangsheng-tutor');
  assert.ok(learningSkill.rendered.includes(pluginPosix), 'liangsheng-learning SKILL.md must preserve $& and $$ in PLUGIN_ROOT');
  assert.ok(learningSkill.rendered.includes(enginePosix), 'liangsheng-learning SKILL.md must preserve $& and $$ in ENGINE_ROOT');
  const dispatchRef = learningSkill.files.find(file => file.relPosix === 'references/dispatch-and-sync.md').content;
  assert.ok(dispatchRef.includes(pluginPosix), 'dispatch-and-sync.md must preserve $& and $$ in PLUGIN_ROOT');
  assert.ok(dispatchRef.includes(enginePosix), 'dispatch-and-sync.md must preserve $& and $$ in ENGINE_ROOT');
  const visRef = tutorSkill.files.find(file => file.relPosix === 'references/visualization.md').content;
  assert.ok(visRef.includes(pluginPosix), 'visualization.md must preserve $& and $$ in PLUGIN_ROOT');
  assert.ok(visRef.includes(enginePosix), 'visualization.md must preserve $& and $$ in ENGINE_ROOT');

  // Verify installAntigravityTopSkill writes companion references/*.md recursively to disk
  installAntigravityTopSkill({ pluginDir, skillsDir, engineRoot });
  for (const [skillName, relPaths] of Object.entries(expectedRefs)) {
    for (const rel of relPaths) {
      const diskPath = path.join(skillsDir, skillName, ...rel.split('/'));
      assert.ok(fs.existsSync(diskPath), `Installed companion file missing on disk: ${skillName}/${rel}`);
      assert.doesNotMatch(fs.readFileSync(diskPath, 'utf8'), /\{\{[A-Z0-9_]+\}\}/);
    }
  }
});
