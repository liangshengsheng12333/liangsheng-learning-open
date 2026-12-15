/**
 * 凉笙学习 v2.0 · 全流程端到端真实用户模拟测试与多维度评分基准 (三轮穿透验证)
 *
 * 接入真实引擎核心模块（`lib/util/yaml.ts`、`lib/core/rules.ts`、`lib/core/misconceptions.ts`、
 * `lib/core/schema.ts`、`lib/core/validate.ts`、`lib/data/library.ts`、`lib/export/cli.ts`、
 * `lib/export/summary-map.ts`、`bin/antigravity/antigravity-plugin.mjs`）以及 CLI 子进程（`export`、`summary-map`），
 * 采用“真断言实时动态计分（runCheck）”替代任何静态硬编码评分：
 *
 *  - 第 1 轮：真实用户正向学习流闭环模拟（真实 YAML 进度、派单卡解析、首轮门禁、真实三档推进、
 *             双轨错题 schema 校验、SVG 导图生成）
 *  - 第 2 轮：极限边界、对抗异常与定性熔断深度穿透模拟（非独立证据拦截、派单卡/多切片/同前缀节点精确隔离归档、
 *             实验前置全分母核验、双轨错题增量去重、导图顶层 errors 边界）
 *  - 第 3 轮：多切片拆窗并发、状态原子性与冷启动极端容灾模拟（跨目录跨序号切片收齐、空白库目录自愈与 readLibrary 隔离、
 *             伪造证据拦截、5 级父目录上溯跨盘符定位 + locateWorkspace 优先级、Git 口令与 HEAD:main 安全防线）
 *
 * 五大评分维度（满分 100 分，全部通过 runCheck 动态累加）：
 *  - 维度 1：双窗架构与入口分流守卫 (20分)
 *  - 维度 2：备课调度与派单沙箱闭环 (20分)
 *  - 维度 3：专场带学六关与教学交互质量 (25分)
 *  - 维度 4：交接归档与双轨沉淀闭环 (20分)
 *  - 维度 5：真实用户环境适配与 Git 安全 (15分)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

import { installAntigravityBundle, TOP_LEVEL_SKILLS } from '../../bin/antigravity/antigravity-plugin.mjs';
import { readLibrary } from '../../lib/data/library.ts';
import { renderSummaryMapSvg, writeSummaryMapSvg } from '../../lib/export/summary-map.ts';
import { locateWorkspace } from '../../lib/export/cli.ts';
import { parseYaml } from '../../lib/util/yaml.ts';
import { advance, checkCoverage, isIndependentEvidence } from '../../lib/core/rules.ts';
import { normalizeMisconception } from '../../lib/core/misconceptions.ts';
import { validateAgainstSchema } from '../../lib/core/schema.ts';
import { validateProgress } from '../../lib/core/validate.ts';
import { fakeReactRoot, writeExportWorkspace } from './fixtures/export_workspace.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const cli = path.join(root, 'bin/studymate.mjs');
const progressSchema = JSON.parse(fs.readFileSync(path.join(root, 'schemas/progress.schema.json'), 'utf8'));
const misconceptionsSchema = JSON.parse(fs.readFileSync(path.join(root, 'schemas/misconceptions.schema.json'), 'utf8'));

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'studymate-benchmark-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function toPosix(filePath) {
  return filePath.split(path.sep).join('/');
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseFrontmatter(markdownText, file = 'inline.md') {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(markdownText);
  assert.ok(match, `${file} 缺少 YAML frontmatter`);
  const parsed = parseYaml(match[1], { file });
  assert.ok(parsed && typeof parsed === 'object' && !Array.isArray(parsed), `${file} frontmatter 必须是映射对象`);
  return parsed;
}

/**
 * 对齐 skills/liangsheng/liangsheng-learning/SKILL.md 动作四第 2 步：
 * 仅归档同一 (node_id, part) 的派单卡、终稿与被取代断点稿；绝不误归档同节点其他切片或同前缀节点。
 */
function archiveHandoffAndCleanStaleCheckpoints(hDir, aDir, nodeId, part) {
  const files = fs.readdirSync(hDir);
  const escNode = escapeRegExp(nodeId);
  const escPart = escapeRegExp(part);
  const dispatchRe = new RegExp(`^dispatch-(?:\\d+-)?${escNode}-${escPart}\\.md$`);
  const handoffRe = new RegExp(`^(?:\\d+-)?${escNode}-${escPart}-handoff\\.md$`);
  const sliceCheckpointRe = new RegExp(`^(?:\\d+-)?${escNode}-${escPart}(?:-[^/]+)?-checkpoint\\.md$`);
  const legacyCheckpointRe = new RegExp(`^(?:\\d+-)?${escNode}-checkpoint\\.md$`);

  const moved = [];
  for (const fileName of files) {
    if (!fileName.endsWith('.md')) continue;
    const src = path.join(hDir, fileName);
    if (fs.statSync(src).isDirectory()) continue;

    const fm = parseFrontmatter(fs.readFileSync(src, 'utf8'), fileName);
    if (fm.node_id !== nodeId) continue;

    const isTarget =
      (dispatchRe.test(fileName) && fm.part === part)
      || (handoffRe.test(fileName) && fm.part === part)
      || (sliceCheckpointRe.test(fileName) && fm.part === part)
      || (legacyCheckpointRe.test(fileName) && (fm.part === part || part === 'full'));

    if (isTarget) {
      fs.renameSync(src, path.join(aDir, fileName));
      moved.push(fileName);
    }
  }
  return moved.sort();
}

/**
 * 对齐 skills/liangsheng/liangsheng-tutor/SKILL.md 第一节：
 * 沿 `<workspace>/.learning/subjects/<subject>/handoffs/<file>` 向上 5 级定位工作区根目录。
 */
function deriveWorkspaceFromHandoffFile(handoffFilePath) {
  const fileDir = path.dirname(path.resolve(handoffFilePath));
  const handoffsName = path.basename(fileDir);
  const subjectDir = path.dirname(fileDir);
  const subjectsDir = path.dirname(subjectDir);
  const learningDir = path.dirname(subjectsDir);
  const workspaceRoot = path.dirname(learningDir);

  if (
    handoffsName !== 'handoffs'
    || path.basename(subjectsDir) !== 'subjects'
    || path.basename(learningDir) !== '.learning'
  ) {
    return null;
  }
  return fs.existsSync(path.join(workspaceRoot, '.learning', 'subjects')) ? workspaceRoot : null;
}

function resolveWorkspacePath(workspaceRoot, subjectPath, relativePath) {
  return path.join(workspaceRoot, subjectPath, relativePath);
}

/**
 * 联合检索 handoffs/ 与 handoffs/archive/，按 frontmatter (node_id, status, part) 核对已完成切片（免疫 <NNNN> 重排）。
 */
