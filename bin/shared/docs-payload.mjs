import fs from 'node:fs';
import path from 'node:path';

// docs/ 按用途分子目录（使用／设计／规范／agents）。装进插件与安装副本时必须保持同一相对路径，
// 否则技能提示词里的 <root>/docs/<子目录>/<名>.md 指针会断。
//
// 不随包分发：
//   images/      —— 只有 logo.png 有用，各处单独复制到 assets/
//   agents/      —— 仓库自己的维护者配置（issue tracker / triage 标签 / 领域文档布局）。
//                   唯一入口 AGENTS.md 本就不在 npm files 里，发出去只会是无入口的孤儿文档
//   __pycache__  —— 任何目录下都不发
const SKIP_DIRECTORIES = new Set(['images', 'agents', '__pycache__']);

export function normalizeLfText(text) {
  return String(text ?? '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
}

function isInside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}

function existsInRepoRoot(sourceRoot, rel) {
  if (!sourceRoot) return true;
  const clean = rel.replace(/\/+$/, '');
  if (fs.existsSync(path.join(sourceRoot, clean))) return true;
  const braceMatch = /^(.*)\{([^}]+)\}(.*)$/.exec(clean);
  if (braceMatch) {
    const [, prefix, inner, suffix] = braceMatch;
    const alts = inner.split(',').map(s => s.trim()).filter(Boolean);
    return alts.length > 0 && alts.every(alt => existsInRepoRoot(sourceRoot, `${prefix}${alt}${suffix}`));
  }
  if (clean.includes('*')) {
    const starIdx = clean.indexOf('*');
    const dirPart = clean.slice(0, starIdx).replace(/[^/]*$/, '').replace(/\/+$/, '');
    const absDir = path.join(sourceRoot, dirPart);
    if (!fs.existsSync(absDir)) return false;
    const afterDir = clean.slice(dirPart ? dirPart.length + 1 : 0);
    if (!afterDir || afterDir === '*' || afterDir === '**') return true;
    if (!afterDir.includes('/')) {
      const regex = new RegExp(`^${afterDir.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`);
      return fs.readdirSync(absDir).some(name => regex.test(name));
    }
    return true;
  }
  return false;
}

