// Keep CI's functional suites explicit so optional audits do not grow the gate.
// 「显式」的代价是新增套件会静默地永远不跑——所以下面有一条覆盖断言兜着。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { removeTreeSync } from '../../lib/util/fs-remove.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

// 支持文件与「按需手动跑」的脚本：新增套件要么接进某个组或 package.json 的按需入口，
// 要么明确登记到这里——不登记就会在下面报出来，不再有第三种「谁也不跑」的状态。
// browser/harness.mjs 是浏览器套件共用的骨架（探测二进制 + CDP + summary.json），自己不是套件。
const SUPPORT_FILES = new Set(['README.md', 'run_tests.sh', 'browser/harness.mjs']);
const MANUAL_ONLY = new Set([
  'browser/measure.mjs', 'browser/hovers.mjs', 'browser/shot.mjs',  // 手动看的浏览器脚本
]);

function suiteFiles() {
  const found = [];
  const walk = (dir, prefix = '') => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (entry.name !== '__pycache__' && entry.name !== 'fixtures') walk(path.join(dir, entry.name), relative);
        continue;
      }
      if (/\.[cm]?js$/.test(entry.name)) found.push(relative);
    }
  };
  walk(path.join(root, 'scripts', 'tests'));
  return found;
}

function declaredSuites() {
  const declared = new Set();
  for (const group of Object.values(groups)) {
    for (const name of group.node || []) declared.add(name);
    for (const name of group.tests || []) declared.add(name.replace(/^scripts\/tests\//, ''));
  }
  const packageInfo = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  for (const command of Object.values(packageInfo.scripts || {})) {
    for (const match of command.matchAll(/scripts\/tests\/([\w./-]+)/g)) declared.add(match[1]);
  }
  return declared;
}

function checkSuiteCoverage() {
  const declared = declaredSuites();
  const unlisted = suiteFiles().filter(name =>
    !declared.has(name) && !SUPPORT_FILES.has(name) && !MANUAL_ONLY.has(name));
  if (unlisted.length) {
    console.error('\n这些套件既不在默认门禁、也不在 package.json 的按需入口，更没有登记为手动：');
    for (const name of unlisted) console.error(`  scripts/tests/${name}`);
    console.error('接进 checks.mjs 的一个组、加一条 npm 脚本，或写进 checks.mjs 的 MANUAL_ONLY。');
    return false;
  }
  console.log(`套件覆盖：${suiteFiles().length} 个文件全部有归属`
    + `（当前组 ${mode}：${(groups[mode].node || []).length} 个 Node + `
    + `${(groups[mode].tests || []).length} 个 --test）`);
  return true;
}

/** `npm test` 这一串能摸到的脚本名（传递闭包）。用来回答一个问题：「CI 到底跑不跑它？」 */
function scriptsReachableFromTest() {
  const scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts || {};
  const reachable = new Set(['test']);
  for (let grew = true; grew;) {
    grew = false;
    for (const name of [...reachable]) {
      for (const match of (scripts[name] || '').matchAll(/npm run ([\w:-]+)/g)) {
        if (!reachable.has(match[1])) { reachable.add(match[1]); grew = true; }
      }
    }
  }
  return { scripts, reachable };
}

/** 只在按需入口上、而 `npm test` 摸不到的那些套件——**CI 一个都不会跑它们**。
    这条判据是算出来的而不是列出来的：新加一个按需入口，它自动进这张网。 */
function unreachableSuites() {
  const { scripts, reachable } = scriptsReachableFromTest();
  const inGroups = new Set(Object.values(groups).flatMap(group =>
    [...(group.node || []), ...(group.tests || [])].map(name => name.replace(/^scripts\/tests\//, ''))));
  const reached = new Set();
  for (const name of reachable) {
    for (const match of (scripts[name] || '').matchAll(/scripts\/tests\/([\w./-]+)/g)) reached.add(match[1]);
  }
  return suiteFiles().filter(name =>
    !inGroups.has(name) && !reached.has(name) && !SUPPORT_FILES.has(name) && !MANUAL_ONLY.has(name));
}

/** 这个文件解析得过吗？`node --check` 只解析、不执行，所以拿它问任何文件都没有副作用。
    解析不过就回一小段错误（够指到行列），过得去回 null。**批量那条路的退路**，见 `parseFailures`。 */
function parseError(absolutePath) {
  const result = spawnSync(process.execPath, ['--check', absolutePath], { windowsHide: true, encoding: 'utf8' });
  if (result.status === 0) return null;
  return (result.stderr || '').trim().split('\n').slice(0, 5).join('\n');
}

/* 一个进程问完所有文件：`vm.SourceTextModule` 只解析、不求值，102 个文件约 100ms。
   逐个 `node --check` 是同一件事但每个文件一次进程启动（102 个约 5s）——而 `npm test`
   会走两遍这里（core 与 --static），那个差价不能不当回事。 */
const BATCH_PARSE = `
const fs = require('node:fs');
const vm = require('node:vm');
const files = JSON.parse(fs.readFileSync(0, 'utf8'));
const bad = [];
for (const file of files) {
  try { new vm.SourceTextModule(fs.readFileSync(file, 'utf8'), { identifier: file }); }
  catch (error) { bad.push([file, String(error.message).split('\\n')[0]]); }
}
process.stdout.write(JSON.stringify(bad));
`;

/** 哪些文件解析不过：`Map<绝对路径, 一句话原因>`（全过就是空 Map）。

    批量那条路走不通时（比如哪天 `--experimental-vm-modules` 这个开关变了）退回逐个
    `node --check`——**两条路必须得出同一个结论**，否则判据自己就成了待观察的变量。
    反证在 `selfCheckGate`：同一对输入喂给这里，必须仍然分得清好坏。 */
function parseFailures(files) {
  if (files.length > 0) {
    const batch = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', '-e', BATCH_PARSE],
      { input: JSON.stringify(files), encoding: 'utf8', windowsHide: true });
    if (batch.status === 0 && batch.stdout) {
      try { return new Map(JSON.parse(batch.stdout)); } catch { /* 落到逐个检查 */ }
    }
  }
  const failures = new Map();
  for (const file of files) {
    const error = parseError(file);
    if (error) failures.set(file, error.split('\n').slice(0, 2).join(' '));
  }
  return failures;
}

/** 读 `node:test` 的汇总行。没有汇总行（不是 node:test 套件）时 `tests` 回 null——
    报 0 会让调用方把「没跑」当成「跑了 0 条」，而这两件事要分开。 */
function summarizeTestRun(output) {
  const read = key => {
    const match = new RegExp(`^ℹ ${key} (\\d+)$`, 'm').exec(output);
    return match ? Number(match[1]) : null;
  };
  const tests = read('tests');
  return { tests, fail: tests === null ? null : (read('fail') ?? 0) };
}

/**
 * 套件的**存活**：光有归属不够，还得证明它跑得起来。
 *
 * 按需入口也要检查语法错误与失效的模块依赖。
 *
 * 两条断言：
 *   · 解析：只解析、不执行，没有副作用；
 *   · 按需入口运行一次：退出码必须是 0 或 3（`EXIT_SKIP`），且真跑过就 `fail` 为 0、
 *     注册过至少一条测试——**空跑到「没跑过也不知道」正是要堵的形态**。
 *
 * 为什么只查「当前组之外」：当前组的文件马上会被真的跑一遍，语法错误当场就炸；
 * 这里要照亮的是今晚没人跑的那半边。代价约 0.3s，且随模式自适应
 * （CI 跑 core，于是 31 个非 core 文件被解析一遍；`--static` 时是 79 个；`--browser` 时反过来）。
 */
function checkSuiteLiveness() {
  /* 组里两种写法的前缀不一样：`node` 那半边本来就是相对 `scripts/tests/` 的
     （`browser/reading_test.mjs`），`tests` 那半边带完整前缀——两边都要归一化，
     否则「当前组之外」会变成「全部」，把当前组自己解析一遍（且失去自适应的意义）。 */
  const inGroup = new Set([...(groups[mode].node || []), ...(groups[mode].tests || [])]
    .map(name => name.replace(/^scripts\/tests\//, '')));
  const outside = suiteFiles().filter(name => !inGroup.has(name));
  const problems = [];

  const broken = parseFailures(outside.map(name => path.join(root, 'scripts', 'tests', name)));
  for (const [absolute, reason] of broken) {
    problems.push(`scripts/tests/${path.relative(path.join(root, 'scripts', 'tests'), absolute)} 解析不过`
      + `（当前组 ${mode} 不会跑它，所以只有这里能看见）：${reason}`);
  }

  const onDemand = mode === 'core' ? unreachableSuites() : [];
  for (const file of onDemand) {
    const result = spawnSync(process.execPath, ['--test', path.join(root, 'scripts', 'tests', file)], {
      windowsHide: true, encoding: 'utf8',
    });
    const output = `${result.stdout || ''}\n${result.stderr || ''}`;
    if (result.status !== 0 && result.status !== 3) {
      problems.push(`scripts/tests/${file} 空跑起不来（退出码 ${result.status}，期望 0 或 3）：\n`
        + `${output.trim().split('\n').slice(0, 6).join('\n')}`);
      continue;
    }
    const { tests, fail } = summarizeTestRun(output);
    if (tests === null) continue;                       // 不是 node:test 汇总（例如纯脚本），不猜
    if (fail !== 0) problems.push(`scripts/tests/${file} 空跑里有 ${fail} 条失败`);
    else if (tests < 1) problems.push(`scripts/tests/${file} 空跑一条测试都没注册`);
  }

  if (problems.length) {
    console.error('\n套件存活检查没过：');
    for (const problem of problems) console.error(`\n${problem}`);
    console.error('\n这些套件不在当前门禁组里，所以只有这一条断言能看见它们。');
    return false;
  }
  const onDemandNote = mode === 'core'
    ? `；按需入口上 ${onDemand.length} 个套件空跑都起得来（${onDemand.join('、')}）`
    : '（按需入口空跑已在 core 门禁中覆盖）';
  console.log(`套件存活：当前组之外 ${outside.length} 个文件都解析得过${onDemandNote}`);
  return true;
}

/**
 * 反证：**上面两条判据本身还张着**。
 *
 * 只断言「真实套件都过」的话，判据哪天退化成恒真也照样绿——`test_architecture_boundaries.mjs`
 * 拿合成图钉住自己那张网，是同一条纪律。这里更便宜：两条判据都收成了纯函数，直接喂坏输入。
 * 每次门禁都跑，约 40ms。
 */
function selfCheckGate() {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'studymate-gate-self-'));
  try {
    /* 一次同时喂好、坏两个文件：判据必须**两个方向都对**——坏的报出来，好的放过。
       只验「坏的报出来」的话，一个恒报错的判据也能过，门禁会永远红。 */
    const bad = path.join(scratch, 'syntax-error.mjs');
    fs.writeFileSync(bad, 'export const oops = }));\n');
    const good = path.join(scratch, 'fine.mjs');
    fs.writeFileSync(good, 'export const ok = 1;\n');

    const verdict = parseFailures([good, bad]);
    if (!verdict.has(bad)) throw new Error('反证失败：故意的语法错误没被判据抓出来');
    if (verdict.has(good)) throw new Error(`反证失败：一个合法文件被判成解析不过（${verdict.get(good)}）`);
    if (parseFailures([]).size !== 0) throw new Error('反证失败：空输入却报出了失败');
  } finally {
    removeTreeSync(scratch);
  }

  const sample = 'ℹ tests 4\nℹ pass 0\nℹ fail 0\nℹ skipped 4\n';
  if (summarizeTestRun(sample).tests !== 4 || summarizeTestRun(sample).fail !== 0) {
    throw new Error('反证失败：node:test 汇总行读不出来');
  }
  if (summarizeTestRun('ℹ tests 4\nℹ fail 2\n').fail !== 2) {
    throw new Error('反证失败：失败条数读不出来');
  }
  if (summarizeTestRun('not a test run').tests !== null) {
    throw new Error('反证失败：没有汇总行却报出了一个测试数');
  }
}

const groups = {
  core: {
    tests: [
      'scripts/release/release.test.mjs',
      // 数据层与基础工具的特征化测试（lib/data/* 与 lib/util/*）
      'scripts/tests/test_host_library_payload.mjs',
      'scripts/tests/test_host_reference_fence.mjs',
      'scripts/tests/test_host_path_boundary.mjs',
      'scripts/tests/test_host_paths.mjs',
      'scripts/tests/test_host_route_envelope.mjs',
      'scripts/tests/test_host_perf_budget.mjs',
      'scripts/tests/test_host_yaml_workspace.mjs',
      'scripts/tests/test_host_attempts_fence.mjs',
      'scripts/tests/test_host_v02_workspace.mjs',
      // 纯函数域 lib/core/**：内容格式、锚点、记忆、校验器、规则、图片头与模型探测 + 覆盖率下限门禁
      'scripts/tests/test_core_format.mjs',
      'scripts/tests/test_core_anchors.mjs',
      'scripts/tests/test_core_lesson.mjs',
      'scripts/tests/test_core_schema_subset.mjs',
      'scripts/tests/test_core_memory.mjs',
      'scripts/tests/test_core_image_model.mjs',
      'scripts/tests/test_validators_curriculum.mjs',
      'scripts/tests/test_validators_progress_subject.mjs',
      'scripts/tests/test_validators_handoff.mjs',
      'scripts/tests/test_rules_pure.mjs',
      'scripts/tests/test_core_fence_questions.mjs',
      'scripts/tests/test_core_coverage_floor.mjs',
      // 离线阅读端（lib/client.js）契约与渲染回归
      'scripts/tests/test_client_tokens.mjs',
      'scripts/tests/test_client_typography.mjs',
      'scripts/tests/test_client_pure.mjs',
      'scripts/tests/test_client_panes.mjs',
      'scripts/tests/test_client_reading_position.mjs',
      'scripts/tests/test_client_lab_run.mjs',
      'scripts/tests/test_client_related.mjs',
      'scripts/tests/test_client_quiz_fields.mjs',
      'scripts/tests/test_client_search_index.mjs',
      'scripts/tests/test_client_fold_empty_state.mjs',
      'scripts/tests/test_client_unreadable.mjs',
      'scripts/tests/test_client_attempt_fence.mjs',
      'scripts/tests/test_client_ask_panel.mjs',
      'scripts/tests/test_client_ask_quote.mjs',
      'scripts/tests/test_client_ask_chip.mjs',
      'scripts/tests/test_watch_client.mjs',
      // 架构边界与依赖无环断言
      'scripts/tests/test_architecture_boundaries.mjs',
      // 导出域 lib/export/** 与 KaTeX 离线资源
      'scripts/tests/test_export_static_page.mjs',
      'scripts/tests/test_export_leak_guard.mjs',
      'scripts/tests/test_export_cli.mjs',
      'scripts/tests/test_host_math_route.mjs',
      'scripts/tests/test_client_math.mjs',
      // 凉笙学习融合特性、CLI MVP 与思维模型管线
      'scripts/tests/test_liangsheng_fusion.mjs',
      'scripts/tests/test_cli_mvp.mjs',
      'scripts/tests/test_packed_cli.mjs',
    ],
  },
  '--static': {
    tests: [
      'scripts/tests/test_antigravity_skills.mjs',
      'scripts/tests/test_skill_contracts.mjs',
      'scripts/tests/test_skill_rules.mjs',
      'scripts/tests/test_skill_frontmatter.mjs',
      'scripts/tests/test_statuses.mjs',
      'scripts/tests/test_release_metadata.mjs',
      'scripts/tests/test_docs_references.mjs',
      'scripts/tests/test_memory_rename.mjs',
    ],
  },
  '--browser': {
    node: [
      'browser/reading_test.mjs',
      'browser/reading_position_test.mjs',
      'browser/export_file_test.mjs',
      'browser/reading_routes_test.mjs',
      'browser/lesson_body_test.mjs',
      'browser/ask_quote_test.mjs',
      'browser/related_links_test.mjs',
    ],
  },
};
const mode = process.argv[2] || 'core';
if (process.argv.length > 3 || !Object.hasOwn(groups, mode)) {
  console.error('Usage: node scripts/release/checks.mjs [--static|--browser]');
  process.exit(2);
}

process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
let failed = false;
function run(command, args) {
  console.log(`\n${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, {
    stdio: 'inherit', windowsHide: true,
    env: { ...process.env },
  });
  if (result.error) console.error(result.error.message);
  failed ||= result.status !== 0;
}
if (!checkSuiteCoverage()) process.exit(2);
try {
  selfCheckGate();                                    // 先证明判据自己还张着，再拿它判真实套件
} catch (error) {
  console.error(`\n门禁自检没过：${error.message}`);
  process.exit(2);
}
if (!checkSuiteLiveness()) process.exit(2);

const group = groups[mode];
for (const file of group.node || []) run(process.execPath, [`scripts/tests/${file}`]);
if (group.tests?.length) run(process.execPath, ['--test', ...group.tests]);
process.exitCode = failed ? 1 : 0;
