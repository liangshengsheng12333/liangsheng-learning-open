/* ─────────────────────────────────────────────────────────────────────────
   StudyMate · 导出域 —— 落盘（计划 → 文件），带进度、取消与产物登记

   CLI 直接调用，进度输出到 stderr，Ctrl-C 触发取消信号。

   **取消说清保留了什么**（目标态规格 §3.2）：每个产物落盘之前先登记成「进行中」、落成之后
   立刻改成「已完成」。取消时抛 `ExportCancelledError`，消息里报「已完成 N 个、保留在 <out>」，
   调用方可据此找到已完成的产物。半成品不删。
   单科导出在写入清单前清理旧清单中不再使用、未经改动的科目素材。入口 `index.html` 排在最后写，
   所以半成品目录一眼就能认出来（没有入口）。

   `out` 的判据：不许落在 `.learning/` 里（那是学习数据），也不许就是工作区根
   （规格 §5.1 已经退役「工作区根 index.html」那种摆法：产物与学习数据搅在一起）。
   ───────────────────────────────────────────────────────────────────────── */

import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

import { hasValidPathParts, isWithin, isDirectPath, isWithinReal, realPathOf } from '../util/paths.ts';
import { MANIFEST_FILE, OUT_DIR_NAME } from './page.ts';
import { MANIFEST_FORMAT, planExport } from './plan.ts';
import type { ExportManifest, ExportPlan, ManifestSubject } from './plan.ts';
import { resolveReact } from './react.ts';
import type { ReactSources } from './react.ts';

export interface ProgressSteps {
  done?: number;
  total?: number;
}

export interface RunExportOptions {
  workspace: string;
  /** 落点；默认 `<工作区>/export/`。 */
  out?: string;
  /** 只要这几门科目（slug）；省略 = 全部。 */
  subjects?: readonly string[];
  clientFile?: string;
  /** 第三方 React 的来源；省略就现解析（见 react.ts 的候选顺序）。 */
  react?: ReactSources;
  signal?: AbortSignal;
  progress?: (line: string, steps?: ProgressSteps) => void;
  /** 每个产物两次：先「进行中」，落成后「已完成」。任务域的句柄据此算「保留了什么」。 */
  onArtifact?: (path: string, state: '进行中' | '已完成') => void;
  /** 覆盖落盘（测试与特殊宿主用）；默认写到 `out` 之下（带容器判据）。 */
  writeFile?: (relPath: string, data: string | Buffer) => void;
  now?: () => Date;
}

export interface ExportOutcome {
  /** 导出目录的绝对路径。 */
  out: string;
  /** 产物相对路径（按落盘顺序；入口 index.html 与清单不在最前）。 */
  files: string[];
  subjects: ManifestSubject[];
  summary: string;
  bytes: number;
  react: { version: string; source: string };
  manifest: ExportManifest;
}

/** 取消：产出方按信号收尾时抛它。任务服务把这次落成「已取消」并原样带上这句话。 */
export class ExportCancelledError extends Error {
  readonly code = 'EXPORT_CANCELLED';
  readonly kept: readonly string[];
  constructor(kept: readonly string[], out: string, reason: unknown) {
    super(`[EXPORT_CANCELLED] 导出被取消（${String(reason || '调用方要求取消')}）：`
      + `已落成的 ${kept.length} 个产物保留在 ${out}（取消中的导出从不回滚也不删文件）；`
      + '入口 index.html 排在最后写，所以这个目录现在多半还没有入口——看到没有 index.html 就是半成品。'
      + '重跑一次会覆盖同名文件，得到一份完整导出。');
    this.name = 'ExportCancelledError';
    this.kept = kept;
  }
}

