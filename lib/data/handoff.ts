/** 凉笙授课窗交接。工作区以命令行为准，整批只读核验完成后才允许归档。 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { advance, isIndependentEvidence, type IndependentEvidence } from '../core/rules.ts';
import { deepEqual, validateAgainstSchema } from '../core/schema.ts';
import { parseYaml } from '../util/yaml.ts';

type Fields = Record<string, unknown>;
interface Document {
  name: string;
  raw: string;
  fields: Fields;
  body: string;
}
interface Report {
  ok: boolean;
  status: 'blocked' | 'needs_delayed_recheck' | 'ready';
  subject: string;
  node_id: string;
  errors: string[];
  warnings: string[];
  checkpoints: { file: string; mistakes: unknown; evidence: unknown; summary: string }[];
  downgrades: { node_id: string; from: '已学完'; to: '学习中' }[];
  archived: string[];
  progressUpdated: boolean;
}

function object(value: unknown, label: string): Fields {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(label + ' 应为映射');
  return value as Fields;
}

function id(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(label + ' 应为非空字符串');
  return value.trim();
}

function readDocument(file: string): Document {
  const name = path.basename(file);
  if (!fs.lstatSync(file).isFile()) throw new Error(name + ' 必须是普通文件');
  const raw = fs.readFileSync(file, 'utf8');
  const match = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(raw);
  if (!match) throw new Error(name + ' 缺少 YAML frontmatter');
  const fields = object(parseYaml(match[1], { file: name }), name);
  return { name, raw, fields, body: raw.slice(match[0].length).trim() };
}

/** 旧派单使用 full / ["full"] 或 p2 / ["p1","p2"]，新派单直接传整数。 */
function slice({ part, total_parts: total }: Fields) {
  if (part === undefined && total === undefined) return { part: 1, total: 1 };
  if (Array.isArray(total)) {
    if (total.length === 1 && total[0] === 'full' && part === 'full') return { part: 1, total: 1 };
    if (total.some((item, i) => item !== 'p' + (i + 1)) || !total.includes(part)) {
      throw new Error('part 与 total_parts 切片列表不匹配');
    }
    part = total.indexOf(part) + 1;
    total = total.length;
  }
  if (typeof part !== 'number' || typeof total !== 'number' || !Number.isSafeInteger(part)
    || !Number.isSafeInteger(total) || part < 1 || part > total) {
    throw new Error('part 和 total_parts 必须是整数且 1 <= part <= total_parts');
  }
  return { part, total };
}

function day(value: unknown): string | undefined {
  if (value === undefined) return;
  const date = id(value, '日期').split(/[T ]/)[0];
  if (validateAgainstSchema(date, { type: 'string', format: 'date' }).length) throw new Error('无效日期 ' + date);
  return date;
}

function entries(value: unknown, label: string): Fields[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(label + ' 应为列表');
  return value.map(item => typeof item === 'string' ? { id: item } : object(item, label));
}

/** 只写 id 或只写 point 都可独立作为键。两者同时存在时，同一前置的不同核心点必须逐一覆盖。 */
function prerequisiteKey(item: Fields) {
  const key = id(item.id ?? item.point, 'prerequisite.id/point');
  return item.id !== undefined && item.point !== undefined ? JSON.stringify([key, id(item.point, 'point')]) : key;
}