function qualifyInlineRepoPath(raw, { pluginRoot, sourceRoot, repoPrefix }) {
  const m = /^(\.\/)?((?:lib|bin|scripts|skills\/(?:roles|dsh|liangsheng|platforms))\/[^\s`]+)$/.exec(raw);
  if (!m) return raw;
  const rel = m[2];
  if (fs.existsSync(path.join(pluginRoot, rel))) return raw;
  if (!existsInRepoRoot(sourceRoot, rel)) return `[已退役] ${rel}`;
  return `${repoPrefix}/${rel}`;
}

function findClosingBacktickSpan(text, from, len) {
  let pos = from;
  while (pos < text.length) {
    const idx = text.indexOf('`', pos);
    if (idx === -1) return -1;
    let end = idx;
    while (end < text.length && text[end] === '`') end++;
    if (end - idx === len) return idx;
    pos = end;
  }
  return -1;
}

/**
 * 重写随插件分发的 Markdown 文档里的相对链接与仓库内路径引用：
 *   1. 若目标文件在 `pluginRoot` 中实际存在（含 `skills/roles/` → `skills/` 及层级变化），修正为从当前文件出发的准确相对路径；
 *   2. 若目标文件只存在于源码仓库 `sourceRoot`（`lib/`、`bin/`、`scripts/`、`CONTRIBUTING.md`、`GLOSSARY.md`、`docs/images/` 等已从插件剥离的资源），去掉会 404 的相对链接，改写成显式 `${repoPrefix}/<路径>` 引用；
 *   3. 将裸写的行内仓库路径（如 `` `lib/core/rules.ts` ``）在构建产物中显式限定为 `` `${repoPrefix}/lib/...` ``。
 */
export function rewritePluginMarkdownReferences(text, {
  pluginFile,
  sourceFile,
  sourceRoot,
  pluginRoot,
  repoPrefix = '源码仓库',
}) {
  const lines = normalizeLfText(text).split('\n');
  const out = [];
  let fenceState = null;

  const isExternalOrExample = (target) =>
    /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(target)
    || target.includes('<')
    || target.startsWith('~')
    || target.startsWith('$')
    || (!target.includes('/') && !target.includes('.'));

  for (const line of lines) {
    if (fenceState) {
      out.push(line);
      const closeMatch = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (closeMatch && closeMatch[1][0] === fenceState.char && closeMatch[1].length >= fenceState.len) {
        fenceState = null;
      }
      continue;
    }
    const openBacktick = /^\s{0,3}(`{3,})[^`]*$/.exec(line);
    const openTilde = openBacktick ? null : /^\s{0,3}(~{3,}).*$/.exec(line);
    const openFence = openBacktick || openTilde;
    if (openFence) {
      fenceState = { char: openFence[1][0], len: openFence[1].length };
      out.push(line);
      continue;
    }

    let i = 0;
    let rebuilt = '';
    while (i < line.length) {
      if (line[i] === '`') {
        let openEnd = i;
        while (openEnd < line.length && line[openEnd] === '`') openEnd++;
        const fence = line.slice(i, openEnd);
        const closeAt = findClosingBacktickSpan(line, openEnd, fence.length);
        if (closeAt !== -1) {
          const inner = line.slice(openEnd, closeAt);
          const replacedInner = fence.length === 1 && !inner.includes('\n')
            ? qualifyInlineRepoPath(inner, { pluginRoot, sourceRoot, repoPrefix })
            : inner;
          rebuilt += fence + replacedInner + fence;
          i = closeAt + fence.length;
          continue;
        }
      }

      const slice = line.slice(i);
      const linkMatch = /^(!?)\[((?:`[^`\n]+`|[^\]\n])*)\]\(([^\s)]+(?:\s+"[^"\n]*")?)\)/.exec(slice);
      if (linkMatch) {
        const [full, bang, label, rawSpec] = linkMatch;
        const target = rawSpec.replace(/\s+"[^"\n]*"$/, '');
        if (!isExternalOrExample(target)) {
          const clean = target.split('#')[0].split('?')[0].replace(/:\d+(?:-\d+)?$/, '');
          const suffix = target.slice(clean.length);
          if (clean) {
            const relFromFile = path.resolve(path.dirname(pluginFile), clean);
            const relFromPlugin = path.resolve(pluginRoot, clean);
            const okInPlugin = (isInside(pluginRoot, relFromFile) && fs.existsSync(relFromFile))
              || (isInside(pluginRoot, relFromPlugin) && fs.existsSync(relFromPlugin));
            if (!okInPlugin) {
              const sourceCand = path.resolve(path.dirname(sourceFile), clean);
              const rootCand = path.resolve(sourceRoot, clean);
              const resolvedSource = (isInside(sourceRoot, sourceCand) && fs.existsSync(sourceCand))
                ? sourceCand
                : ((isInside(sourceRoot, rootCand) && fs.existsSync(rootCand)) ? rootCand : null);
              if (resolvedSource) {
                const rawRelFromSource = path.relative(sourceRoot, resolvedSource).split(path.sep).join('/');
                const pluginRelCand = rawRelFromSource.startsWith('skills/roles/')
                  ? `skills/${rawRelFromSource.slice('skills/roles/'.length)}`
                  : (rawRelFromSource === 'skills/roles' ? 'skills' : rawRelFromSource);
                const mappedInPlugin = path.join(pluginRoot, pluginRelCand);
                if (fs.existsSync(mappedInPlugin)) {
                  let newRel = path.relative(path.dirname(pluginFile), mappedInPlugin).split(path.sep).join('/');
                  if (!newRel.startsWith('.')) newRel = `./${newRel}`;
                  rebuilt += `${bang}[${label}](${newRel}${suffix})`;
                  i += full.length;
                  continue;
                }
                if (bang === '!') {
                  const caption = label.trim() || path.basename(rawRelFromSource);
                  rebuilt += `图示：${caption}（见 \`${repoPrefix}/${rawRelFromSource}\`）`;
                } else {
                  const plainLabel = label.replace(/`/g, '').trim();
                  const strippedLabel = plainLabel.replace(/\/+$/, '');
                  const strippedRel = rawRelFromSource.replace(/\/+$/, '');
                  const trailingSlash = plainLabel.endsWith('/') && !rawRelFromSource.endsWith('/') ? '/' : '';
                  if (strippedLabel === strippedRel || plainLabel === path.basename(rawRelFromSource) || strippedLabel === `${strippedRel}${suffix}`) {
                    rebuilt += `\`${repoPrefix}/${rawRelFromSource}${trailingSlash}${suffix}\``;
                  } else {
                    rebuilt += `${label}（见 \`${repoPrefix}/${rawRelFromSource}${suffix}\`）`;
                  }
                }
                i += full.length;
                continue;
              }
            }
          }
        }
        rebuilt += full;
        i += full.length;
        continue;
      }

      rebuilt += line[i];
      i++;
    }
    out.push(rebuilt);
  }

  return out.join('\n');
}

/** 列出 docs/ 下所有要随包分发的 markdown，返回相对 docs/ 的 posix 路径。 */
export function listDocMarkdown(source) {
  const found = [];
  walk(path.join(source, 'docs'), '');
  return found;

  function walk(absolute, prefix) {
    for (const name of fs.readdirSync(absolute).sort()) {
      const entry = path.join(absolute, name);
      if (fs.lstatSync(entry).isSymbolicLink()) throw new Error(`文档资源不能是符号链接：${entry}`);
      const relative = prefix ? `${prefix}/${name}` : name;
      if (fs.statSync(entry).isDirectory()) {
        if (!SKIP_DIRECTORIES.has(name)) walk(entry, relative);
      } else if (name.endsWith('.md')) {
        found.push(relative);
      }
    }
  }
}

/** 把要分发的那批 markdown 铺进插件的 docs/，保持相对路径；两阶段执行以便全部文档落位后再互相解析相对链接。 */
export function writeDocsPayload(source, pluginDirectory, { repoPrefix = '源码仓库', rewrite = true } = {}) {
  const files = listDocMarkdown(source).map(relative => ({
    relative,
    sourceFile: path.join(source, 'docs', relative),
    target: path.join(pluginDirectory, 'docs', relative),
  }));
  for (const { sourceFile, target } of files) {
    // 技能在仓库里住 `skills/roles/`（#87 从 `.dsh/skills` 搬出来，避开宿主的默认项目根扫描），
    // 在插件产物里住 `<plugin>/skills/`：两个无头宿主的适配器是同一个口径。
    const rewrittenSkills = normalizeLfText(fs.readFileSync(sourceFile, 'utf8')).replaceAll('skills/roles', 'skills');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, rewrittenSkills);
  }
  if (!rewrite) return files;
  for (const { sourceFile, target } of files) {
    const text = rewritePluginMarkdownReferences(fs.readFileSync(target, 'utf8'), {
      pluginFile: target,
      sourceFile,
      sourceRoot: source,
      pluginRoot: pluginDirectory,
      repoPrefix,
    });
    fs.writeFileSync(target, text);
  }
  return files;
}
