/* ─────────────────────────────────────────────────────────────────────────
   StudyMate · Host 数据层 —— **路径包含判据**（全仓唯一一份）

   判「这个路径在不在那个目录里」的地方原来各写一份、写法不一：

     · `lib/data/reference.ts` 与 `lib/data/assets.ts`（逐字节相同的两份）——前后补分隔符再比；
     · `lib/export/run.ts` —— `path.relative` 之后看是不是 `..` 开头。

   几种写法在正常输入上同解，但在边上不同解：`root` 自己带尾分隔符时「补分隔符」那份
   会把 `root` 本身判在外面，`path.relative` 那份不会。安全边界**最不该**有的就是「换一处
   调用就换一个答案」——所以收成一份，判据只此一条。

   为什么放在 `lib/util/` 而不是 `lib/core/`：
     · `lib/core/**` 是纯函数域，一个 `node:*` 都不许 import，而这里要 `node:path` / `node:fs`；
     · `data` 与 `export` 两个域都允许 import `util`，不新增反向边也不成环。
   ───────────────────────────────────────────────────────────────────────── */

import fs from 'node:fs';
import path from 'node:path';

/**
 * 路径包含：`target` 在 `root` 之内（含相等）。
 *
 * **两侧都必须是绝对路径**（`path.resolve` / `path.join` 出来的那种）；本函数内部会先
 * 规范化，所以带尾分隔符、带 `.`/`..` 段也判得对——这正是选 `path.relative` 而不是
 * 「字符串前后补分隔符再 startsWith」的原因：后者在 `root` 带尾分隔符时会把 `root`
 * 自己判成越界，也会把 Windows 上大小写不同的同一条路径判成越界（那是**误拒**，不是更严）。
 *
 * 边界之外一律 false，包括不同盘符/根（`path.relative` 那时给回一个绝对路径）。
 */
export function isWithin(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

/**
 * 目标（或其最近存在的祖先）解掉符号链接之后的真实路径；解不出来返回 null。
 *
 * 断链与不存在的目标都走这条路——调用方按「读不到」处理，不让 realpath 的异常冒成 500。
 * 逐级往上找祖先而不是直接 `realpathSync`：要判越界的往往正是**还不存在**的路径
 * （新建一份资料、写一个还没建的文件），那时只有祖先解得开。
 */
export function realPathOf(target: string): string | null {
  let current = path.resolve(target);
  const tail: string[] = [];
  for (;;) {
    try {
      const real = fs.realpathSync(current);
      return tail.length === 0 ? real : path.join(real, ...tail);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return null;
      const parent = path.dirname(current);
      if (parent === current) return null; // 走到根都不存在
      tail.unshift(path.basename(current));
      current = parent;
    }
  }
}

/**
 * 真实路径判据：`target` 解掉符号链接之后必须还在 `realRoot`（**已经解过链接**的边界）里。
 *
 * 文本判据挡不住符号链接：`<科目>/assets/` 里放一个指向 `~/.ssh` 的软链，`path.resolve`
 * 之后仍然「在科目目录里」。所以还要解一次真身再判。边界算不出来（`realRoot` 为空或
 * `null`）时一律判越界——宁可拒绝，也不要漏。
 */
export function isWithinReal(realRoot: string | null, target: string): boolean {
  if (typeof realRoot !== 'string' || realRoot === '') return false;
  const realTarget = realPathOf(target);
  return realTarget !== null && isWithin(realRoot, realTarget);
}

/** 检查路径在根目录之后的全部段名是否不含 Windows 非法字符（ADS 冒号、尾点、尾空格）。 */
export function hasValidPathParts(target: string): boolean {
  if (process.platform !== 'win32') return true;
  const absolute = path.resolve(target);
  const root = path.parse(absolute).root;
  const rest = absolute.slice(root.length);
  if (!rest) return true;
  for (const part of rest.split(path.sep)) {
    if (part && /:|[. ]$/.test(part)) return false;
  }
  return true;
}

/**
 * 逐级检查路径不经过符号链接/联接，且全部分量不含 Windows 非法字符。
 * 传入 `(base, target)` 时仅检查 `base` 之下的相对分量（避免误拒 macOS `/var -> /private/var` 等系统祖先软链）；
 * 仅传 `(target)` 时从文件系统根逐级检查并确认 `realPathOf(target)` 与指定路径一致。
 */
export function isDirectPath(target: string): boolean;
export function isDirectPath(base: string, target: string): boolean;
export function isDirectPath(baseOrTarget: string, maybeTarget?: string): boolean {
  if (maybeTarget !== undefined) {
    const absBase = path.resolve(baseOrTarget);
    const absTarget = path.resolve(maybeTarget);
    if (!isWithin(absBase, absTarget)) return false;
    if (!hasValidPathParts(absTarget)) return false;
    const rel = path.relative(absBase, absTarget);
    const parts = rel === '' ? [] : rel.split(path.sep).filter(Boolean);
    let current = absBase;
    for (const part of parts) {
      current = path.join(current, part);
      const stat = fs.lstatSync(current, { throwIfNoEntry: false });
      if (!stat) break;
      if (stat.isSymbolicLink()) return false;
    }
    const realBase = realPathOf(absBase);
    const realTarget = realPathOf(absTarget);
    if (realBase === null || realTarget === null) return false;
    const expected = rel === '' ? realBase : path.join(realBase, rel);
    return path.relative(expected, realTarget) === '';
  }
  const absolute = path.resolve(baseOrTarget);
  if (!hasValidPathParts(absolute)) return false;
  const root = path.parse(absolute).root;
  let current = root;
  for (const part of absolute.slice(root.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!stat) break;
    if (stat.isSymbolicLink()) return false;
  }
  const real = realPathOf(absolute);
  return real !== null && path.relative(absolute, real) === '';
}

/** 从真实工作区根锚定 `.learning` → `subjects`，拒绝将二者联接到工作区外的链接或非法分量。 */
export function resolveWorkspacePaths(workspace: string): { root: string; learningDir: string; subjectsDir: string } | null {
  if (typeof workspace !== 'string' || !workspace) return null;
  if (!hasValidPathParts(workspace)) return null;
  const root = realPathOf(workspace);
  if (!root || !hasValidPathParts(root)) return null;
  const learningDir = path.join(root, '.learning');
  const subjectsDir = path.join(learningDir, 'subjects');
  if (!isDirectPath(root, subjectsDir)) return null;
  return { root, learningDir, subjectsDir };
}

/** subjectDir 的工作区前缀由数据层解析为真实路径。Windows 盘符与目录大小写不应分裂同一台账。 */
export function workspaceKeyOf(subjectDir: string): string {
  const root = path.resolve(subjectDir, '../../..');
  return process.platform === 'win32' ? root.toLowerCase() : root;
}
