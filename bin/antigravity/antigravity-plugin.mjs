import fs from 'node:fs';
import { removeTreeSync } from '../../lib/util/fs-remove.mjs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { adaptAntigravitySkill, adaptAntigravityAgent, adaptAntigravityReference, AGENT_ROLES } from './antigravity-skill-compat.mjs';
import { writeDocsPayload, rewritePluginMarkdownReferences, normalizeLfText } from '../shared/docs-payload.mjs';
import { writeZip } from '../shared/zip.mjs';

const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const marker = '.studymate-build.json';

function inside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

const TEXT_EXTS = new Set(['.md', '.json', '.yaml', '.yml', '.sh', '.txt']);

function assertNotSymlink(targetPath, label = '目标路径') {
  const stat = fs.lstatSync(targetPath, { throwIfNoEntry: false });
  if (stat?.isSymbolicLink()) {
    throw new Error(`${label}不能是符号链接：${targetPath}`);
  }
  return stat;
}

function copyTree(from, to, { normalizeText = false } = {}) {
  const stat = fs.lstatSync(from);
  if (stat.isSymbolicLink()) throw new Error(`插件资源不能是符号链接：${from}`);
  if (stat.isDirectory()) {
    fs.mkdirSync(to, { recursive: true });
    for (const name of fs.readdirSync(from).sort()) {
      if (name === '__pycache__' || name.endsWith('.pyc')) continue;
      copyTree(path.join(from, name), path.join(to, name), { normalizeText });
    }
  } else if (stat.isFile()) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (normalizeText && (TEXT_EXTS.has(path.extname(from).toLowerCase()) || path.basename(from) === 'LICENSE')) {
      fs.writeFileSync(to, normalizeLfText(fs.readFileSync(from, 'utf8')), 'utf8');
    } else {
      fs.copyFileSync(from, to);
    }
  }
}

/** Sync directory contents in-place when Windows locks the target directory handle against renameSync. */
export function syncDirectoryInPlace(fromDir, toDir) {
  fs.mkdirSync(toDir, { recursive: true });
  const srcEntries = fs.readdirSync(fromDir, { withFileTypes: true });
  const srcNames = new Set(srcEntries.map(entry => entry.name));

  // Clean extra or case-mismatched entries before writing new files (Windows NTFS is case-insensitive).
  for (const entry of fs.readdirSync(toDir, { withFileTypes: true })) {
    if (!srcNames.has(entry.name)) {
      removeTreeSync(path.join(toDir, entry.name));
    }
  }

  for (const entry of srcEntries) {
    const src = path.join(fromDir, entry.name);
    const dst = path.join(toDir, entry.name);
    const dstStat = fs.lstatSync(dst, { throwIfNoEntry: false });
    if (dstStat?.isSymbolicLink()) {
      removeTreeSync(dst);
    }
    const afterLinkStat = fs.lstatSync(dst, { throwIfNoEntry: false });
    if (entry.isDirectory()) {
      if (afterLinkStat && !afterLinkStat.isDirectory()) removeTreeSync(dst);
      syncDirectoryInPlace(src, dst);
    } else {
      if (afterLinkStat?.isDirectory()) removeTreeSync(dst);
      fs.copyFileSync(src, dst);
    }
  }
}

function assertReplaceable(directory) {
  const stat = fs.lstatSync(directory, { throwIfNoEntry: false });
  if (!stat) return;
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error(`输出不是独立目录：${directory}`);
  let metadata;
  try { metadata = JSON.parse(fs.readFileSync(path.join(directory, marker), 'utf8')); } catch { /* Unmanaged output. */ }
  if (metadata?.generator === '@yunmiao/studymate') return;
  // `--install` targets a plugin directory the host may have created empty; only an empty
  // directory is adoptable, anything else would be silently destroyed.
  if (fs.readdirSync(directory).length === 0) return;
  throw new Error(`输出目录已有非构建文件，请选择其他 --output 目录：${directory}`);
}

