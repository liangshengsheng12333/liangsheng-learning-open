/* ─────────────────────────────────────────────────────────────────────────
   StudyMate · 导出域 —— 无头宿主的命令行入口（`studymate export`）

   工作区按命令行、环境变量、当前目录、默认学习库的顺序定位，默认输出到工作区下的 export/。

   取消：Ctrl-C 打进一个 abort 信号，导出按「一个文件」的粒度停下并**如实报出保留了哪些**；
   半成品目录没有入口 `index.html`，一眼能认出（见 run.ts）。
   ───────────────────────────────────────────────────────────────────────── */

import path from 'node:path';
import { locateWorkspace } from '../data/workspace.ts';
import { OUT_DIR_NAME } from './page.ts';
import { runExport, ExportCancelledError } from './run.ts';
import type { ExportOutcome } from './run.ts';

export interface ExportCliIo {
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
}

export interface ExportCliOptions {
  workspace?: string;
  out?: string;
  subjects?: string[];
  /** 只吐一行机器可读的 JSON（技能与自动化用）。 */
  json?: boolean;
  /** 不打印逐文件进度（技能日志里只要结论时用）。 */
  quiet?: boolean;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  /** 外部取消信号（bin 里由 SIGINT 触发）；给了就不自己装 SIGINT。 */
  signal?: AbortSignal;
}

function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

/**
 * 跑一次导出并打印结果。返回进程退出码（0 成功 / 1 失败 / 130 被取消），
 * 由 `bin/studymate.mjs` 直接交给 `process.exitCode`。
 */
export async function exportCommand(options: ExportCliOptions = {}, io: ExportCliIo = {}): Promise<number> {
  const write = io.stdout ?? ((line: string): void => { console.log(line); });
  const warn = io.stderr ?? ((line: string): void => { console.error(line); });
  const json = options.json === true;
  const quiet = options.quiet === true || json;

  let workspace: string;
  try {
    workspace = locateWorkspace(options);
  } catch (error) {
    warn(`StudyMate：${(error as Error).message}`);
    return 1;
  }
  const out = options.out ? path.resolve(options.out) : path.join(workspace, OUT_DIR_NAME);

  // 进度节流：配图可能上百张，逐张打会把技能日志刷爆；阶段行照打，配图每 10 张报一次。
  let assetsSeen = 0;
  const progress = (line: string): void => {
    if (quiet) return;
    if (line.startsWith('拷贝配图')) {
      assetsSeen += 1;
      const match = /\/(\d+)$/.exec(line);
      const total = match ? Number(match[1]) : 0;
      if (assetsSeen % 10 !== 0 && assetsSeen !== total) return;
    }
    warn(`  ${line}`);
  };

  const controller = new AbortController();
  const signal = options.signal ?? controller.signal;
  const onInterrupt = (): void => {
    warn('StudyMate：收到中断，正在停（已完成的文件会保留，报出来的清单就是留下的东西）…');
    controller.abort('命令行收到中断（Ctrl-C）');
  };
  if (!options.signal) process.on('SIGINT', onInterrupt);

  try {
    const outcome: ExportOutcome = await runExport({
      workspace,
      out,
      ...options.subjects === undefined || options.subjects.length === 0 ? {} : { subjects: options.subjects },
      signal,
      progress,
    });
    if (json) {
      write(JSON.stringify({
        ok: true,
        out: outcome.out,
        entry: path.join(outcome.out, 'index.html'),
        files: outcome.files,
        count: outcome.files.length,
        bytes: outcome.bytes,
        subjects: outcome.subjects,
        react: outcome.react,
        summary: outcome.summary,
      }));
    } else {
      write(`StudyMate 导出完成：${outcome.out}`);
      write(`  ${outcome.summary}`);
      write(`  合计 ${fmtBytes(outcome.bytes)}`);
      write(`  入口：${path.join(outcome.out, 'index.html')}（双击打开，或者在浏览器里用 file:// 打开）`);
    }
    return 0;
  } catch (error) {
    if (error instanceof ExportCancelledError) {
      warn(`StudyMate：${error.message}`);
      return 130;
    }
    if (error instanceof Error && (error as { code?: string }).code === 'EXPORT_REACT_MISSING') {
      warn(`StudyMate：${error.message}`);
      return 1;
    }
    warn(`StudyMate：导出失败：${error instanceof Error ? error.message : String(error)}`);
    return 1;
  } finally {
    if (!options.signal) process.off('SIGINT', onInterrupt);
  }
}

export { locateWorkspace, WorkspaceMissingError } from '../data/workspace.ts';
export { fmtBytes };
