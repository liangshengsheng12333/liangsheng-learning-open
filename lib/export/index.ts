/* ─────────────────────────────────────────────────────────────────────────
   StudyMate · 导出域 —— 目录出口

   这个域只做一件事：把学习工作区**渲染成能离线打开的自包含页面**（目标态规格 §8）。
   它**不是**第二个渲染器——搬的是阅读端本体（`lib/client.js` 逐字）加一个最小宿主，
   理由写在 `page.ts` 的文件头。

   谁来调：
     · 本地 Antigravity CLI：`bin/studymate.mjs export` → `exportCommand()`，
       课完默认导一份（没有参数也能跑）。

   落盘口由导出域自己带容器判据（`run.ts` 的 `writeUnder`）。
   ───────────────────────────────────────────────────────────────────────── */

export {
  OUT_DIR_NAME, ENTRY_FILE, DATA_FILE, HOST_FILE, BOOT_FILE, CLIENT_FILE, MANIFEST_FILE,
  ASSETS_DIR, VENDOR_DIR, ASSET_ENDPOINT, LIBRARY_ENDPOINT, REFERENCE_ENDPOINT,
  ATTEMPTS_ENDPOINT,
  assetProductPath, splitVendor, vendorFile,
} from './page.ts';
export type { VendorKey } from './page.ts';

export { planExport, clientSourceFile, MANIFEST_FORMAT, ExportPlanError } from './plan.ts';
export type { ExportManifest, ExportPlan, ExportProduct, ManifestSubject, ProductRole } from './plan.ts';

export { runExport, resolveOutDir, writeUnder, ExportCancelledError } from './run.ts';
export type { ExportOutcome, RunExportOptions } from './run.ts';

export { resolveReact, reactCandidates, ReactMissingError } from './react.ts';
export type { ReactSources } from './react.ts';

export { checkExport, scanLeaks, readExportDir, LEAK_RULES } from './guard.ts';
export type { GuardFile, GuardReport, LeakViolation } from './guard.ts';

export { exportCommand, locateWorkspace, WorkspaceMissingError } from './cli.ts';
export type { ExportCliOptions } from './cli.ts';

export { renderSummaryMapSvg, writeSummaryMapSvg } from './summary-map.ts';
export type { SummaryMapData, SummaryMapBranch, SummaryMapError } from './summary-map.ts';