/** `out` 的判据（见文件头）。先解输出目录最近已存在祖先再与真实工作区/`.learning/` 比对，兼容系统软链祖先（如 macOS `/var -> /private/var`）。 */
export function resolveOutDir(workspace: string, out?: string): string {
  const resolvedWorkspace = path.resolve(workspace);
  const resolved = path.resolve(out ?? path.join(resolvedWorkspace, OUT_DIR_NAME));
  const learning = path.join(resolvedWorkspace, '.learning');
  if (!hasValidPathParts(resolved)) {
    throw new Error('[EXPORT_OUT] 导出落点含非法路径字符：' + resolved);
  }
  const outStat = fs.lstatSync(resolved, { throwIfNoEntry: false });
  if (outStat?.isSymbolicLink()) {
    throw new Error('[EXPORT_OUT] 导出落点含链接或无法确认真实路径：' + resolved);
  }
  const realOut = realPathOf(resolved);
  const realLearning = realPathOf(learning);
  const realWorkspace = realPathOf(resolvedWorkspace);
  if (!realOut || !realWorkspace || !realLearning) {
    throw new Error('[EXPORT_OUT] 导出落点含链接或无法确认真实路径：' + resolved);
  }
  if (isWithin(resolvedWorkspace, resolved)) {
    const rel = path.relative(resolvedWorkspace, resolved);
    const anchored = rel === '' ? realWorkspace : path.join(realWorkspace, rel);
    if (!isDirectPath(realWorkspace, anchored)) {
      throw new Error('[EXPORT_OUT] 导出落点含链接或无法确认真实路径：' + resolved);
    }
  }
  const realLearningNominal = path.join(realWorkspace, '.learning');
  if (isWithin(learning, resolved) || isWithin(realLearning, realOut) || isWithin(realLearningNominal, realOut)) {
    throw new Error(`[EXPORT_OUT] 导出落点不能放进 .learning/ 里（那是学习数据）：${resolved}。`
      + `默认落点是 ${path.join(resolvedWorkspace, OUT_DIR_NAME)}，要换地方用 --out 指到工作区之外或工作区根之下。`);
  }
  if (path.relative(realWorkspace, realOut) === '') {
    throw new Error('[EXPORT_OUT] 导出落点不能就是工作区根：产物与学习数据会搅在一起'
      + `（规格 §5.1 已经退役「工作区根 index.html」那种摆法）。默认落点是 ${path.join(resolvedWorkspace, OUT_DIR_NAME)}。`);
  }
  return realOut;
}

/** 默认落盘口：只许写在 `out` 之下。路径判据是**这里**做的——它比工具的域声明更靠得住。 */
export function writeUnder(out: string, relPath: string, data: string | Buffer): string {
  const full = path.resolve(out, relPath);
  if (!isWithin(out, full) || path.relative(out, full) === '') {
    throw new Error(`[EXPORT_ESCAPE] 产物路径跑到导出目录外面了：${relPath}（导出目录 ${out}）`);
  }
  const check = () => {
    if (!isDirectPath(full) || !isWithinReal(realPathOf(out), full)) {
      throw new Error('[EXPORT_ESCAPE] 导出路径含链接或越界：' + full);
    }
  };
  check();
  const dir = path.dirname(full);
  fs.mkdirSync(dir, { recursive: true });
  check();
  const temp = path.join(dir, '.export-' + randomUUID() + '.tmp');
  const fd = fs.openSync(temp, 'wx');
  try {
    try {
      fs.writeFileSync(fd, data);
    } finally {
      fs.closeSync(fd);
    }
    check();
    fs.renameSync(temp, full);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
  return full;
}

/** 旧清单是外部输入。只处理直接落在产物树里的普通文件，不跟随链接或清空目录。 */
function pruneStaleAssets(out: string, workspace: string, plan: ExportPlan): void {
  const manifest = path.join(out, MANIFEST_FILE);
  if (!fs.lstatSync(manifest, { throwIfNoEntry: false })?.isFile()) return;
  let previous: ExportManifest;
  try {
    previous = JSON.parse(fs.readFileSync(manifest, 'utf8')) as ExportManifest;
  } catch {
    return;
  }
  if (previous?.format !== MANIFEST_FORMAT || !Array.isArray(previous.files) || !Array.isArray(previous.subjects)) return;
  const keep = new Set(plan.products.map(product => product.path.toLowerCase()));
  const slugs = new Set(previous.subjects.map(subject => subject?.slug));
  const realOut = fs.realpathSync(out);
  for (const entry of previous.files) {
    if (entry?.role !== 'asset' || typeof entry.path !== 'string' || keep.has(entry.path.toLowerCase())) continue;
    const parts = entry.path.split('/');
    const [base, slug, assets, ...relative] = parts;
    if (base !== 'assets' || !slugs.has(slug) || assets !== 'assets' || !relative.length
      || parts.some(part => !part || part.startsWith('.') || /[\\:]|[. ]$/.test(part))) continue;
    const file = path.join(realOut, ...parts);
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.size !== entry.bytes || fs.realpathSync(file) !== file) continue;
    const bytes = fs.readFileSync(file);
    if (entry.sha256 !== undefined) {
      if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256) continue;
    } else {
      // 老版本没有哈希，只有原素材仍在且逐字节相同时才认领。
      const source = path.join(workspace, '.learning', 'subjects', slug, assets, ...relative);
      if (!fs.lstatSync(source, { throwIfNoEntry: false })?.isFile() || !fs.readFileSync(source).equals(bytes)) continue;
    }
    fs.unlinkSync(file);
  }
}

