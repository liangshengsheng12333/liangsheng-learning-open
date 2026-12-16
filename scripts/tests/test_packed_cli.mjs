import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { parseNpmPackOutput, validatePack } from '../release/release.mjs';
import { capture } from '../release/capture.mjs';
import { ROOT, tempDir } from './fixtures/tools.mjs';
import { fakeReactRoot, writeExportWorkspace } from './fixtures/export_workspace.mjs';

test('npm pack 后在隔离 node_modules 内启动全部六个公开命令', t => {
  const cwd = tempDir(t, 'studymate-packed-');
  const env = { ...process.env, npm_config_cache: path.join(cwd, 'cache'), npm_config_pack_destination: cwd };
  function run(command, args, dir = cwd) {
    const result = capture(command, args, { cwd: dir, env, timeout: 60000 });
    assert.equal(result.status, 0, args.join(' ') + '\n' + result.stderr + result.stdout);
    return result.stdout.trim();
  }

  const flags = ['pack', '--json', '--ignore-scripts', '--offline'];
  const packed = process.platform === 'win32'
    ? run(process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'npm.cmd', ...flags], ROOT)
    : run('npm', flags, ROOT);
  const pack = parseNpmPackOutput(packed);
  validatePack(pack);
  const files = pack.files.map(file => file.path);
  for (const required of ['bin/studymate.mjs', 'bin/antigravity/antigravity-plugin.mjs', 'lib/export/cli.ts',
    'lib/export/svg-sanitize.ts', 'lib/export/summary-map.ts', 'lib/data/handoff.ts']) assert.ok(files.includes(required), required);
  assert.deepEqual(files.filter(file => /bin\/openai|dsh-plugin|lib\/lab\/|skills\/dsh|cordis\.patch\.yml|render_summary_map\.py/i.test(file)), []);

  const installed = path.join(cwd, 'node_modules', pack.name);
  fs.mkdirSync(installed, { recursive: true });
  run('tar', ['-xzf', pack.filename, '--strip-components=1', '-C', installed]);
  const pkg = JSON.parse(fs.readFileSync(path.join(installed, 'package.json'), 'utf8'));
  const cli = (...args) => run(process.execPath, [path.join(installed, pkg.bin.studymate), ...args]);
  assert.equal(cli('--version'), pack.version);
  const help = cli('--help');
  for (const name of ['export', 'sanitize-svg', 'summary-map', 'handoff-check', 'handoff-apply', 'build-antigravity']) {
    assert.ok(help.includes('studymate ' + name), name);
  }
  fs.writeFileSync(path.join(cwd, 'input.svg'), '<svg><script>bad()</script><text>ok</text></svg>');
  cli('sanitize-svg', 'input.svg', 'clean.svg');
  const svg = fs.readFileSync(path.join(cwd, 'clean.svg'), 'utf8');
  assert.match(svg, /ok/);
  assert.doesNotMatch(svg, /script/);
  fs.writeFileSync(path.join(cwd, 'map.json'), JSON.stringify({ branches: [{ nodes: ['复盘'] }] }));
  cli('summary-map', 'map.json', 'map.svg');
  assert.match(fs.readFileSync(path.join(cwd, 'map.svg'), 'utf8'), /复盘/);

  env.STUDYMATE_REACT_DIR = fakeReactRoot(cwd);
  const { workspace, subjectDir } = writeExportWorkspace(path.join(cwd, 'ws'));
  assert.equal(JSON.parse(cli('export', '--workspace', workspace, '--json')).ok, true);
  const pending = path.join(subjectDir, 'handoffs', 'var-handoff.md');
  fs.mkdirSync(path.dirname(pending), { recursive: true });
  fs.writeFileSync(pending, '---\nsubject: demo\nnode_id: var\nstatus: completed\n---\n');
  for (const action of ['handoff-check', 'handoff-apply']) {
    assert.equal(JSON.parse(cli(action, '--workspace', workspace, '--file', pending, '--json')).status, 'ready');
  }
  assert.ok(fs.existsSync(path.join(subjectDir, 'handoffs/archive/var-handoff.md')));
  const output = path.join(cwd, 'build', 'studymate');
  cli('build-antigravity', '--output', output);
  assert.ok(fs.existsSync(path.join(output, 'plugin.json')));
  assert.ok(fs.statSync(path.join(cwd, 'build', 'studymate-antigravity.zip')).size > 0);

  // 隔离断言：typescript-runtime 钩子只擦除本包 lib/ 下的 .ts，不接管外部第三方 npm 包的 .ts。
  const thirdPartyDir = path.join(cwd, 'node_modules', 'third-party-ts');
  fs.mkdirSync(thirdPartyDir, { recursive: true });
  fs.writeFileSync(path.join(thirdPartyDir, 'package.json'), JSON.stringify({ name: 'third-party-ts', type: 'module' }));
  const thirdPartyEntry = path.join(thirdPartyDir, 'index.ts');
  fs.writeFileSync(thirdPartyEntry, 'export const externalValue: number = 42;\n');
  const hookUrl = pathToFileURL(path.join(installed, 'bin/shared/typescript-runtime.mjs')).href;
  const ownTsUrl = pathToFileURL(path.join(installed, 'lib/core/format.ts')).href;
  const thirdPartyUrl = pathToFileURL(thirdPartyEntry).href;
  const probeScript = [
    `await import(${JSON.stringify(hookUrl)});`,
    `const own = await import(${JSON.stringify(ownTsUrl)});`,
    'if (typeof own.cmpCodePoints !== "function") throw new Error("own ts not loaded");',
    'let blockedCode = "";',
    'try {',
    `  await import(${JSON.stringify(thirdPartyUrl)});`,
    '} catch (error) {',
    '  blockedCode = error?.code || error?.name || String(error);',
    '}',
    'if (!blockedCode) throw new Error("third-party .ts in node_modules was unexpectedly hijacked");',
    'console.log(blockedCode);',
  ].join('\n');
  const isolationCode = run(process.execPath, ['--input-type=module', '-e', probeScript], cwd);
  assert.match(isolationCode, /ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING|ERR_UNKNOWN_FILE_EXTENSION|SyntaxError/);
});
