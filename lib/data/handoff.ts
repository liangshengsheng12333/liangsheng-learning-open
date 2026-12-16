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
  // YAML 子集解析器对同名键保留最后一个值。交接门禁必须在映射折叠之前查重。
  const declarations = new Set<string>();
  const indent = /^([ \t]*)[^ \t#\r\n]/m.exec(match[1])?.[1] ?? '';
  for (const line of match[1].split(/\r?\n/)) {
    const key = /^([ \t]*)["']?(node_id|lesson_id|simulated|is_simulation)["']?[ \t]*:/.exec(line);
    if (!key || key[1] !== indent) continue;
    if (declarations.has(key[2])) throw new Error(name + ' 重复声明 ' + key[2]);
    declarations.add(key[2]);
  }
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

function dates(fields: Fields, keys: string[]): string[] {
  const days: string[] = [];
  for (const key of keys) {
    const value = fields[key];
    if (value === undefined) continue;
    const format = key.endsWith('_at') && typeof value === 'string' && value.length > 10 ? 'date-time' : 'date';
    if (typeof value !== 'string' || validateAgainstSchema(value, { type: 'string', format }).length) {
      throw new Error(key + ' 日期无效，应为 YYYY-MM-DD' + (key.endsWith('_at') ? ' 或 RFC 3339 时间' : ''));
    }
    days.push(value.slice(0, 10));
  }
  return days;
}

function historyDays(fields?: Fields, includeDate = false): string[] {
  if (!fields) return [];
  const keys = includeDate
    ? ['error_date', 'lesson_date', 'completed_date', 'completed_at', 'date']
    : ['error_date', 'lesson_date', 'completed_date', 'completed_at'];
  return dates(fields, keys);
}

function checkFields({ fields, name }: Document) {
  dates(fields, ['session_date', 'date']);
  for (const flag of ['simulated', 'is_simulation']) {
    const value = fields[flag];
    if (value === undefined) continue;
    if (typeof value !== 'boolean') throw new Error(name + ' 的 ' + flag + ' 应为布尔值');
    if (value === true) throw new Error(name + ' 为模拟数据');
  }
  for (const key of ['mistakes', 'evidence', 'errors', 'evidence_summary']) {
    const value = fields[key];
    if (value !== undefined && (!Array.isArray(value) || value.some(item => typeof item !== 'string'))) {
      throw new Error(name + ' 的 ' + key + ' 应为字符串数组');
    }
  }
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

function checkPrerequisites(
  docs: Document[],
  matched: Document[],
  nodes: Fields,
  curriculumNode: Fields | undefined,
  result: Report,
) {
  const required = new Set<string>();
  const verified = new Set<string>();
  const failed = new Map<string, string>();
  const delayed = new Set<string>();
  const all = [...docs, ...matched];
  const experiment = all.some(doc => doc.fields.kind === '实验') || curriculumNode?.kind === '实验';
  const requiredHistory = new Map<string, string[]>();
  const addRequired = (items: Fields[]) => {
    for (const item of items) {
      const key = prerequisiteKey(item);
      required.add(key);
      requiredHistory.set(key, [...(requiredHistory.get(key) ?? []), ...historyDays(item, true)]);
    }
  };
  for (const { fields } of docs) {
    addRequired(entries(fields.required_prerequisites, 'required_prerequisites'));
    if (experiment) addRequired(entries(fields.prerequisites, 'prerequisites'));
  }
  if (experiment) {
    for (const { fields } of matched) {
      addRequired(entries(fields.required_prerequisites, 'required_prerequisites'));
      addRequired(entries(fields.prerequisites, 'prerequisites'));
    }
    if (curriculumNode?.prerequisites !== undefined) {
      addRequired(entries(curriculumNode.prerequisites, 'curriculum.prerequisites'));
    }
    if (required.size === 0) {
      result.errors.push('实验课必须声明并核验至少一项前置依赖，不能以空前置集合直接归档');
    }
  }
  for (const { fields: f, name } of docs) {
    if (f.status === 'needs_delayed_recheck') delayed.add(name);
    else if (f.status !== 'completed') result.errors.push(name + ' 的 status 不是 completed');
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
      const sessionDays = dates(f, ['session_date', 'date']);
      const itemHistory = historyDays(item, true);
      const history = [
        ...itemHistory, ...historyDays(f, false), ...historyDays(nodes[node] as Fields | undefined, true),
        ...(requiredHistory.get(key) ?? []), ...(requiredHistory.get(node) ?? []),
      ];
      const verifiedDays = dates(item, ['verified_at', 'verified_date', 'recheck_date']);
      const docVerifiedDays = dates(f, ['verified_at', 'verified_date', 'recheck_date']);
      if (experiment) {
        if (item.passed !== true || typeof item.evidence !== 'string' || !item.evidence.trim()
          || !history.length || !verifiedDays.length) {
          result.errors.push(key + ' 的实验前置必须提供 passed: true、非空 evidence、有效历史日期和复验日期');
          continue;
        }
      }
      const checks = [...verifiedDays, ...docVerifiedDays];
      const tooEarly = history.length
        ? [...sessionDays, ...checks].some(checked => history.some(original => checked <= original))
        : checks.some(checked => sessionDays.includes(checked));
      if (tooEarly) {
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

type HandoffFileKind = 'dispatch' | 'handoff' | 'checkpoint' | 'malformed_checkpoint' | 'other';
interface ParsedHandoffFile {
  kind: HandoffFileKind;
  number?: string;
  stem?: string;
  nodeId?: string;
  part?: number;
  isFull?: boolean;
  legacySliceOnly?: boolean;
}

function extractStem(raw: string): Omit<ParsedHandoffFile, 'kind'> {
  let rest = raw;
  let number: string | undefined;
  const numMatch = /^(\d+)-(.+)$/.exec(rest);
  if (numMatch) {
    number = numMatch[1];
    rest = numMatch[2];
  }
  const stem = rest;
  let nodeId = rest;
  let part: number | undefined;
  let isFull: boolean | undefined;
  const sliceMatch = /^(.+)-(p(\d+)|full)$/i.exec(rest);
  if (sliceMatch) {
    nodeId = sliceMatch[1];
    if (sliceMatch[3] !== undefined) part = Number(sliceMatch[3]);
    else isFull = true;
  }
  return { number, stem, nodeId, part, isFull };
}

/** 集中按完整结构解析 handoffs/ 文件名，避免用宽泛正则误拦含 checkpoint 的合法节点 ID。 */
function parseHandoffFileName(name: string): ParsedHandoffFile {
  if (!/\.md$/i.test(name)) return { kind: 'other' };

  const dispatchMatch = /^dispatch-(.+)\.md$/i.exec(name);
  if (dispatchMatch) {
    const body = dispatchMatch[1].replace(/(?:-(?:r\d+|\d{8,}))+$/i, '');
    return { kind: 'dispatch', ...extractStem(body) };
  }

  const suffixHandoff = /^(.+?)(?:-(?:r\d+|\d{8,}))*[-.]handoff\.md$/i.exec(name);
  if (suffixHandoff) {
    return { kind: 'handoff', ...extractStem(suffixHandoff[1]) };
  }
  const prefixHandoff = /^handoff-(.+)\.md$/i.exec(name);
  if (prefixHandoff) {
    const body = prefixHandoff[1].replace(/(?:-(?:r\d+|\d{8,}))+$/i, '');
    return { kind: 'handoff', ...extractStem(body) };
  }
  const legacySlice = /^(?:part-?|p)(\d+)\.md$/i.exec(name);
  if (legacySlice) {
    return { kind: 'handoff', part: Number(legacySlice[1]), legacySliceOnly: true };
  }

  const validCheckpoint = /^(.+?)(?:-(?:r\d+|\d{8,}))*-checkpoint\.md$/i.exec(name);
  if (validCheckpoint) {
    return { kind: 'checkpoint', ...extractStem(validCheckpoint[1]) };
  }

  const malformedCheckpoint = /^(.+)(?:-(?:r\d+|\d{8,}))*-checkpoint([-_.].+)\.md$/i.exec(name);
  if (malformedCheckpoint) {
    return { kind: 'malformed_checkpoint', ...extractStem(malformedCheckpoint[1]) };
  }

  return { kind: 'other' };
}

function matchesParsedNode(parsed: ParsedHandoffFile, nodeId: string): boolean {
  if (parsed.kind === 'other' || parsed.legacySliceOnly) return false;
  return parsed.stem === nodeId || parsed.nodeId === nodeId;
}

function fileNameMismatch(
  parsed: ParsedHandoffFile,
  name: string,
  nodeId: string,
  docSlice: { part: number; total: number },
  rawPart?: unknown,
): string | null {
  const declaredFull = String(rawPart ?? '').trim() === 'full';
  if (parsed.legacySliceOnly) {
    if (parsed.part !== undefined && (parsed.part !== docSlice.part || declaredFull)) {
      return `${name} 文件名切片（p${parsed.part}）与 frontmatter part（${String(rawPart ?? docSlice.part)}）不一致`;
    }
    return null;
  }
  if (parsed.stem === nodeId) return null;
  if (parsed.nodeId === nodeId) {
    if (parsed.isFull && (docSlice.total !== 1 || (rawPart !== undefined && !declaredFull))) {
      return `${name} 文件名切片（full）与 frontmatter part/total_parts（${String(rawPart ?? '')}/${docSlice.total}）不一致`;
    }
    if (parsed.part !== undefined && (parsed.part !== docSlice.part || declaredFull)) {
      return `${name} 文件名切片（p${parsed.part}）与 frontmatter part（${String(rawPart ?? docSlice.part)}）不一致`;
    }
    return null;
  }
  return `${name} 文件名节点与 frontmatter node_id（${nodeId}）不一致`;
}

/** 文件名与声明都能证明归属。损坏的 YAML 也只扫描文首分隔符之间的声明。 */
function belongsToCurrentNode(
  fullPath: string,
  name: string,
  parsed: ParsedHandoffFile,
  nodeId: string,
  expectedDispatch?: string,
): boolean {
  if (name === expectedDispatch || matchesParsedNode(parsed, nodeId)) return true;
  if (!fs.lstatSync(fullPath).isFile()) return false;
  const lines = fs.readFileSync(fullPath, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
  if (!/^---[ \t]*$/.test(lines[0])) return false;
  for (const line of lines.slice(1)) {
    if (/^---[ \t]*$/.test(line)) break;
    const declared = /^[ \t]*["']?(?:node_id|lesson_id)["']?[ \t]*:[ \t]*["']?([^"'#]+?)["']?[ \t]*(?:#.*)?$/.exec(line);
    if (declared?.[1].trim() === nodeId) return true;
  }
  return false;
}

/** 整批收集，切片与批次互相校验。只枚举 handoffs 的直接子文件。 */
function collect(dir: string, target: Document, targetParsed: ParsedHandoffFile, result: Report) {
  const f = target.fields;
  const targetSlice = slice(f);
  const { part, total } = targetSlice;
  if (part < total) result.errors.push('尚未到最后一片（part < total_parts）');
  if (f.handoff_batch !== undefined && !Number.isSafeInteger(f.handoff_batch)) id(f.handoff_batch, 'handoff_batch');
  checkFields(target);
  if (f.lesson_id !== undefined && f.lesson_id !== result.node_id) result.errors.push('终稿节点声明冲突');
  if (targetParsed.kind === 'checkpoint' || targetParsed.kind === 'malformed_checkpoint') {
    if (f.status === 'completed') {
      result.errors.push('请提交终稿，不能把断点直接作为 completed 归档');
    } else {
      result.errors.push('--file 必须是交接终稿，不能直接提交断点文件：' + target.name);
    }
  } else if (targetParsed.kind !== 'handoff' || targetParsed.legacySliceOnly) {
    result.errors.push('--file 终稿文件名必须匹配交接终稿格式：' + target.name);
  } else {
    const mismatch = fileNameMismatch(targetParsed, target.name, result.node_id, targetSlice, f.part);
    if (mismatch) result.errors.push(mismatch);
  }
  const parts = new Map<number, Document>([[part, target]]);
  const checkpoints: Document[] = [];
  const dispatches: Document[] = [];
  const targetDispatch = typeof f.dispatch_file === 'string' && f.dispatch_file.trim()
    ? path.posix.basename(f.dispatch_file.trim().replaceAll('\\', '/'))
    : undefined;
  for (const name of fs.readdirSync(dir).sort()) {
    if (name === target.name || !/\.md$/i.test(name)) continue;
    const parsed = parseHandoffFileName(name);
    if (parsed.kind === 'other') continue;
    const fullPath = path.join(dir, name);
    let doc: Document;
    try {
      doc = readDocument(fullPath);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      if (belongsToCurrentNode(fullPath, name, parsed, result.node_id, targetDispatch)) {
        result.errors.push(`当前节点同目录交接/断点文件损坏 ${name}：${reason}`);
      } else {
        result.warnings.push(`已跳过无法解析的同目录草稿 ${name}：${reason}`);
      }
      continue;
    }
    const s = doc.fields;
    const declarations = [s.node_id, s.lesson_id].filter(value => value !== undefined);
    if (!declarations.includes(result.node_id) && !matchesParsedNode(parsed, result.node_id) && name !== targetDispatch) continue;
    if (!declarations.length || declarations.some(value => value !== result.node_id)) {
      result.errors.push(name + ' 的节点声明缺失或冲突');
      continue;
    }
    if (parsed.kind === 'malformed_checkpoint' || (s.status === 'checkpoint' && parsed.kind !== 'checkpoint')) {
      result.errors.push(name + ' 断点命名不规范');
      continue;
    }
    if (parsed.kind === 'checkpoint' && s.status !== 'checkpoint') {
      result.errors.push(name + ' 为断点文件，status 不能声明为 ' + String(s.status ?? '缺失'));
      continue;
    }
    checkFields(doc);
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
    const mismatch = fileNameMismatch(parsed, name, result.node_id, sibling, s.part);
    if (mismatch) {
      result.errors.push(mismatch);
      continue;
    }
    if (parsed.kind === 'dispatch') {
      dispatches.push(doc);
    } else if (parsed.kind === 'checkpoint') {
      checkpoints.push(doc);
      result.checkpoints.push({
        file: name, mistakes: s.mistakes ?? s.errors ?? [], evidence: s.evidence ?? s.evidence_summary ?? [],
        summary: doc.body,
      });
    } else {
      if (parts.has(sibling.part)) result.errors.push('重复切片：' + name);
      else parts.set(sibling.part, doc);
    }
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
  return { finals, matched, files: [...matched, ...checkpoints, ...finals.toReversed()] };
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

/** 优先使用原子 renameSync 移入 archive/（消除 link+unlink 删新版窗口），跨设备时走独占暂存回退。 */
function archive(dir: string, files: Document[], change?: ProgressChange): string[] {
  const folder = path.join(dir, 'archive');
  fs.mkdirSync(folder, { recursive: true });
  if (!fs.lstatSync(folder).isDirectory()) throw new Error('archive 必须是科目内的普通目录');
  function unchanged(file: string, before: fs.BigIntStats): boolean {
    const stat = fs.lstatSync(file, { bigint: true });
    return stat.isFile() && stat.dev === before.dev && stat.ino === before.ino
      && stat.mtimeNs === before.mtimeNs && stat.size === before.size;
  }
  function uniqueArchiveTarget(name: string): string {
    const candidate = path.join(folder, name);
    if (!fs.lstatSync(candidate, { throwIfNoEntry: false })) return candidate;
    return path.join(folder, path.parse(name).name + '-' + Date.now() + '-' + randomUUID().slice(0, 8) + '.md');
  }
  const planned: { from: string; name: string; raw: string; stat: fs.BigIntStats }[] = [];
  for (const doc of files) {
    const from = path.join(dir, doc.name);
    const stat = fs.lstatSync(from, { bigint: true });
    if (!stat.isFile() || fs.readFileSync(from, 'utf8') !== doc.raw) throw new Error(doc.name + ' 已变更');
    planned.push({ from, name: doc.name, raw: doc.raw, stat });
  }
  const moved: { from: string; to: string; raw: string; stat: fs.BigIntStats; copied: boolean }[] = [];
  let updated = false;
  try {
    if (change) {
      replaceProgress(change);
      updated = true;
    }
    for (const item of planned) {
      if (!unchanged(item.from, item.stat)) {
        throw new Error('归档期间文件已被替换：' + item.from);
      }
      const to = uniqueArchiveTarget(item.name);
      try {
        fs.renameSync(item.from, to);
        // 移入后再复核目标身份与内容，消除“检查后、rename 前被并发替换”的窗口。
        if (!unchanged(to, item.stat) || fs.readFileSync(to, 'utf8') !== item.raw) {
          if (!fs.lstatSync(item.from, { throwIfNoEntry: false })) {
            fs.renameSync(to, item.from);
          }
          throw new Error('归档期间文件已被替换：' + item.from);
        }
        moved.push({ from: item.from, to, raw: item.raw, stat: item.stat, copied: false });
      } catch (renameError) {
        if ((renameError as NodeJS.ErrnoException)?.code !== 'EXDEV') throw renameError;
        // 跨设备回退：先在同卷独占改名占有原文件，验证身份后再写入目标并仅删私有暂存，消除 unlink 误删新版窗口。
        const claim = path.join(dir, '.handoff-claim-' + randomUUID().slice(0, 8) + '.tmp');
        let claimed = false;
        try {
          fs.renameSync(item.from, claim);
          claimed = true;
        } catch (claimError) {
          if ((claimError as NodeJS.ErrnoException)?.code !== 'EXDEV') throw claimError;
        }
        if (claimed) {
          try {
            if (!unchanged(claim, item.stat) || fs.readFileSync(claim, 'utf8') !== item.raw) {
              if (!fs.lstatSync(item.from, { throwIfNoEntry: false })) fs.renameSync(claim, item.from);
              throw new Error('归档期间文件已被替换：' + item.from);
            }
            fs.writeFileSync(to, item.raw, { encoding: 'utf8', flag: 'wx' });
            fs.unlinkSync(claim);
          } catch (fallbackError) {
            fs.rmSync(to, { force: true });
            if (fs.lstatSync(claim, { throwIfNoEntry: false }) && !fs.lstatSync(item.from, { throwIfNoEntry: false })) {
              fs.renameSync(claim, item.from);
            }
            throw fallbackError;
          }
        } else {
          fs.writeFileSync(to, item.raw, { encoding: 'utf8', flag: 'wx' });
          try {
            if (!unchanged(item.from, item.stat)) {
              throw new Error('归档期间文件已被替换：' + item.from);
            }
            fs.unlinkSync(item.from);
          } catch (fallbackError) {
            fs.rmSync(to, { force: true });
            throw fallbackError;
          }
        }
        moved.push({ from: item.from, to, raw: item.raw, stat: item.stat, copied: true });
      }
    }
    return moved.map(item => item.to);
  } catch (error) {
    const failures: string[] = [];
    for (const item of moved.reverse()) {
      try {
        if (item.copied) {
          if (fs.readFileSync(item.to, 'utf8') !== item.raw) throw new Error('暂存文件已变更');
        } else if (!unchanged(item.to, item.stat)) {
          throw new Error('暂存文件已变更');
        }
        if (fs.lstatSync(item.from, { throwIfNoEntry: false })) {
          throw new Error('原路径已被新文件占用');
        }
        try {
          fs.renameSync(item.to, item.from);
        } catch (rollbackRenameError) {
          if ((rollbackRenameError as NodeJS.ErrnoException)?.code !== 'EXDEV') throw rollbackRenameError;
          fs.writeFileSync(item.from, item.raw, { encoding: 'utf8', flag: 'wx' });
          fs.unlinkSync(item.to);
        }
      } catch (secondary) {
        failures.push('恢复 ' + item.from + ' 失败，检查残留 ' + item.to + '：' + String(secondary));
      }
    }
    if (change && updated) {
      try {
        replaceProgress(change, true);
      } catch (secondary) {
        failures.push('恢复 ' + change.file + ' 失败，进度可能残留：' + String(secondary));
      }
    }
    if (failures.length) throw new Error(String(error) + '\n回滚异常：' + failures.join('\n'), { cause: error });
    throw error;
  }
}

function readCurriculumNode(subjectDir: string, nodeId: string): Fields | undefined {
  const curriculumFile = path.join(subjectDir, 'curriculum.yaml');
  const stat = fs.lstatSync(curriculumFile, { throwIfNoEntry: false });
  if (!stat) return undefined;
  if (!stat.isFile()) throw new Error('curriculum.yaml 必须是普通文件');
  const curriculum = object(parseYaml(fs.readFileSync(curriculumFile, 'utf8'), { file: curriculumFile }), 'curriculum.yaml');
  if (!Array.isArray(curriculum.nodes)) return undefined;
  return curriculum.nodes.find((item): item is Fields =>
    Boolean(item) && typeof item === 'object' && !Array.isArray(item) && (item as Fields).id === nodeId);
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
    const targetName = path.basename(source);
    const targetParsed = parseHandoffFileName(targetName);
    if (path.relative(expected, dir) || !/\.md$/i.test(source) || targetParsed.kind === 'dispatch') {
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
    const { finals, matched, files } = collect(dir, target, targetParsed, result);
    const progressFile = path.join(subject, 'progress.yaml');
    const stat = fs.lstatSync(progressFile, { throwIfNoEntry: false });
    if (stat && !stat.isFile()) throw new Error('progress.yaml 必须是普通文件');
    const before = stat ? fs.readFileSync(progressFile, 'utf8') : '';
    const progress = stat ? object(parseYaml(before, { file: progressFile }), 'progress.yaml') : {};
    const curriculumNode = readCurriculumNode(subject, result.node_id);
    checkPrerequisites(finals, matched, object(progress.nodes ?? {}, 'progress.nodes'), curriculumNode, result);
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