function progressLine(product: { path: string; role: string }, index: number, total: number): string {
  if (product.role === 'asset') return `拷贝配图 ${index + 1}/${total}`;
  if (product.role === 'vendor') return `搬第三方构建 ${product.path}`;
  if (product.path === 'index.html') return '写入口 index.html';
  if (product.role === 'manifest') return '写产物清单 export.json';
  return `写 ${product.path}`;
}

/**
 * 跑一次导出。**同步读盘 + 逐文件落盘**（工作区是纯文本、体量小，目标态规格 §12
 * 「按需扫描足够」），所以这里没有并发写，取消的粒度就是「一个文件」。
 */
export async function runExport(options: RunExportOptions): Promise<ExportOutcome> {
  const now = options.now ?? ((): Date => new Date());
  const workspace = path.resolve(options.workspace);
  const realWorkspace = realPathOf(workspace) ?? workspace;
  const out = resolveOutDir(workspace, options.out);
  const write = options.writeFile ?? ((relPath: string, data: string | Buffer): void => {
    writeUnder(out, relPath, data);
  });

  options.progress?.('读工作区与阅读端本体');
  const react = options.react ?? resolveReact();
  const plan: ExportPlan = planExport({
    workspace,
    ...options.subjects === undefined ? {} : { subjects: options.subjects },
    ...options.clientFile === undefined ? {} : { clientFile: options.clientFile },
    react,
    now,
  });

  // 落点清单先全登记成「进行中」：取消回执于是能分清「已完成的」与「还没轮到 / 半成品」。
  const absolute = (relPath: string): string => path.join(out, relPath);
  for (const product of plan.products) options.onArtifact?.(absolute(product.path), '进行中');

  const files: string[] = [];
  const total = plan.products.length;
  for (const [index, product] of plan.products.entries()) {
    if (options.signal?.aborted) {
      throw new ExportCancelledError(files, out, options.signal.reason);
    }
    options.progress?.(progressLine(product, index, total), { done: index, total });
    // 计划和真正读盘之间会调用进度回调，素材目录可能已被换成联接。
    if (product.from && product.sourceRoot
      && (!isWithinReal(product.sourceRoot, product.from) || !isDirectPath(realWorkspace, product.from))) {
      throw new Error('[EXPORT_ESCAPE] assets 素材路径在导出期间越界：' + product.from);
    }
    const data = product.text === undefined
      ? fs.readFileSync(product.from as string)
      : product.text;
    if (product.role === 'manifest' && options.subjects?.length && !options.writeFile) {
      resolveOutDir(workspace, out);
      pruneStaleAssets(out, workspace, plan);
    }
    write(product.path, data);
    files.push(product.path);
    options.onArtifact?.(absolute(product.path), '已完成');
  }

  const bytes = plan.products.reduce((sum, product) => sum + product.bytes, 0);
  return {
    out,
    files,
    subjects: plan.manifest.subjects,
    summary: plan.summary,
    bytes,
    react: { version: react.version, source: react.source },
    manifest: plan.manifest,
  };
}
