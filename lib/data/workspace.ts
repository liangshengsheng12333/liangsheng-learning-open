// 工作区定位与显式配置文件读取。定位时不读取任何宿主配置。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { parseYaml } from '../util/yaml.ts';

export class WorkspaceMissingError extends Error {
  readonly code = 'EXPORT_NO_WORKSPACE';
  /** 按顺序找过哪些地方（诊断用）。 */
  readonly tried: readonly string[];
  constructor(tried: readonly string[]) {
    super('[EXPORT_NO_WORKSPACE] 没找到学习工作区。按这个顺序找过：'
      + `${tried.join(' → ')}。用 --workspace <目录> 指一个，`
      + '或设 LIANGSHENG_STUDY_WORKSPACE / STUDYMATE_WORKSPACE / LEARN_WORKSPACE 指向含 .learning/subjects/ 的工作区。');
    this.name = 'WorkspaceMissingError';
    this.tried = tried;
  }
}

/** 一个目录像不像学习工作区：`<dir>/.learning/subjects/` 是目录。 */
function looksLikeWorkspace(dir: string): boolean {
  try {
    return fs.statSync(path.join(dir, '.learning', 'subjects')).isDirectory();
  } catch {
    return false;
  }
}

/** 工作区定位（见文件头）。找不到就抛一句能照着做的话。 */
export function locateWorkspace(options: { workspace?: string; env?: NodeJS.ProcessEnv; cwd?: string } = {}): string {
  const env = options.env ?? process.env;
  const cwd = options.cwd ?? process.cwd();
  const tried: string[] = [];
  const explicit = [
    options.workspace,
    env.LIANGSHENG_STUDY_WORKSPACE,
    env.STUDYMATE_WORKSPACE,
    env.LEARN_WORKSPACE,
  ].find((value) => typeof value === 'string' && value.trim() !== '');
  if (explicit) {
    tried.push(`指定的工作区（${explicit}）`);
    const resolved = path.resolve(cwd, explicit);
    if (!looksLikeWorkspace(resolved)) {
      throw new Error(`[EXPORT_NO_WORKSPACE] ${resolved} 不像学习工作区（里面没有 .learning/subjects/）。`);
    }
    return resolved;
  }
  tried.push(`当前目录（${cwd}）`);
  if (looksLikeWorkspace(cwd)) return path.resolve(cwd);
  if (env.STUDYMATE_NO_DEFAULT_WORKSPACE !== '1') {
    const defaultWorkspace = path.join(os.homedir(), 'StudyMate');
    tried.push(`默认工作区（${defaultWorkspace}）`);
    if (looksLikeWorkspace(defaultWorkspace)) return path.resolve(defaultWorkspace);
  }
  throw new WorkspaceMissingError(tried);
}

/** 先按 YAML 读；读不动再看它是不是「注释 + JSON」。读不出来返回 null（调用方决定报不报错）。 */
export function readConfigObject(file: string): Record<string, unknown> | null {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  try {
    const parsed = parseYaml(text, { file });
    // 解析器给的是 unknown：这里按运行期已有的「是对象才算配置」收窄（不是断言对象一定长什么样）
    if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
  } catch {
    // 显式提供的文件也可能是带注释的多行 JSON。
  }
  try {
    const jsonText = text.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n').trim();
    const parsed = JSON.parse(jsonText);
    return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function stringField(file: string, key: string): string {
  const parsed = readConfigObject(file);
  const value = parsed && parsed[key];
  return typeof value === 'string' && value.trim() ? value.trim() : '';
}

export function resolveWorkspace(file?: string): string {
  return file === undefined ? locateWorkspace() : stringField(file, 'workspace');
}

/** 引擎项目根（.learning 之外的那些源码）也在配置里，暂时只有诊断用得上。 */
export function resolveRoot(file: string): string {
  return stringField(file, 'root');
}