/** Build an Antigravity plugin with native agents and skills. */
export function buildAntigravityPlugin({ output = path.resolve('dist/antigravity'), afterTargets } = {}) {
  const outputDir = path.resolve(output);
  let existing = outputDir;
  const suffix = [];
  while (!fs.existsSync(existing)) {
    if (path.dirname(existing) === existing) throw new Error(`输出目录所在磁盘不可访问：${outputDir}`);
    suffix.unshift(path.basename(existing));
    existing = path.dirname(existing);
  }
  const realOutput = path.join(fs.realpathSync(existing), ...suffix);
  // 技能源在 skills/roles：产物不许落进构建输入里（原来这条列的是 .dsh，技能搬家后跟着走）
  for (const name of ['skills', 'bin', 'scripts', 'schemas', 'templates', 'docs']) {
    if (inside(path.join(fs.realpathSync(source), name), realOutput)) {
      throw new Error(`输出目录不能位于构建源文件内：${outputDir}`);
    }
  }

  const isDirectPluginDir = path.basename(realOutput) === 'studymate';
  const target = isDirectPluginDir ? realOutput : path.join(realOutput, 'studymate');
  const parentDir = isDirectPluginDir ? path.dirname(realOutput) : realOutput;

  if (inside(target, fs.realpathSync(source))) throw new Error('输出目录不能覆盖项目源文件。');
  assertReplaceable(target);
  fs.mkdirSync(parentDir, { recursive: true });

  const archive = path.join(parentDir, 'studymate-antigravity.zip');
  const archiveStat = fs.lstatSync(archive, { throwIfNoEntry: false });
  if (archiveStat && (!archiveStat.isFile() || archiveStat.isSymbolicLink())) {
    throw new Error(`ZIP 输出不是独立文件：${archive}`);
  }

  const staging = fs.mkdtempSync(path.join(parentDir, '.studymate-build-'));
  const plugin = path.join(staging, 'studymate');
  const packageInfo = JSON.parse(fs.readFileSync(path.join(source, 'package.json'), 'utf8'));
  let preserveStaging = false;

  try {
    // 1. Copy base templates from skills/platforms/antigravity
    copyTree(path.join(source, 'skills', 'platforms', 'antigravity'), plugin, { normalizeText: true });
    const manifestPath = path.join(plugin, 'plugin.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.version = packageInfo.version;
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

    // 2. Copy templates, schemas, and raw docs/ first so subsequent link rewrites can verify all targets inside the plugin.
    for (const name of ['templates', 'schemas']) copyTree(path.join(source, name), path.join(plugin, name), { normalizeText: true });
    for (const entry of fs.readdirSync(path.join(plugin, 'schemas')).sort()) {
      if (!entry.endsWith('.json')) continue;
      const schemaFile = path.join(plugin, 'schemas', entry);
      const raw = fs.readFileSync(schemaFile, 'utf8');
      const qualified = raw.replace(/(?<![/<>A-Za-z0-9_])((?:lib|bin|scripts)\/[A-Za-z0-9_.\-/]+\.(?:ts|mts|cts|js|mjs|cjs))(?![A-Za-z0-9_])/g,
        (full, rel) => (fs.existsSync(path.join(source, rel)) && !fs.existsSync(path.join(plugin, rel)) ? `<ENGINE_ROOT>/${rel}` : full));
      if (qualified !== raw) fs.writeFileSync(schemaFile, qualified);
    }
    const docFiles = writeDocsPayload(source, plugin, { repoPrefix: '<ENGINE_ROOT>', rewrite: false });

    // 3. Copy and adapt skills/ (SKILL.md and references/*.md)
    const walkMarkdown = (dir) => {
      const out = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walkMarkdown(full));
        else if (entry.name.endsWith('.md')) out.push(full);
      }
      return out;
    };
    for (const name of fs.readdirSync(path.join(source, 'skills', 'roles')).sort()) {
      const skillSource = path.join(source, 'skills', 'roles', name);
      if (!fs.statSync(skillSource).isDirectory()) continue;
      const destination = path.join(plugin, 'skills', name);
      copyTree(skillSource, destination, { normalizeText: true });
      const skillFile = path.join(destination, 'SKILL.md');
      fs.writeFileSync(skillFile, adaptAntigravitySkill(fs.readFileSync(skillFile, 'utf8'), name));
      for (const mdFile of walkMarkdown(destination)) {
        const relInsideSkill = path.relative(destination, mdFile);
        if (relInsideSkill === 'SKILL.md') continue;
        fs.writeFileSync(mdFile, adaptAntigravityReference(fs.readFileSync(mdFile, 'utf8')));
      }
    }

    // 4. Generate agents/*.md and rewrite markdown cross-references now that skills/, agents/, templates/, schemas/, and docs/ are all on disk.
    fs.mkdirSync(path.join(plugin, 'agents'), { recursive: true });
    for (const role of AGENT_ROLES) {
      const skillPath = path.join(source, 'skills', 'roles', role, 'SKILL.md');
      if (!fs.existsSync(skillPath)) {
        // 静默跳过会建出「没有这个 agent」的插件，而总控照样会按 AGENT_ROLES 派工。
        throw new Error(`Antigravity 插件缺少角色规格：${skillPath}`);
      }
      const agentFile = path.join(plugin, 'agents', `${role}.md`);
      const agentContent = rewritePluginMarkdownReferences(
        adaptAntigravityAgent(fs.readFileSync(skillPath, 'utf8'), role),
        {
          pluginFile: agentFile,
          sourceFile: skillPath,
          sourceRoot: source,
          pluginRoot: plugin,
          repoPrefix: '<ENGINE_ROOT>',
        },
      );
      fs.writeFileSync(agentFile, agentContent);
    }

    for (const name of fs.readdirSync(path.join(source, 'skills', 'roles')).sort()) {
      const skillSource = path.join(source, 'skills', 'roles', name);
      if (!fs.statSync(skillSource).isDirectory()) continue;
      const destination = path.join(plugin, 'skills', name);
      for (const mdFile of walkMarkdown(destination)) {
        const relInsideSkill = path.relative(destination, mdFile);
        fs.writeFileSync(mdFile, rewritePluginMarkdownReferences(fs.readFileSync(mdFile, 'utf8'), {
          pluginFile: mdFile,
          sourceFile: path.join(skillSource, relInsideSkill),
          sourceRoot: source,
          pluginRoot: plugin,
          repoPrefix: '<ENGINE_ROOT>',
        }));
      }
    }

    for (const tplMd of walkMarkdown(path.join(plugin, 'templates'))) {
      const rel = path.relative(path.join(plugin, 'templates'), tplMd);
      fs.writeFileSync(tplMd, rewritePluginMarkdownReferences(fs.readFileSync(tplMd, 'utf8'), {
        pluginFile: tplMd,
        sourceFile: path.join(source, 'templates', rel),
        sourceRoot: source,
        pluginRoot: plugin,
        repoPrefix: '<ENGINE_ROOT>',
      }));
    }

    for (const { sourceFile, target: docTarget } of docFiles) {
      fs.writeFileSync(docTarget, rewritePluginMarkdownReferences(fs.readFileSync(docTarget, 'utf8'), {
        pluginFile: docTarget,
        sourceFile,
        sourceRoot: source,
        pluginRoot: plugin,
        repoPrefix: '<ENGINE_ROOT>',
      }));
    }

    copyTree(path.join(source, 'docs', 'images', 'logo.png'), path.join(plugin, 'assets', 'logo.png'));
    copyTree(path.join(source, 'LICENSE'), path.join(plugin, 'LICENSE'), { normalizeText: true });

    fs.writeFileSync(path.join(plugin, marker), `${JSON.stringify({ generator: packageInfo.name, version: packageInfo.version })}\n`);

    // 5. Build ZIP archive
    const zipFile = path.join(staging, path.basename(archive));
    // 确定性归档：固定时间戳、固定条目顺序、固定压缩档（见 bin/shared/zip.mjs）。
    writeZip(plugin, zipFile);

    // 6. Atomic swap (fall back to in-place sync when host locks target directory on Windows)
    let replacements;
    try {
      replacements = replaceTargets(
        [[plugin, target, true], [zipFile, archive, false]],
        staging,
      );
    } catch (error) {
      if (error?.preserveStaging) preserveStaging = true;
      throw error;
    }

    const built = { plugin: target, archive, version: packageInfo.version };
    if (afterTargets) {
      try {
        built.after = afterTargets(built);
      } catch (error) {
        try {
          rollbackTargets(replacements, staging);
        } catch (rollbackError) {
          preserveStaging = true;
          throw new Error(`${error.message}\n插件目录自动恢复失败：${rollbackError.message}；备份保留在 ${staging}`);
        }
        throw error;
      }
    }
    return built;
  } finally {
    if (!preserveStaging) removeTreeSync(staging);
  }
}

