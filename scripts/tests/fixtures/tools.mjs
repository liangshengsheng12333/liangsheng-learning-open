/* StudyMate 工作区与科目夹具。
   ────────────────────────────────────────────────────────────────────────
   为什么放 `fixtures/` 而不是 `scripts/tests/` 根下：`scripts/release/checks.mjs` 的套件覆盖
   断言会遍历 `scripts/tests/**`，而 `fixtures/` 目录被显式跳过（它是夹具，不是套件）——
   放别处会被当成「没登记的套件」把门禁红掉。

   数据**全部现造**在临时目录里、跑完即弃（ADR-0009：仓库里不存样例数据）。
   夹具按**现行** `schemas/*.json` 写：三档词表（未开始 / 学习中 / 已学完）。 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

export async function loadCore(relative) {
  return import(pathToFileURL(path.join(ROOT, relative)).href);
}

export function tempDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/**
 * 造一个隔离的临时 HOME + 配置 + 工作区目录，并把 `DSH_HOME` 指过去。
 * 返回的对象里 `workspace` 是工作区根（`.learning/` 在它下面）。
 */
export function useHome(t, { withWorkspace = true } = {}) {
  const home = tempDir(t, 'studymate-home-');
  const dshHome = path.join(home, '.dsh');
  const workspace = path.join(home, '学习资料');
  fs.mkdirSync(dshHome, { recursive: true });
  fs.mkdirSync(workspace, { recursive: true });
  const previous = process.env.DSH_HOME;
  process.env.DSH_HOME = dshHome;
  t.after(() => {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
  });
  const config = path.join(dshHome, 'studymate-config.yaml');
  if (withWorkspace) {
    fs.writeFileSync(config, `# 注释 + 块映射两种形态都认，这里写块映射\nworkspace: ${JSON.stringify(workspace)}\n`);
  } else {
    fs.writeFileSync(config, '# 没有 workspace 的配置\n');
  }
  return { home, dshHome, workspace, config };
}

/* ── 最小科目：三份数据文件 + 一课 + 题库 ──────────────────────────────── */

/** 大纲节点：`id` 要过 `^[a-z0-9]+([.-][a-z0-9]+)*$`（现行 schema）。 */
export function curriculumYaml(nodes) {
  const lines = ['nodes:'];
  for (const node of nodes) {
    lines.push(`  - id: ${node.id}`);
    lines.push(`    title: ${node.title}`);
    lines.push(`    kind: ${node.kind ?? '概念'}`);
    lines.push(`    status: ${node.status ?? '未开始'}`);
    lines.push(`    objective: ${node.objective ?? `${node.title}的目标`}`);
    lines.push(`    prerequisites: [${(node.prerequisites ?? []).join(', ')}]`);
  }
  lines.push('edges: []', '');
  return lines.join('\n');
}

export function progressYaml(nodes, { current = nodes[0].id, updatedAt = '2026-05-06T10:00:00+08:00' } = {}) {
  const lines = [`updated_at: ${updatedAt}`, 'nodes:'];
  for (const node of nodes) {
    lines.push(`  ${node.id}:`);
    lines.push(`    status: ${node.progress ?? '未开始'}`);
  }
  lines.push('project:', `  current: ${current}`, '');
  return lines.join('\n');
}

export function subjectYaml(slug, { name = '演示科目', status = '进行中' } = {}) {
  return [
    `name: ${name}`,
    `slug: ${slug}`,
    'goal: 演示用',
    'created_at: 2026-05-01',
    `status: ${status}`,
    '',
  ].join('\n');
}

/**
 * 造一个科目目录。默认两个概念节点、第一课带题库、第二课只有内容文件。
 * @returns {{dir: string, lessonsDir: string}}
 */
export function writeSubject(workspace, slug, options = {}) {
  const dir = path.join(workspace, '.learning', 'subjects', slug);
  const lessonsDir = path.join(dir, 'lessons');
  fs.mkdirSync(lessonsDir, { recursive: true });
  fs.mkdirSync(path.join(dir, 'learning-records'), { recursive: true });
  if (options.subjectMemory !== undefined && options.subjectMemory !== null) {
    fs.writeFileSync(path.join(dir, 'MEMORY.yaml'), options.subjectMemory);
  }
  const nodes = options.nodes ?? [
    { id: 'var', title: '变量' },
    { id: 'fn', title: '函数', prerequisites: ['var'] },
  ];
  fs.writeFileSync(path.join(dir, 'curriculum.yaml'), options.curriculum ?? curriculumYaml(nodes));
  fs.writeFileSync(path.join(dir, 'progress.yaml'),
    options.progress ?? progressYaml(nodes, { current: options.current ?? nodes[nodes.length - 1].id }));
  fs.writeFileSync(path.join(dir, 'subject.yaml'), options.subject ?? subjectYaml(slug));
  const lesson = options.lesson ?? [
    '---',
    `title: ${nodes[0].title}`,
    'goal: 一句话。',
    '---',
    '',
    '## 一节',
    '',
    '正文一段。',
    '',
    `::: quiz 理解 锚点：什么是${nodes[0].title}`,
    ':::',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(lessonsDir, `0001-${nodes[0].id}.md`), lesson);
  if (options.pool !== null) {
    fs.writeFileSync(path.join(lessonsDir, `0001-${nodes[0].id}.quiz.json`),
      options.pool ?? JSON.stringify({ [`什么是${nodes[0].title}`]: [{ q: '题面' }] }, null, 2));
  }
  if (options.secondLesson !== false) {
    fs.writeFileSync(path.join(lessonsDir, `0002-${nodes[1].id}.md`), [
      '---',
      `title: ${nodes[1].title}`,
      'goal: 一句话。',
      '---',
      '',
      '## 一节',
      '',
      '正文一段。',
      '',
      `::: quiz 理解 锚点：什么是${nodes[1].title}`,
      ':::',
      '',
    ].join('\n'));
  }
  return { dir, lessonsDir };
}