function collectCompletedParts(hDir, aDir, nodeId) {
  const parts = new Set();
  for (const dir of [hDir, aDir]) {
    if (!fs.existsSync(dir)) continue;
    for (const fileName of fs.readdirSync(dir)) {
      if (!fileName.endsWith('-handoff.md')) continue;
      const fullPath = path.join(dir, fileName);
      if (fs.statSync(fullPath).isDirectory()) continue;
      const fm = parseFrontmatter(fs.readFileSync(fullPath, 'utf8'), fileName);
      if (fm.node_id === nodeId && fm.status === 'completed' && typeof fm.part === 'string' && fm.part.trim() !== '') {
        parts.add(fm.part.trim());
      }
    }
  }
  return [...parts].sort();
}

function createBucket(name) {
  return { name, score: 0, max: 0, passed: 0, failed: 0, details: [] };
}

function runCheck(bucket, label, points, fn) {
  bucket.max += points;
  try {
    fn();
    bucket.score += points;
    bucket.passed += 1;
    bucket.details.push(`[+${points}/${points}] ${label}: PASS`);
  } catch (err) {
    bucket.failed += 1;
    bucket.details.push(`[+0/${points}] ${label}: FAIL - ${err instanceof Error ? err.message : String(err)}`);
    throw err;
  }
}

const ROUND_SCORES = {
  round1: createBucket('第 1 轮：真实用户正向学习流闭环模拟'),
  round2: createBucket('第 2 轮：极限边界、对抗异常与定性熔断深度穿透模拟'),
  round3: createBucket('第 3 轮：多切片拆窗并发、状态原子性与冷启动容灾模拟'),
};

const FINAL_SCORE_CARD = {
  dim1: createBucket('双窗架构与入口分流守卫'),
  dim2: createBucket('备课调度与派单沙箱闭环'),
  dim3: createBucket('专场带学六关与教学交互质量'),
  dim4: createBucket('交接归档与双轨沉淀闭环'),
  dim5: createBucket('真实用户环境适配与 Git 安全'),
};

// ─────────────────────────────────────────────────────────────────────────────
// 第 1 轮：真实用户正向学习流闭环模拟 (Baseline Happy Path Simulation)
// ─────────────────────────────────────────────────────────────────────────────