function checkPrerequisites(docs: Document[], nodes: Fields, result: Report) {
  const required = new Set<string>();
  const verified = new Set<string>();
  const failed = new Map<string, string>();
  const delayed = new Set<string>();
  for (const { fields: f, name } of docs) {
    if (f.status === 'needs_delayed_recheck') delayed.add(name);
    else if (f.status !== 'completed') result.errors.push(name + ' 的 status 不是 completed');
    if (f.simulated === true || f.is_simulation === true) result.errors.push(name + ' 为模拟数据');
    for (const item of entries(f.required_prerequisites, 'required_prerequisites')) {
      required.add(prerequisiteKey(item));
    }
    for (const item of entries(f.verified_prerequisites, 'verified_prerequisites')) {
      const key = prerequisiteKey(item);
      const node = id(item.id ?? item.point, 'verified_prerequisites.id/point');
      if (item.passed !== undefined && typeof item.passed !== 'boolean') throw new Error(key + ' 的 passed 应为布尔值');
      if (item.passed === false || item.status === 'failed') {
        failed.set(key, node);
        continue;
      }
      if (item.status !== undefined && !['passed', 'verified', 'completed'].includes(String(item.status))) {
        result.errors.push(key + ' 的核验状态未通过');
        continue;
      }
      const history = item.error_date ?? item.lesson_date ?? f.error_date ?? f.lesson_date;
      const original = day(history ?? f.session_date ?? f.date);
      const checked = day(item.verified_at ?? f.verified_at ?? (history !== undefined ? f.session_date : undefined));
      if (checked && original && (checked === original || (history !== undefined && checked < original))) {
        delayed.add(key);
        delayed.add(node);
      } else {
        verified.add(key);
        verified.add(node);
      }
    }
  }
  for (const [key, node] of failed) {
    result.errors.push('前置核验失败：' + key);
    const status = (nodes[node] as Fields | undefined)?.status;
    if (status === '已学完' && !result.downgrades.some(d => d.node_id === node)
      && advance(status, { kind: '要求复习' }).to === '学习中') {
      result.downgrades.push({ node_id: node, from: '已学完', to: '学习中' });
    }
  }
  for (const key of required) {
    if (!verified.has(key) && !failed.has(key) && !delayed.has(key)) result.errors.push('缺少前置核验：' + key);
  }
  if (delayed.size) {
    if (!result.errors.length) result.status = 'needs_delayed_recheck';
    result.errors.push('需要延迟复验：' + [...delayed].join('、'));
  }
}

function parseLessonNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function sameLessonNumber(a: unknown, b: unknown): boolean {
  const numA = parseLessonNumber(a);
  const numB = parseLessonNumber(b);
  if (numA !== undefined && numB !== undefined) return numA === numB;
  return String(a).trim() === String(b).trim();
}

/** 整批收集，切片与批次互相校验。只枚举 handoffs 的直接子文件。 */
function collect(dir: string, target: Document, result: Report) {
  const f = target.fields;
  const { part, total } = slice(f);
  if (part < total) result.errors.push('尚未到最后一片（part < total_parts）');
  if (f.handoff_batch !== undefined && !Number.isSafeInteger(f.handoff_batch)) id(f.handoff_batch, 'handoff_batch');
  if (/-checkpoint\.md$/i.test(target.name) && f.status === 'completed') {
    result.errors.push('请提交终稿，不能把断点直接作为 completed 归档');
  }
  const parts = new Map<number, Document>([[part, target]]);
  const checkpoints: Document[] = [];
  const dispatches: Document[] = [];
  const sameNode = (fields: Fields) => (fields.node_id ?? fields.lesson_id) === result.node_id;
  for (const name of fs.readdirSync(dir).sort()) {
    if (name === target.name || !/\.md$/i.test(name)) continue;
    const dispatch = /^dispatch-/i.test(name);
    const checkpoint = /-checkpoint\.md$/i.test(name);
    if (!dispatch && !checkpoint && !/(?:^handoff-|[-.]handoff\.md$|^(?:part-?|p)\d+\.md$)/i.test(name)) continue;
    const doc = readDocument(path.join(dir, name));
    const s = doc.fields;
    if (!sameNode(s)) continue;
    if ((s.subject !== undefined && s.subject !== result.subject)
      || (s.lesson_number !== undefined && f.lesson_number !== undefined && !sameLessonNumber(s.lesson_number, f.lesson_number))) {
      result.errors.push(name + ' 的 subject / lesson_number 不一致');
      continue;
    }
    if (s.handoff_batch !== f.handoff_batch) {
      result.errors.push(name + ' 的 handoff_batch 不一致');
      continue;
    }
    const sibling = slice(s);
    if (sibling.total !== total) {
      result.errors.push(name + ' 的 total_parts 不一致');
      continue;
    }
    if (dispatch) dispatches.push(doc);
    else if (checkpoint || s.status === 'checkpoint') {
      checkpoints.push(doc);
      result.checkpoints.push({
        file: name, mistakes: s.mistakes ?? s.errors ?? [], evidence: s.evidence ?? s.evidence_summary ?? [],
        summary: doc.body,
      });
    } else if (parts.has(sibling.part)) result.errors.push('重复切片：' + name);
    else parts.set(sibling.part, doc);
  }
  if (parts.size !== total) result.errors.push('缺少未归档交接切片：' + parts.size + '/' + total);
  const matched: Document[] = [];
  for (const [index, doc] of parts) {
    const { dispatch_file: file, dispatch_id: key } = doc.fields;
    const expected = file === undefined ? undefined : path.posix.basename(id(file, 'dispatch_file').replaceAll('\\', '/'));
    const candidates = dispatches.filter(d => slice(d.fields).part === index
      && (!expected || d.name === expected) && (key === undefined || d.fields.dispatch_id === key));
    if (candidates.length > 1 || (!candidates.length && (expected || key !== undefined))) {
      result.errors.push(doc.name + ' 无法唯一匹配派单卡');
    } else if (candidates.length) matched.push(candidates[0]);
  }
  const finals = [...parts.values()];
  return { finals, files: [...matched, ...checkpoints, ...finals.toReversed()] };
}