function rollbackTargets(replacements, staging, { rename = fs.renameSync, syncDir = syncDirectoryInPlace } = {}) {
  for (const change of [...replacements].reverse()) {
    if (change.inPlace) {
      if (change.backedUp && change.mutated && fs.existsSync(change.backup)) {
        if (change.isDir) syncDir(change.backup, change.destination);
        else fs.copyFileSync(change.backup, change.destination);
      }
      continue;
    }
    if (change.installed) removeTreeSync(change.destination);
    if (change.existed && fs.existsSync(change.backup)) rename(change.backup, change.destination);
  }
}

/** Replace built artifacts atomically, falling back to in-place sync on Windows EPERM/EBUSY directory locks. */
export function replaceTargets(entries, staging, { rename = fs.renameSync, syncDir = syncDirectoryInPlace } = {}) {
  const replacements = [];
  try {
    for (const [fresh, destination, isDir] of entries) {
      const backup = path.join(staging, `backup-${replacements.length}`);
      const existed = fs.existsSync(destination);
      const change = { destination, backup, existed, installed: false, inPlace: false, backedUp: false, mutated: false, isDir };
      replacements.push(change);
      if (existed) {
        try {
          rename(destination, backup);
        } catch (renameErr) {
          if (renameErr?.code !== 'EPERM' && renameErr?.code !== 'EBUSY') throw renameErr;
          change.inPlace = true;
          if (isDir) copyTree(destination, backup);
          else fs.copyFileSync(destination, backup);
          change.backedUp = true;
          change.mutated = true;
          if (isDir) syncDir(fresh, destination);
          else fs.copyFileSync(fresh, destination);
          change.installed = true;
          continue;
        }
      }
      rename(fresh, destination);
      change.installed = true;
    }
    return replacements;
  } catch (error) {
    try {
      rollbackTargets(replacements, staging, { rename, syncDir });
    } catch (rollbackError) {
      const fatal = new Error(`${error.message}\n自动恢复失败：${rollbackError.message}；备份保留在 ${staging}`);
      fatal.preserveStaging = true;
      throw fatal;
    }
    throw error;
  }
}