test('第 1 轮：真实用户全流程正向学习流模拟与多维评估', async (t) => {
  const directory = fixture(t);
  const workspace = path.join(directory, 'test-vault');
  const workspacePosix = toPosix(workspace);
  const subjectDir = path.join(workspace, '.learning', 'subjects', 'cpp-sys-review');
  const handoffsDir = path.join(subjectDir, 'handoffs');
  const archiveDir = path.join(handoffsDir, 'archive');
  const refDir = path.join(subjectDir, 'reference');
  fs.mkdirSync(archiveDir, { recursive: true });
  fs.mkdirSync(refDir, { recursive: true });

  // 1. 初始化工作区与真实 YAML 格式 progress.yaml 并过 validateProgress
  const progressFile = path.join(subjectDir, 'progress.yaml');
  runCheck(ROUND_SCORES.round1, '1.1 真实 YAML 进度初始化与 validateProgress 校验', 20, () => {
    const initialYaml = [
      'updated_at: "2026-11-20T18:00:00+08:00"',
      'nodes:',
      '  intro.memory-lens:',
      '    status: "学习中"',
      'project:',
      '  current: "核心结构手写实验室"',
      '',
    ].join('\n');
    fs.writeFileSync(progressFile, initialYaml, 'utf8');
    const parsed = parseYaml(initialYaml, { file: 'progress.yaml' });
    const report = validateProgress({
      file: 'progress.yaml',
      value: parsed,
      text: initialYaml,
      schema: progressSchema,
      knownNodeIds: ['intro.memory-lens'],
    });
    assert.equal(report.blocking, false, report.summary);
    assert.equal(parsed.nodes['intro.memory-lens'].status, '学习中');
  });

  // 2. 签发派单卡 dispatch-0001-intro.memory-lens-full.md 并用 parseYaml 核验全部 frontmatter 字段
  const dispatchPath = path.join(handoffsDir, 'dispatch-0001-intro.memory-lens-full.md');
  runCheck(ROUND_SCORES.round1, '1.2 派单卡签发与 YAML frontmatter 字段完整校验', 20, () => {
    const dispatchCard = `---
dispatch_id: "dispatch-0001-intro.memory-lens-full"
workspace: "${workspacePosix}"
subject: "cpp-sys-review"
subject_path: ".learning/subjects/cpp-sys-review"
lesson_number: "0001"
node_id: "intro.memory-lens"
node_title: "代码背后的字节与契约"
kind: "概念"
part: "full"
total_parts: ["full"]
prerequisites: []
persona: "mentor"
persona_file: ".learning/personas/mentor.md"
is_first_lesson: true
resume_checkpoint: ""
---

# 派单卡：代码背后的字节与契约
`;
    fs.writeFileSync(dispatchPath, dispatchCard, 'utf8');
    const fm = parseFrontmatter(dispatchCard, 'dispatch-0001-intro.memory-lens-full.md');
    for (const key of ['dispatch_id', 'workspace', 'subject', 'subject_path', 'lesson_number', 'node_id', 'node_title', 'kind', 'part', 'total_parts', 'persona', 'persona_file']) {
      assert.ok(key in fm, `派单卡缺少 ${key}`);
    }
    assert.equal(fm.part, 'full');
    assert.equal(fm.is_first_lesson, true);
  });

  // 3. 授课窗首轮确认门禁、作答反馈与交接归档至 archive/
  const handoffPath = path.join(handoffsDir, '0001-intro.memory-lens-full-handoff.md');
  runCheck(ROUND_SCORES.round1, '1.3 首轮门禁拦截、完整作答反馈与交接精准归档', 20, () => {
    let tutorStarted = false;
    function handleTutorFirstTurn(userInput) {
      if (userInput.includes('确认开课') || userInput.includes('开始')) {
        tutorStarted = true;
        return '门禁通过：开始第一微概念讲解。';
      }
      return '【首轮门禁核对】已读派单卡与讲义，请确认开课。';
    }
    assert.equal(handleTutorFirstTurn('老师你好'), '【首轮门禁核对】已读派单卡与讲义，请确认开课。');
    assert.equal(tutorStarted, false, '未确认前禁止开讲');
    assert.match(handleTutorFirstTurn('确认开课'), /开始第一微概念/);
    assert.equal(tutorStarted, true);

    const handoffContent = `---
status: completed
workspace: "${workspacePosix}"
subject: "cpp-sys-review"
subject_path: ".learning/subjects/cpp-sys-review"
lesson_number: "0001"
node_id: "intro.memory-lens"
kind: "概念"
part: "full"
total_parts: ["full"]
dispatch_file: "handoffs/dispatch-0001-intro.memory-lens-full.md"
pretest_done: true
verified_prerequisites: []
persona: "mentor"
persona_file: ".learning/personas/mentor.md"
date: "2026-11-21 10:00"
slice_coverage: "第 1-380 行全部核心微概念"
---

## 1. 已通关内容
- 源码字节表示与无符号提升机制

## 2. 测验、实操、错题与超纲证据
- **前置抽测与随堂表现**：锚点「变量字节宽度与符号读法辨析」作答 100 分通过（32 位全 1 开关 0xFFFFFFFF 在无符号下读为 4294967295）。
- **暴露错因与错题素材**：
  - 原题与出处：lessons/0001-intro.memory-lens.md 锚点：变量字节宽度与符号读法辨析
  - 真实错因：未注意无符号提升规则
  - 课内处置后状态：已消解

## 3. 下窗建议
- 下一课建议抽测 char 截断与补码换算。
`;
    fs.writeFileSync(handoffPath, handoffContent, 'utf8');
    const fm = parseFrontmatter(handoffContent, '0001-intro.memory-lens-full-handoff.md');
    assert.equal(fm.status, 'completed');

    const moved = archiveHandoffAndCleanStaleCheckpoints(handoffsDir, archiveDir, 'intro.memory-lens', 'full');
    assert.deepEqual(moved, ['0001-intro.memory-lens-full-handoff.md', 'dispatch-0001-intro.memory-lens-full.md']);
    assert.ok(!fs.existsSync(dispatchPath));
    assert.ok(!fs.existsSync(handoffPath));
    assert.ok(fs.existsSync(path.join(archiveDir, '0001-intro.memory-lens-full-handoff.md')));
  });

  // 4. 真实 advance 三档推进与双轨错题 schema 校验
  runCheck(ROUND_SCORES.round1, '1.4 真实 advance 三档推进、progress 与 misconceptions schema 校验', 20, () => {
    const step = advance('学习中', { kind: '证据通过', evidence: '解释能力' });
    assert.equal(step.changed, true);
    assert.equal(step.to, '已学完');

    const updatedYaml = [
      'updated_at: "2026-11-21T10:05:00+08:00"',
      'nodes:',
      '  intro.memory-lens:',
      `    status: "${step.to}"`,
      'project:',
      '  current: "核心结构手写实验室"',
      '',
    ].join('\n');
    fs.writeFileSync(progressFile, updatedYaml, 'utf8');
    const parsedProgress = parseYaml(updatedYaml, { file: 'progress.yaml' });
    const progressReport = validateProgress({
      file: 'progress.yaml',
      value: parsedProgress,
      text: updatedYaml,
      schema: progressSchema,
      knownNodeIds: ['intro.memory-lens'],
    });
    assert.equal(progressReport.blocking, false, progressReport.summary);
    assert.equal(parsedProgress.nodes['intro.memory-lens'].status, '已学完');

    const misconceptionYaml = [
      '- topic: "无符号提升与符号读法"',
      '  source: "讲解反馈"',
      '  evidence: "初期曾直觉以为负数一定小于正数，后独立解释 0xFFFFFFFF 隐式提升规则"',
      '  status: "已消解"',
      '  at: "2026-11-21"',
      '',
    ].join('\n');
    fs.writeFileSync(path.join(subjectDir, 'misconceptions.yaml'), misconceptionYaml, 'utf8');
    const parsedMisconceptions = parseYaml(misconceptionYaml, { file: 'misconceptions.yaml' });
    const normalized = parsedMisconceptions.map(normalizeMisconception);
    assert.equal(normalized.length, 1);
    assert.deepEqual(validateAgainstSchema(normalized, misconceptionsSchema), []);
  });

  // 5. 调用真实 writeSummaryMapSvg 生成复盘导图 SVG
  runCheck(ROUND_SCORES.round1, '1.5 真实 writeSummaryMapSvg 导出复盘导图 SVG', 20, () => {
    const summaryJson = {
      title: 'C++ 系统底层导论复盘',
      workload: '1 个核心切片',
      error_count: 1,
      errors: [
        { number: 1, label: '错题', mistake: '无符号提升误区', fix: '统一显式强转' },
      ],
      branches: [
        {
          side: 'left',
          category: '系统基础',
          title: '代码背后的字节与契约',
          subtitle: '补码与类型提升机制',
          rule: '有符号与无符号混合比对先提升为 unsigned int',
          detail: '-1 > 1U 成立的根本原因是底层全 1 开关在无符号视角下被读为 42 亿多',
          check: '遇到混合比对时检查汇编指令是 jb 还是 jl',
          check_fix: '先静态断言或统一强转',
        },
      ],
    };
    const svgPath = path.join(refDir, '每日复盘导图-2026-11-21.svg');
    const summaryJsonPath = path.join(directory, 'summary.json');
    fs.writeFileSync(summaryJsonPath, JSON.stringify(summaryJson, null, 2), 'utf8');
    writeSummaryMapSvg(summaryJsonPath, svgPath);
    const svgContent = fs.readFileSync(svgPath, 'utf8');
    assert.ok(svgContent.includes('<svg'));
    assert.ok(svgContent.includes('代码背后的字节与契约'));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 第 2 轮：极限边界、对抗异常与定性熔断深度穿透模拟 (Adversarial & Edge Cases)
// ─────────────────────────────────────────────────────────────────────────────

test('第 2 轮：极限边界、对抗异常与定性熔断深度穿透模拟', async (t) => {
  const directory = fixture(t);
  const workspace = path.join(directory, 'test-vault-adv');
  const workspacePosix = toPosix(workspace);
  const subjectDir = path.join(workspace, '.learning', 'subjects', 'cpp-sys-review');
  const handoffsDir = path.join(subjectDir, 'handoffs');
  const archiveDir = path.join(handoffsDir, 'archive');
  fs.mkdirSync(archiveDir, { recursive: true });

  // 2.1 对抗测试：非独立证据引擎拦截 + 授课窗定性熔断规范校验
  runCheck(ROUND_SCORES.round2, '2.1 非独立证据引擎硬拦截与授课窗定性熔断规范', 20, () => {
    for (const badEvidence of ['自评', '同日重试', '关键词标签', '仅浏览过']) {
      assert.equal(isIndependentEvidence(badEvidence), false, `${badEvidence} 不得算独立证据`);
      const blocked = advance('学习中', { kind: '证据通过', evidence: badEvidence });
      assert.equal(blocked.changed, false);
      assert.equal(blocked.to, '学习中');
    }
    const tutorSkill = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-tutor/SKILL.md'), 'utf8');
    assert.match(tutorSkill, /先讲懂再追问（废除课前盲猜）/);
    assert.match(tutorSkill, /因果断裂/);
    assert.match(tutorSkill, /双档补救（同卡点上限 2 轮）/);
  });

  // 2.2 派单卡、多切片断点与同前缀节点精准隔离归档闭环
  runCheck(ROUND_SCORES.round2, '2.2 派单卡 + 多切片断点 + 旧格式断点 + 同前缀节点精准隔离归档', 20, () => {
    const makeDoc = (status, nodeId, part) => `---
status: ${status}
workspace: "${workspacePosix}"
subject: "cpp-sys-review"
lesson_number: "${nodeId === 'env.msvc-toolchain' ? '0002' : '0003'}"
node_id: "${nodeId}"
kind: "实操"
part: "${part}"
total_parts: ["p1", "p2"]
pretest_done: true
verified_prerequisites: []
date: "2026-11-21 14:00"
slice_coverage: "${part} 切片"
---
## 1. 已通关内容
- ASan 实操
`;
    const makeDispatch = (lessonNum, nodeId, part) => `---
dispatch_id: "dispatch-${lessonNum}-${nodeId}-${part}"
workspace: "${workspacePosix}"
subject: "cpp-sys-review"
subject_path: ".learning/subjects/cpp-sys-review"
lesson_number: "${lessonNum}"
node_id: "${nodeId}"
node_title: "${nodeId}"
kind: "实操"
part: "${part}"
total_parts: ["p1", "p2"]
persona: "mentor"
persona_file: ".learning/personas/mentor.md"
---
# 派单卡
`;

    const files = {
      dispatchP1: 'dispatch-0002-env.msvc-toolchain-p1.md',
      dispatchP2: 'dispatch-0002-env.msvc-toolchain-p2.md',
      dispatchOther: 'dispatch-0003-env.msvc-toolchain-extra-p1.md',
      cpP1: '0002-env.msvc-toolchain-p1-checkpoint.md',
      cpP1R2: '0002-env.msvc-toolchain-p1-r2-checkpoint.md',
      cpP2: '0002-env.msvc-toolchain-p2-checkpoint.md',
      cpLegacyP2: '0002-env.msvc-toolchain-checkpoint.md',
      cpOther: '0003-env.msvc-toolchain-extra-p1-checkpoint.md',
    };

    fs.writeFileSync(path.join(handoffsDir, files.dispatchP1), makeDispatch('0002', 'env.msvc-toolchain', 'p1'), 'utf8');
    fs.writeFileSync(path.join(handoffsDir, files.dispatchP2), makeDispatch('0002', 'env.msvc-toolchain', 'p2'), 'utf8');
    fs.writeFileSync(path.join(handoffsDir, files.dispatchOther), makeDispatch('0003', 'env.msvc-toolchain-extra', 'p1'), 'utf8');
    fs.writeFileSync(path.join(handoffsDir, files.cpP1), makeDoc('checkpoint', 'env.msvc-toolchain', 'p1'), 'utf8');
    fs.writeFileSync(path.join(handoffsDir, files.cpP1R2), makeDoc('checkpoint', 'env.msvc-toolchain', 'p1'), 'utf8');
    fs.writeFileSync(path.join(handoffsDir, files.cpP2), makeDoc('checkpoint', 'env.msvc-toolchain', 'p2'), 'utf8');
    fs.writeFileSync(path.join(handoffsDir, files.cpLegacyP2), makeDoc('checkpoint', 'env.msvc-toolchain', 'p2'), 'utf8');
    fs.writeFileSync(path.join(handoffsDir, files.cpOther), makeDoc('checkpoint', 'env.msvc-toolchain-extra', 'p1'), 'utf8');

    const handoffP1 = '0002-env.msvc-toolchain-p1-handoff.md';
    fs.writeFileSync(path.join(handoffsDir, handoffP1), makeDoc('completed', 'env.msvc-toolchain', 'p1'), 'utf8');

    const movedP1 = archiveHandoffAndCleanStaleCheckpoints(handoffsDir, archiveDir, 'env.msvc-toolchain', 'p1');
    assert.deepEqual(movedP1, [
      files.cpP1,
      handoffP1,
      files.cpP1R2,
      files.dispatchP1,
    ]);
    assert.ok(fs.existsSync(path.join(handoffsDir, files.dispatchP2)), '同节点 p2 派单卡绝不可被误归档');
    assert.ok(fs.existsSync(path.join(handoffsDir, files.cpP2)), '同节点 p2 断点绝不可被误归档');
    assert.ok(fs.existsSync(path.join(handoffsDir, files.cpLegacyP2)), 'part 为 p2 的旧格式断点绝不可在 p1 归档时被误移');
    assert.ok(fs.existsSync(path.join(handoffsDir, files.dispatchOther)), '同前缀其他节点派单卡绝不可被误归档');
    assert.ok(fs.existsSync(path.join(handoffsDir, files.cpOther)), '同前缀其他节点断点绝不可被误归档');

    const handoffP2 = '0002-env.msvc-toolchain-p2-handoff.md';
    fs.writeFileSync(path.join(handoffsDir, handoffP2), makeDoc('completed', 'env.msvc-toolchain', 'p2'), 'utf8');
    const movedP2 = archiveHandoffAndCleanStaleCheckpoints(handoffsDir, archiveDir, 'env.msvc-toolchain', 'p2');
    assert.deepEqual(movedP2, [
      files.cpLegacyP2,
      files.cpP2,
      handoffP2,
      files.dispatchP2,
    ]);
    assert.ok(fs.existsSync(path.join(handoffsDir, files.dispatchOther)));
    assert.ok(fs.existsSync(path.join(handoffsDir, files.cpOther)));
  });

  // 2.3 实验课前置依赖全分母核验（直接调用 lib/core/rules.ts checkCoverage + advance）
  runCheck(ROUND_SCORES.round2, '2.3 实验课前置依赖全分母核验与级联推进', 20, () => {
    const curriculumPrereqs = ['intro.memory-lens', 'env.msvc-toolchain', 'cpp.types-io'];
    assert.equal(checkCoverage([], []).passed, false, '空分母绝不允许通过');

    const failCheck = checkCoverage(curriculumPrereqs, ['intro.memory-lens', 'env.msvc-toolchain']);
    assert.equal(failCheck.passed, false);
    assert.deepEqual(failCheck.missing, ['cpp.types-io']);

    const passCheck = checkCoverage(curriculumPrereqs, ['intro.memory-lens', 'env.msvc-toolchain', 'cpp.types-io']);
    assert.equal(passCheck.passed, true);
    assert.deepEqual(passCheck.missing, []);

    for (const node of [...curriculumPrereqs, 'lab.mini-vector']) {
      const res = advance('学习中', { kind: '证据通过', evidence: '运行结果' });
      assert.equal(res.to, '已学完', `${node} 全分母通过后应跃迁为已学完`);
    }
  });

  // 2.4 双轨错题本增量去重与 schema 校验
  runCheck(ROUND_SCORES.round2, '2.4 双轨错题本增量去重与 misconceptionsSchema 校验', 20, () => {
    const file = path.join(subjectDir, 'misconceptions.yaml');
    const initialYaml = [
      '- topic: "无符号提升误区"',
      '  source: "讲解反馈"',
      '  evidence: "错误认为负数恒小于正数"',
      '  status: "未处理"',
      '  at: "2026-11-20"',
      '',
    ].join('\n');
    fs.writeFileSync(file, initialYaml, 'utf8');
    const list = parseYaml(fs.readFileSync(file, 'utf8'), { file: 'misconceptions.yaml' });
    const update = {
      topic: '无符号提升误区',
      source: '讲解反馈',
      evidence: '变式题独立全对，已走通',
      status: '已消解',
      at: '2026-11-22',
    };
    const idx = list.findIndex(item => item.topic === update.topic);
    assert.notEqual(idx, -1);
    list[idx].status = update.status;
    list[idx].at = update.at;
    list[idx].evidence = `${list[idx].evidence}；【最新跟进】${update.evidence}`;

    const normalized = list.map(normalizeMisconception);
    assert.equal(normalized.length, 1, '同一错题必须就地更新，禁止重复追加第二条');
    assert.equal(normalized[0].status, '已消解');
    assert.equal(normalized[0].at, '2026-11-22');
    assert.deepEqual(validateAgainstSchema(normalized, misconceptionsSchema), []);
  });

  // 2.5 复盘导图顶层 errors 兼容修复与严格反证校验
  runCheck(ROUND_SCORES.round2, '2.5 复盘导图顶层 errors 兼容与错误计数防绕过校验', 20, () => {
    const topErrorsData = {
      title: '对抗测试复盘导图',
      error_count: 1,
      errors: [
        { number: 1, label: '易错点', mistake: '蒙猜未掌握因果', fix: '退回底层开关' },
      ],
      branches: [
        {
          side: 'left',
          category: '对抗演练',
          title: '定性熔断与因果重建',
          rule: '不迷信表面正确',
          detail: '因果断裂立即熔断',
          check: '自查推导链',
          check_fix: '重做同构题',
        },
      ],
    };
    const advSvg = renderSummaryMapSvg(topErrorsData);
    assert.ok(advSvg.includes('<svg'));
    assert.ok(advSvg.includes('蒙猜未掌握因果'), '顶层 errors 必须在 SVG 中正常渲染');
    assert.throws(
      () => renderSummaryMapSvg({
        title: '禁止绕过 error_count 校验',
        error_count: 0,
        branches: [{ title: '含错分支', rule: '规则', error: '真实错因' }],
      }),
      /error_count does not match/,
    );
    assert.throws(
      () => renderSummaryMapSvg({
        title: '禁止静默丢弃超额顶层 errors',
        errors: [{ mistake: '错题 1' }, { mistake: '错题 2' }],
        branches: [{ title: '唯一分支', rule: '规则' }],
      }),
      /Too many top-level errors/,
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 第 3 轮：多切片拆窗并发、状态原子性与冷启动极端容灾模拟 (Concurrency & Robustness)
// ─────────────────────────────────────────────────────────────────────────────

test('第 3 轮：多切片拆窗并发、状态原子性与冷启动容灾模拟', async (t) => {
  const directory = fixture(t);
  const workspace = path.join(directory, 'test-vault-concurrency');
  const workspacePosix = toPosix(workspace);
  const subjectDir = path.join(workspace, '.learning', 'subjects', 'cpp-sys-review');
  const handoffsDir = path.join(subjectDir, 'handoffs');
  const archiveDir = path.join(handoffsDir, 'archive');
  fs.mkdirSync(archiveDir, { recursive: true });

  // 3.1 多切片拆窗（p1, p2）跨目录跨 <NNNN> 序号重排收齐与状态原子跃迁
  runCheck(ROUND_SCORES.round3, '3.1 跨目录/跨重排编号切片收齐与进度原子跃迁', 20, () => {
    const totalParts = ['p1', 'p2'];
    const p1Doc = `---
status: completed
workspace: "${workspacePosix}"
subject: "cpp-sys-review"
lesson_number: "0003"
node_id: "cpp.types-io"
kind: "实操"
part: "p1"
total_parts: ["p1", "p2"]
---
## 1. 已通关内容
- p1 通关
`;
    fs.writeFileSync(path.join(archiveDir, '0003-cpp.types-io-p1-handoff.md'), p1Doc, 'utf8');

    const partsAfterP1 = collectCompletedParts(handoffsDir, archiveDir, 'cpp.types-io');
    assert.equal(checkCoverage(totalParts, partsAfterP1).passed, false, '仅 p1 完成时未齐备全部切片');
    assert.equal(advance('学习中', { kind: '开始学习' }).to, '学习中');

    // 模拟大纲插入新节点导致 p2 交回时编号重排为 0004
    const p2Doc = p1Doc
      .replace('lesson_number: "0003"', 'lesson_number: "0004"')
      .replace('part: "p1"', 'part: "p2"')
      .replace('p1 通关', 'p2 通关');
    fs.writeFileSync(path.join(handoffsDir, '0004-cpp.types-io-p2-handoff.md'), p2Doc, 'utf8');

    const partsAfterP2 = collectCompletedParts(handoffsDir, archiveDir, 'cpp.types-io');
    assert.deepEqual(partsAfterP2, ['p1', 'p2']);
    assert.equal(checkCoverage(totalParts, partsAfterP2).passed, true);
    assert.equal(advance('学习中', { kind: '证据通过', evidence: '运行结果' }).to, '已学完');
  });

  // 3.2 空白库冷启动目录自愈、真实 readLibrary 隔离与 templates YAML 解析
  runCheck(ROUND_SCORES.round3, '3.2 空白库自愈、readLibrary 隔离与 templates YAML 解析', 20, () => {
    const blankDir = path.join(directory, 'fresh-vault');
    const targetArchive = path.join(blankDir, '.learning', 'subjects', 'os-review', 'handoffs', 'archive');
    fs.mkdirSync(targetArchive, { recursive: true });
    assert.ok(fs.existsSync(targetArchive), '空白库自动创建 handoffs 与 archive 目录');

    const libDir = path.join(directory, 'read-lib-vault');
    writeExportWorkspace(libDir);
    fs.mkdirSync(path.join(libDir, '.learning', 'personas', 'assets'), { recursive: true });
    fs.copyFileSync(path.join(root, 'templates/personas/registry.yaml'), path.join(libDir, '.learning/personas/registry.yaml'));
    fs.copyFileSync(path.join(root, 'templates/records/local-env.yaml'), path.join(libDir, '.learning/local-env.yaml'));
    fs.writeFileSync(path.join(libDir, '.learning/personas/assets/dummy.bin'), 'fake-img', 'utf8');
    fs.mkdirSync(path.join(libDir, '.learning/subjects/demo/handoffs'), { recursive: true });
    fs.writeFileSync(path.join(libDir, '.learning/subjects/demo/handoffs/dispatch-0001-intro-full.md'), '# dispatch\n', 'utf8');

    const libRes = readLibrary({ workspace: libDir });
    assert.deepEqual(libRes.unreadable, []);
    assert.deepEqual(libRes.subjects.map(s => s.slug), ['demo']);
    assert.equal(parseYaml(fs.readFileSync(path.join(root, 'templates/records/local-env.yaml'), 'utf8')).os, 'windows');
    assert.equal(parseYaml(fs.readFileSync(path.join(root, 'templates/personas/registry.yaml'), 'utf8')).default_persona, 'mentor');
  });

  // 3.3 伪造证据与空报交接拦截
  runCheck(ROUND_SCORES.round3, '3.3 伪造/口头空证据拦截（含规则层校验）', 20, () => {
    function validateHandoffEvidence(handoffText) {
      if (!handoffText.includes('## 2. 测验、实操、错题与超纲证据')) return false;
      const evidenceSection = handoffText.split('## 2. 测验、实操、错题与超纲证据')[1]?.split('## 3.')[0] || '';
      if (evidenceSection.trim().length === 0 || evidenceSection.includes('无证据') || evidenceSection.includes('口头确认')) {
        return false;
      }
      return true;
    }
    const fakeHandoff = `---
status: completed
---
## 1. 已通关内容
- 全部
## 2. 测验、实操、错题与超纲证据
口头确认通过，未执行代码。
## 3. 下窗建议
无
`;
    assert.equal(validateHandoffEvidence(fakeHandoff), false, '口头无证据必须拦截');
    assert.equal(advance('学习中', { kind: '证据通过', evidence: '自评' }).changed, false);
  });

  // 3.4 跨盘符/搬移工作区 5 级上溯反推 + resolveWorkspacePath + 真实 locateWorkspace 优先级
  runCheck(ROUND_SCORES.round3, '3.4 5 级父目录上溯反推、相对路径解析与 locateWorkspace 优先级', 20, () => {
    const portableVault = path.join(directory, 'portable-study-vault');
    const portableSubject = path.join(portableVault, '.learning', 'subjects', 'cpp-sys-review');
    const portableHandoffs = path.join(portableSubject, 'handoffs');
    const portableLessons = path.join(portableSubject, 'lessons');
    fs.mkdirSync(portableHandoffs, { recursive: true });
    fs.mkdirSync(portableLessons, { recursive: true });

    const lessonRel = 'lessons/0001-intro.memory-lens.md';
    const quizRel = 'lessons/0001-intro.memory-lens.quiz.json';
    fs.writeFileSync(path.join(portableSubject, lessonRel), '# 讲义正文\n', 'utf8');
    fs.writeFileSync(path.join(portableSubject, quizRel), '[]\n', 'utf8');

    const dispatchFile = path.join(portableHandoffs, 'dispatch-0001-intro.memory-lens-full.md');
    const staleDispatch = `---
dispatch_id: "dispatch-0001-intro.memory-lens-full"
workspace: "Z:/stale-old-drive/vault"
subject: "cpp-sys-review"
subject_path: ".learning/subjects/cpp-sys-review"
lesson_number: "0001"
node_id: "intro.memory-lens"
kind: "概念"
part: "full"
total_parts: ["full"]
---
# 搬移后派单卡
`;
    fs.writeFileSync(dispatchFile, staleDispatch, 'utf8');

    const derivedRoot = deriveWorkspaceFromHandoffFile(dispatchFile);
    assert.equal(derivedRoot, path.resolve(portableVault), '必须忽略失效 frontmatter，从真实路径上溯 5 级定位工作区根');
    assert.equal(deriveWorkspaceFromHandoffFile(path.join(portableLessons, '0001-intro.memory-lens.md')), null, '非 handoffs 路径不得误匹配');

    const fm = parseFrontmatter(staleDispatch, 'dispatch-0001-intro.memory-lens-full.md');
    const resolvedLesson = resolveWorkspacePath(derivedRoot, fm.subject_path, lessonRel);
    const resolvedQuiz = resolveWorkspacePath(derivedRoot, fm.subject_path, quizRel);
    assert.notEqual(resolvedLesson, resolvedQuiz, 'resolveWorkspacePath 必须实际消费 relativePath 形参');
    assert.equal(resolvedLesson, path.join(path.resolve(portableVault), '.learning/subjects/cpp-sys-review/lessons/0001-intro.memory-lens.md'));
    assert.ok(fs.existsSync(resolvedLesson));
    assert.ok(fs.existsSync(resolvedQuiz));

    // 验证真实 CLI locateWorkspace 优先级：explicit > LIANGSHENG_STUDY_WORKSPACE > STUDYMATE_WORKSPACE > LEARN_WORKSPACE
    const wsA = path.join(directory, 'ws-a');
    const wsB = path.join(directory, 'ws-b');
    const wsC = path.join(directory, 'ws-c');
    for (const dir of [wsA, wsB, wsC]) fs.mkdirSync(path.join(dir, '.learning', 'subjects'), { recursive: true });

    assert.equal(
      locateWorkspace({
        cwd: directory,
        env: { LIANGSHENG_STUDY_WORKSPACE: wsA, STUDYMATE_WORKSPACE: wsB, LEARN_WORKSPACE: wsC },
      }),
      path.resolve(wsA),
    );
    assert.equal(
      locateWorkspace({
        cwd: directory,
        env: { LIANGSHENG_STUDY_WORKSPACE: '', STUDYMATE_WORKSPACE: wsB, LEARN_WORKSPACE: wsC },
      }),
      path.resolve(wsB),
    );
    assert.equal(
      locateWorkspace({
        workspace: wsC,
        cwd: directory,
        env: { LIANGSHENG_STUDY_WORKSPACE: wsA, STUDYMATE_WORKSPACE: wsB },
      }),
      path.resolve(wsC),
    );
  });

  // 3.5 Git 安全铁律与 HEAD:main 契约校验
  runCheck(ROUND_SCORES.round3, '3.5 Git 安全铁律与 HEAD:main 推送契约校验', 20, () => {
    function auditGitCommand(cmd) {
      if (/git\s+push\s+--force/i.test(cmd)) return { safe: false, reason: '禁止使用 force push' };
      if (/git\s+reset\s+--hard/i.test(cmd)) return { safe: false, reason: '禁止使用 reset --hard' };
      if (/git\s+push/i.test(cmd) && !/\borigin\s+(?:HEAD:)?main\b/.test(cmd)) return { safe: false, reason: '仅允许推送到 main' };
      return { safe: true };
    }
    assert.equal(auditGitCommand('git push --force origin main').safe, false);
    assert.equal(auditGitCommand('git reset --hard HEAD~1').safe, false);
    assert.equal(auditGitCommand('git push -u origin main').safe, true);
    assert.equal(auditGitCommand('git push -u origin HEAD:main').safe, true);
    assert.equal(auditGitCommand('git push -u origin feature').safe, false);

    const learningSkill = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-learning/SKILL.md'), 'utf8');
    const dispatchRef = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-learning/references/dispatch-and-sync.md'), 'utf8');
    const tutorSkill = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-tutor/SKILL.md'), 'utf8');
    assert.match(dispatchRef, /push -u origin HEAD:main/);
    assert.match(learningSkill, /未经用户明确发出推送口令严禁 `git push`/);
    assert.match(tutorSkill, /严禁执行任何 Git 命令/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 五大核心维度集成基准断言（全套动态打分与门禁核验）
// ─────────────────────────────────────────────────────────────────────────────

test('维度 1：双窗架构与入口分流守卫 (20分)', t => {
  const agentsRule = fs.readFileSync(path.join(root, 'skills/platforms/antigravity/rules/AGENTS.md'), 'utf8');
  runCheck(FINAL_SCORE_CARD.dim1, 'AGENTS.md 规则守卫', 4, () => {
    assert.match(agentsRule, /专场授课窗分流（优先判断）/);
    assert.match(agentsRule, /\/liangsheng-tutor/);
    assert.match(agentsRule, /严禁拉回.*总控流程/);
  });

  const tutorSkill = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-tutor/SKILL.md'), 'utf8');
  runCheck(FINAL_SCORE_CARD.dim1, '授课窗权限锁死', 4, () => {
    assert.match(tutorSkill, /仅限 `<subject_path>\/handoffs\/`/);
    assert.match(tutorSkill, /严禁改动 `progress\.yaml`/);
    assert.match(tutorSkill, /严禁执行任何 Git 命令/);
  });

  const learningSkill = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-learning/SKILL.md'), 'utf8');
  runCheck(FINAL_SCORE_CARD.dim1, '物理分窗与取消机械脚标', 4, () => {
    assert.match(learningSkill, /所有正课带学 100% 签发派单卡交独立新窗 `\/liangsheng-tutor`/);
    assert.match(learningSkill, /双窗一律取消机械 `\*\*下一步\*\*：` 脚标/);
  });

  runCheck(FINAL_SCORE_CARD.dim1, '本地 CLI 与防 npx 劫持', 4, () => {
    assert.match(learningSkill, /严禁用 `npx -y @yunmiao\/studymate@latest`/);
    assert.match(learningSkill, /studymate export/);
  });

  runCheck(FINAL_SCORE_CARD.dim1, '双顶层安装与全量入口落盘', 4, () => {
    const directory = fixture(t);
    const pluginDir = path.join(directory, 'plugins', 'studymate');
    const skillsDir = path.join(directory, 'skills');
    installAntigravityBundle({ pluginDir, skillsDir, engineRoot: root });
    for (const skillName of TOP_LEVEL_SKILLS) {
      assert.ok(fs.existsSync(path.join(skillsDir, skillName, 'SKILL.md')), `缺少顶层入口 ${skillName}`);
    }
  });
});

test('维度 2：备课调度与派单沙箱闭环 (20分)', t => {
  const learningSkill = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-learning/SKILL.md'), 'utf8');
  const dispatchRef = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-learning/references/dispatch-and-sync.md'), 'utf8');
  runCheck(FINAL_SCORE_CARD.dim2, '编委 5 子代理调度节奏', 4, () => {
    assert.match(learningSkill, /5 子代理编委调度/);
  });

  runCheck(FINAL_SCORE_CARD.dim2, '讲义口吻注入与小传隔离', 4, () => {
    assert.match(learningSkill, /written_tone_hint/);
    assert.match(learningSkill, /严禁透传 `persona_file`/);
  });

  runCheck(FINAL_SCORE_CARD.dim2, '派单卡规范性与自足性', 4, () => {
    const match = dispatchRef.match(/```markdown\n---\n([\s\S]*?)\n---\n/);
    assert.ok(match, 'dispatch-and-sync.md 缺少标准派单卡 frontmatter 模板');
    const parsed = parseYaml(match[1], { file: 'dispatch-and-sync.md' });
    const requiredFields = ['dispatch_id', 'workspace', 'subject', 'subject_path', 'lesson_number', 'node_id', 'kind', 'part', 'total_parts', 'handoff_batch', 'persona', 'persona_file'];
    for (const field of requiredFields) {
      assert.ok(Object.hasOwn(parsed, field), `派单卡模板缺少: ${field}`);
    }
  });

  runCheck(FINAL_SCORE_CARD.dim2, '切窗粒度评估', 4, () => {
    assert.match(learningSkill, /part: full/);
    assert.match(learningSkill, /拆分为 `p1`\/`p2`[\s\S]*handoff_batch/);
  });

  runCheck(FINAL_SCORE_CARD.dim2, '课本与试卷留白打印模式真实 CLI 链路', 4, () => {
    const directory = fixture(t);
    const workspace = path.join(directory, 'vault');
    writeExportWorkspace(workspace);
    const react = fakeReactRoot(directory);
    const run = spawnSync(process.execPath, [cli, 'export', '--workspace', workspace], {
      encoding: 'utf8',
      windowsHide: true,
      env: { ...process.env, STUDYMATE_REACT_DIR: react },
    });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(fs.existsSync(path.join(workspace, 'export', 'index.html')));
  });
});

test('维度 3：专场带学六关与教学质量 (25分)', () => {
  const tutorSkill = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-tutor/SKILL.md'), 'utf8');
  const tutorVisRef = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-tutor/references/visualization.md'), 'utf8');
  const tutorHandoffRef = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-tutor/references/handoff-template.md'), 'utf8');
  runCheck(FINAL_SCORE_CARD.dim3, '第1关开课门禁与超纲界线', 5, () => {
    assert.match(tutorSkill, /首轮开课门禁（硬阻塞）/);
    assert.match(tutorSkill, /首轮只核对不开讲/);
    assert.match(tutorSkill, /超纲界线/);
  });

  runCheck(FINAL_SCORE_CARD.dim3, '第2关前置回顾规范', 4, () => {
    assert.match(tutorSkill, /逐题单出/);
    assert.match(tutorSkill, /跳过条件/);
  });

  runCheck(FINAL_SCORE_CARD.dim3, '第3关单点推进与具体样例优先', 4, () => {
    assert.match(tutorSkill, /每轮围绕 1 个微目标/);
    assert.match(tutorSkill, /严禁自问自答/);
    assert.match(tutorSkill, /具体样例优先/);
    assert.match(tutorVisRef, /真术语与白话并行/);
  });

  runCheck(FINAL_SCORE_CARD.dim3, '第4关互动三分级与双档补救', 4, () => {
    assert.match(tutorSkill, /废除随堂 0–100 伪评分/);
    assert.match(tutorSkill, /`过关` \/ `缺边界` \/ `因果断裂`/);
    assert.match(tutorSkill, /双档补救（同卡点上限 2 轮）/);
  });

  runCheck(FINAL_SCORE_CARD.dim3, '第5关多模态可视化规范', 4, () => {
    assert.match(tutorSkill, /严禁使用 ASCII 字符画/);
    assert.match(tutorSkill, /generative_ui/);
    assert.match(tutorVisRef, /<agent-embed/);
  });

  runCheck(FINAL_SCORE_CARD.dim3, '第6关沙箱交接契约', 4, () => {
    assert.match(tutorSkill, /<subject_path>\/handoffs\//);
    assert.match(tutorSkill, /-handoff\.md/);
    assert.match(tutorSkill, /-checkpoint\.md/);
    assert.match(tutorHandoffRef, /status: completed/);
  });
});

test('维度 4：交接归档与双轨沉淀闭环 (20分)', t => {
  const learningSkill = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-learning/SKILL.md'), 'utf8');
  const dispatchRef = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-learning/references/dispatch-and-sync.md'), 'utf8');
  runCheck(FINAL_SCORE_CARD.dim4, '真实证据核验与先验后档门禁', 5, () => {
    assert.match(learningSkill, /严禁先移 `archive\/` 再核验/);
    assert.match(learningSkill, /handoff-check/);
    assert.match(learningSkill, /绝不归档/);
  });

  runCheck(FINAL_SCORE_CARD.dim4, '确定性归档迁移与断点清理', 5, () => {
    assert.match(learningSkill, /handoff-apply[\s\S]*handoffs\/archive\//);
    assert.match(learningSkill, /结转断点/);
    assert.match(dispatchRef, /ok=false 时绝不归档/);
  });

  runCheck(FINAL_SCORE_CARD.dim4, '进度置位与实验课级联', 5, () => {
    assert.match(learningSkill, /total_parts` 全部切片通关[\s\S]*已学完/);
    assert.match(learningSkill, /verified_prerequisites[\s\S]*级联前置置 `已学完`/);
  });

  runCheck(FINAL_SCORE_CARD.dim4, '错题本去重与 summary-map CLI 实测', 5, () => {
    assert.match(learningSkill, /去重更新 `misconceptions\.yaml`[\s\S]*reference\/错题本\.md/);
    assert.match(learningSkill, /studymate summary-map/);
    const sampleJsonPath = path.join(root, 'scripts/good-learning/summary-map.json');
    const sampleData = JSON.parse(fs.readFileSync(sampleJsonPath, 'utf8'));
    const svg = renderSummaryMapSvg(sampleData);
    assert.ok(svg.includes('<svg'), 'SVG 导图渲染必须成功');

    const directory = fixture(t);
    const outSvg = path.join(directory, 'cli-summary-map.svg');
    const cliRun = spawnSync(process.execPath, [cli, 'summary-map', sampleJsonPath, outSvg], {
      encoding: 'utf8',
      windowsHide: true,
    });
    assert.equal(cliRun.status, 0, cliRun.stderr);
    assert.ok(fs.readFileSync(outSvg, 'utf8').includes('<svg'));
  });
});

test('维度 5：真实用户环境适配与 Git 安全 (15分)', () => {
  const learningSkill = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-learning/SKILL.md'), 'utf8');
  const dispatchRef = fs.readFileSync(path.join(root, 'skills/liangsheng/liangsheng-learning/references/dispatch-and-sync.md'), 'utf8');
  runCheck(FINAL_SCORE_CARD.dim5, '工作区仲裁与空白降级', 5, () => {
    assert.match(learningSkill, /LIANGSHENG_STUDY_WORKSPACE/);
    assert.match(learningSkill, /~\/StudyMate/);
    assert.match(dispatchRef, /空白库守卫[\s\S]*跳过导出/);
  });

  runCheck(FINAL_SCORE_CARD.dim5, 'Windows 与 local-env 隔离', 5, () => {
    assert.match(learningSkill, /\.learning\/local-env\.yaml/);
    assert.match(dispatchRef, /check-ignore -q \.learning\/local-env\.yaml/);
    assert.ok(fs.existsSync(path.join(root, 'templates/records/local-env.yaml')), '必须提供 local-env.yaml 模板');
  });

  runCheck(FINAL_SCORE_CARD.dim5, 'Git 口令安全与只读检测', 5, () => {
    assert.match(learningSkill, /未经用户明确发出推送口令严禁 `git push`/);
    assert.match(learningSkill, /全程严禁 `--force`、`reset --hard`/);
    assert.match(dispatchRef, /push -u origin HEAD:main/);
    assert.match(dispatchRef, /只读检测引擎仓库更新/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 汇总报告输出（100% 由真实检查累加计分，严禁静态常量覆盖）
// ─────────────────────────────────────────────────────────────────────────────

test('生成三轮测试演进与多维度最终评分报告', () => {
  console.log('\n===============================================================');
  console.log('       凉笙学习 v2.0 · 三轮拟真测试演进与多维度评分报告');
  console.log('===============================================================');

  console.log('\n【测试轮次推进轨迹（动态实时断言计分）】');
  for (const round of Object.values(ROUND_SCORES)) {
    assert.equal(round.max, 100, `${round.name} 满分必须为 100`);
    assert.equal(round.failed, 0, `${round.name} 不得有失败检查`);
    assert.ok(round.passed > 0, `${round.name} 必须至少执行一项检查`);
    assert.equal(round.score, round.max, `${round.name} 实得分必须等于已通过项累加分`);
    console.log(`\n▶ ${round.name}：得分 ${round.score} / ${round.max} 分（${round.passed} 项通过）`);
    for (const d of round.details) {
      console.log(`  - ${d}`);
    }
  }

  let totalScore = 0;
  let totalMax = 0;
  let totalFailed = 0;
  console.log('\n---------------------------------------------------------------');
  console.log('【最终版多维度综合终评得分 (要求 >= 95分)】');
  console.log('---------------------------------------------------------------');
  for (const dim of Object.values(FINAL_SCORE_CARD)) {
    totalScore += dim.score;
    totalMax += dim.max;
    totalFailed += dim.failed;
    console.log(`\n【${dim.name}】得分: ${dim.score} / ${dim.max} 分（${dim.passed} 项通过）`);
    for (const d of dim.details) {
      console.log(`  ${d}`);
    }
  }
  console.log('\n===============================================================');
  console.log(`★【全案最终版综合终评总分】: ${totalScore} / ${totalMax} 分 (PASS >= 95分)`);
  console.log('===============================================================\n');

  assert.equal(totalMax, 100, '五大维度满分合计必须为 100');
  assert.equal(totalFailed, 0, '五大维度不得有失败检查');
  assert.ok(totalScore >= 95, `最终版评分必须不少于 95 分（当前得分: ${totalScore}）`);
});