interface ProgressChange { file: string; before: string; after: string }

/** 只在显式要求更新时修改当前节点。逐项比对解析结果，无法无损定位时停止。 */
function progressChange(file: string, before: string, progress: Fields, node: string, evidence: unknown): ProgressChange | undefined {
  const nodes = object(progress.nodes, 'progress.nodes');
  const current = object(nodes[node], 'progress.nodes.' + node);
  if (current.status === '已学完') return;
  if (!isIndependentEvidence(evidence)) throw new Error('update_progress 需要独立证据 evidence_kind');
  const next = advance(current.status, { kind: '证据通过', evidence: evidence as IndependentEvidence });
  const updated_at = new Date().toISOString();
  const desired = { ...progress, updated_at, nodes: { ...nodes, [node]: { ...current, status: next.to } } };
  const schema = JSON.parse(fs.readFileSync(new URL('../../schemas/progress.schema.json', import.meta.url), 'utf8'));
  if (validateAgainstSchema(desired, schema).length) throw new Error('更新后的 progress.yaml 未通过 schema 校验');
  const stamped = before.replace(/^(\uFEFF?updated_at:[ \t]*)[^#\r\n]*?([ \t]*(?:#.*)?)$/m, '$1"' + updated_at + '"$2');
  for (const match of stamped.matchAll(/^([ \t]+status:[ \t]*)["']?(未开始|学习中)["']?(?=[ \t]*(?:#.*)?$)/gm)) {
    const after = stamped.slice(0, match.index) + match[1] + next.to + stamped.slice(match.index + match[0].length);
    if (deepEqual(parseYaml(after), desired)) return { file, before, after };
  }
  throw new Error('无法无损更新 progress.yaml，已保留原文');
}

function replaceProgress(change: ProgressChange, rollback = false) {
  const { file, before, after } = change;
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temp, rollback ? before : after, { flag: 'wx' });
    if (fs.readFileSync(file, 'utf8') !== (rollback ? after : before)) throw new Error('progress.yaml 已被其他窗口修改');
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

/** 同卷硬链接独占目标名，全部就绪才移除原名。普通 I/O 异常时逆序恢复，终稿最后移走。 */
function archive(dir: string, files: Document[], change?: ProgressChange): string[] {
  const folder = path.join(dir, 'archive');
  fs.mkdirSync(folder, { recursive: true });
  if (!fs.lstatSync(folder).isDirectory()) throw new Error('archive 必须是科目内的普通目录');
  const staged: { from: string; to: string; removed: boolean }[] = [];
  let updated = false;
  try {
    for (const doc of files) {
      const from = path.join(dir, doc.name);
      if (!fs.lstatSync(from).isFile() || fs.readFileSync(from, 'utf8') !== doc.raw) throw new Error(doc.name + ' 已变更');
      let to = path.join(folder, doc.name);
      if (fs.lstatSync(to, { throwIfNoEntry: false })) {
        to = path.join(folder, path.parse(doc.name).name + '-' + Date.now() + '-' + randomUUID().slice(0, 8) + '.md');
      }
      fs.linkSync(from, to);
      staged.push({ from, to, removed: false });
    }
    if (change) {
      replaceProgress(change);
      updated = true;
    }
    for (const item of staged) {
      fs.unlinkSync(item.from);
      item.removed = true;
    }
    return staged.map(item => item.to);
  } catch (error) {
    for (const item of staged.reverse()) {
      if (item.removed) fs.linkSync(item.to, item.from);
      fs.unlinkSync(item.to);
    }
    if (change && updated) replaceProgress(change, true);
    throw error;
  }
}

export function processHandoff(workspace: string, file: string, apply = false): Report {
  const result: Report = {
    ok: false, status: 'blocked', subject: '', node_id: '', errors: [], warnings: [],
    checkpoints: [], downgrades: [], archived: [], progressUpdated: false,
  };
  try {
    const root = path.resolve(workspace);
    const source = /^\.learning[\\/]/.test(file) ? path.resolve(root, file) : path.resolve(file);
    const dir = path.dirname(source);
    const subject = path.dirname(dir);
    const slug = path.basename(subject);
    const expected = path.join(root, '.learning', 'subjects', slug, 'handoffs');
    if (path.relative(expected, dir) || !/\.md$/i.test(source) || /^dispatch-/i.test(path.basename(source))) {
      throw new Error('--file 必须是指定工作区科目 handoffs/ 下的交接 Markdown');
    }
    for (const folder of [dir, subject, path.dirname(subject), path.join(root, '.learning')]) {
      if (!fs.lstatSync(folder).isDirectory()) throw new Error('科目路径不得经过符号链接');
    }
    const target = readDocument(source);
    const f = target.fields;
    result.subject = id(f.subject, 'subject');
    result.node_id = id(f.node_id ?? f.lesson_id, 'node_id');
    if (result.subject !== slug) throw new Error('subject 与实际科目目录不一致');
    if (f.workspace !== undefined && path.relative(root, id(f.workspace, 'workspace'))) {
      result.warnings.push('frontmatter workspace 与本机不同，已使用 --workspace');
    }
    const { finals, files } = collect(dir, target, result);
    const progressFile = path.join(subject, 'progress.yaml');
    const stat = fs.lstatSync(progressFile, { throwIfNoEntry: false });
    if (stat && !stat.isFile()) throw new Error('progress.yaml 必须是普通文件');
    const before = stat ? fs.readFileSync(progressFile, 'utf8') : '';
    const progress = stat ? object(parseYaml(before, { file: progressFile }), 'progress.yaml') : {};
    checkPrerequisites(finals, object(progress.nodes ?? {}, 'progress.nodes'), result);
    if (result.errors.length) return result;
    if (f.update_progress !== undefined && typeof f.update_progress !== 'boolean') throw new Error('update_progress 应为布尔值');
    const change = f.update_progress === true
      ? progressChange(progressFile, before, progress, result.node_id, f.evidence_kind)
      : undefined;
    if (apply) {
      result.archived = archive(dir, files, change);
      result.progressUpdated = Boolean(change);
    }
    result.ok = true;
    result.status = 'ready';
  } catch (error) {
    result.errors.push(error instanceof Error ? error.message : String(error));
  }
  return result;
}