export const TOP_LEVEL_SKILLS = ['liangsheng-learning', 'liangsheng-tutor'];

function collectTopSkillSourceFiles(skillSourceDir) {
  const entries = [];
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir).sort()) {
      if (name === '__pycache__' || name.endsWith('.pyc')) continue;
      const full = path.join(dir, name);
      const stat = fs.lstatSync(full);
      if (stat.isSymbolicLink()) throw new Error(`插件资源不能是符号链接：${full}`);
      if (stat.isDirectory()) walk(full);
      else if (stat.isFile()) {
        const relPath = path.relative(skillSourceDir, full);
        entries.push({ srcFile: full, relPath, relPosix: relPath.split(path.sep).join('/') });
      }
    }
  };
  walk(skillSourceDir);
  entries.sort((a, b) => {
    if (a.relPosix === 'SKILL.md') return -1;
    if (b.relPosix === 'SKILL.md') return 1;
    return a.relPosix.localeCompare(b.relPosix);
  });
  return entries;
}

function assertSafeTopSkillTarget(destDir, relPath, skillName) {
  const relPosix = relPath.split(path.sep).join('/');
  const parts = relPosix.split('/');
  let current = destDir;
  for (let i = 0; i < parts.length - 1; i += 1) {
    current = path.join(current, parts[i]);
    const dirStat = assertNotSymlink(current, `顶层技能子目录 (${skillName}/${parts.slice(0, i + 1).join('/')})`);
    if (dirStat && !dirStat.isDirectory()) {
      throw new Error(`顶层技能子目录位置存在同名非目录文件：${current}`);
    }
  }
  const destFile = path.join(destDir, relPath);
  const label = relPosix === 'SKILL.md' ? `顶层技能文件 (${skillName})` : `顶层技能附属文件 (${skillName}/${relPosix})`;
  const destFileStat = assertNotSymlink(destFile, label);
  if (destFileStat && !destFileStat.isFile()) {
    throw new Error(`${label}位置不是普通文件：${destFile}`);
  }
  return destFile;
}

/** Validate top-level entry skill targets and render templates + companion files in memory before writing. */
export function prepareAntigravityTopSkills({
  pluginDir = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'studymate'),
  skillsDir = path.join(os.homedir(), '.gemini', 'config', 'skills'),
  engineRoot = source,
} = {}) {
  const resolvedSkillsDir = path.resolve(skillsDir);
  const skillsRootStat = assertNotSymlink(resolvedSkillsDir, '顶层技能根目录');
  if (skillsRootStat && !skillsRootStat.isDirectory()) {
    throw new Error(`顶层技能根目录不是目录：${resolvedSkillsDir}`);
  }

  const pluginPosix = path.resolve(pluginDir).split(path.sep).join('/');
  const enginePosix = path.resolve(engineRoot).split(path.sep).join('/');
  const prepared = [];

  for (const name of TOP_LEVEL_SKILLS) {
    const skillSourceDir = path.join(source, 'skills', 'liangsheng', name);
    const templatePath = path.join(skillSourceDir, 'SKILL.md');
    if (!fs.existsSync(templatePath)) {
      throw new Error(`Antigravity 顶层入口 Skill 模板不存在：${templatePath}`);
    }
    const destDir = path.join(resolvedSkillsDir, name);
    const destFile = path.join(destDir, 'SKILL.md');
    const destDirStat = assertNotSymlink(destDir, `顶层技能目录 (${name})`);
    if (destDirStat && !destDirStat.isDirectory()) {
      throw new Error(`顶层技能目录位置存在同名非目录文件：${destDir}`);
    }

    const sourceFiles = collectTopSkillSourceFiles(skillSourceDir);
    const files = [];
    let renderedSkill = '';

    for (const entry of sourceFiles) {
      const targetFile = assertSafeTopSkillTarget(destDir, entry.relPath, name);
      const ext = path.extname(entry.srcFile).toLowerCase();
      let content;
      if (ext === '.md') {
        const rendered = normalizeLfText(fs.readFileSync(entry.srcFile, 'utf8'))
          .replaceAll('{{PLUGIN_ROOT}}', () => pluginPosix)
          .replaceAll('{{ENGINE_ROOT}}', () => enginePosix);
        const placeholderPattern = entry.relPosix === 'SKILL.md' ? /\{\{[^}]+\}\}/ : /\{\{[A-Z][A-Z0-9_]*\}\}/;
        const leftover = rendered.match(placeholderPattern);
        if (leftover) {
          const scopeLabel = entry.relPosix === 'SKILL.md'
            ? `顶层入口 Skill (${name})`
            : `顶层入口 Skill 附属文档 (${name}/${entry.relPosix})`;
          throw new Error(`${scopeLabel} 存在未替换占位符：${leftover[0]}`);
        }
        content = rendered;
        if (entry.relPosix === 'SKILL.md') renderedSkill = rendered;
      } else if (TEXT_EXTS.has(ext) || path.basename(entry.srcFile) === 'LICENSE') {
        content = normalizeLfText(fs.readFileSync(entry.srcFile, 'utf8'));
      } else {
        content = fs.readFileSync(entry.srcFile);
      }
      files.push({ relPath: entry.relPath, relPosix: entry.relPosix, destFile: targetFile, content });
    }

    prepared.push({ name, destDir, destFile, rendered: renderedSkill, files });
  }
  return { resolvedSkillsDir, prepared };
}

function mkdirTracked(targetDir, createdDirs) {
  const missing = [];
  let cursor = path.resolve(targetDir);
  while (cursor && !fs.existsSync(cursor)) {
    missing.unshift(cursor);
    const next = path.dirname(cursor);
    if (next === cursor) break;
    cursor = next;
  }
  for (const dir of missing) {
    fs.mkdirSync(dir);
    createdDirs.push(dir);
  }
}

/** Deploy the top-level Antigravity entry skills (and companion files) referencing the built plugin and local engine. */
export function installAntigravityTopSkill({
  pluginDir = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'studymate'),
  skillsDir = path.join(os.homedir(), '.gemini', 'config', 'skills'),
  engineRoot = source,
  writeFile = fs.writeFileSync,
} = {}) {
  const { resolvedSkillsDir, prepared } = prepareAntigravityTopSkills({ pluginDir, skillsDir, engineRoot });

  const fileBackups = [];
  const createdDirs = [];
  try {
    mkdirTracked(resolvedSkillsDir, createdDirs);
    for (const item of prepared) {
      mkdirTracked(item.destDir, createdDirs);
      for (const file of item.files) {
        mkdirTracked(path.dirname(file.destFile), createdDirs);
        const existed = fs.existsSync(file.destFile);
        const previous = existed ? fs.readFileSync(file.destFile) : null;
        fileBackups.push({ destFile: file.destFile, existed, previous });
        if (typeof file.content === 'string') {
          writeFile(file.destFile, file.content, 'utf8');
        } else {
          writeFile(file.destFile, file.content);
        }
      }
    }
  } catch (error) {
    for (const entry of fileBackups.reverse()) {
      try {
        if (entry.existed && entry.previous !== null) fs.writeFileSync(entry.destFile, entry.previous);
        else removeTreeSync(entry.destFile);
      } catch (restoreError) {
        console.warn(`顶层入口 Skill 回滚清理失败（${entry.destFile}）：${restoreError?.message || restoreError}`);
      }
    }
    for (const dir of createdDirs.reverse()) {
      try {
        fs.rmdirSync(dir);
      } catch {
        // Directory may still contain pre-existing user files.
      }
    }
    throw error;
  }

  const skills = prepared.map(item => ({
    name: item.name,
    skillDir: item.destDir,
    skillFile: item.destFile,
    files: item.files.map(file => file.destFile),
  }));
  const primary = skills[0];
  const tutor = skills.find(item => item.name === 'liangsheng-tutor');
  return {
    skillDir: primary.skillDir,
    skillFile: primary.skillFile,
    tutorSkillDir: tutor?.skillDir,
    tutorSkillFile: tutor?.skillFile,
    skills,
  };
}

/** Build and install the Antigravity plugin together with both top-level skills with cross-phase rollback. */
export function installAntigravityBundle({
  pluginDir = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'studymate'),
  skillsDir = path.join(os.homedir(), '.gemini', 'config', 'skills'),
  engineRoot = source,
  writeFile = fs.writeFileSync,
} = {}) {
  prepareAntigravityTopSkills({ pluginDir, skillsDir, engineRoot });
  const built = buildAntigravityPlugin({
    output: pluginDir,
    afterTargets: ({ plugin }) => installAntigravityTopSkill({ pluginDir: plugin, skillsDir, engineRoot, writeFile }),
  });
  return {
    plugin: built.plugin,
    archive: built.archive,
    version: built.version,
    ...built.after,
  };
}
