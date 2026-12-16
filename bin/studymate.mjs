#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildAntigravityPlugin, installAntigravityBundle } from './antigravity/antigravity-plugin.mjs';
import './shared/typescript-runtime.mjs';

const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const metadata = JSON.parse(fs.readFileSync(path.join(source, 'package.json'), 'utf8'));
const help = `StudyMate ${metadata.version}

面向本地 Google Antigravity 与离线阅读导出的学习工具链。

用法：studymate export [--workspace <目录>] [--out <目录>] [--subject <slug>] [--json] [--quiet]
      studymate summary-map <input.json> <output.svg>
      studymate sanitize-svg <input.svg> [output.svg] [--in-place] [--json]
      studymate sanitize-svg --input <input.svg> (--output <output.svg> | --in-place) [--json]
      studymate handoff-check --workspace <dir> --file <handoff.md> [--json]
      studymate handoff-apply --workspace <dir> --file <handoff.md> [--json]
      studymate build-antigravity [--output <目录> | --install]
      studymate --help | --version

说明：
- 工作区优先使用 --workspace、LIANGSHENG_STUDY_WORKSPACE、STUDYMATE_WORKSPACE、LEARN_WORKSPACE，
  未指定时按当前目录或默认学习库（~/StudyMate）定位。
- export 把学习工作区导成能离线打开的自包含页面（课完默认导一份，落点默认 <工作区>/export/）；
  需要一份 React（npm i -g react react-dom，或设 STUDYMATE_REACT_DIR 指过去）。
- summary-map 把复盘导图 JSON 渲染为 2048×1180 独立 SVG。
- sanitize-svg 生成静态 SVG，原位替换必须指定 --in-place。
- handoff-check 只读核验，handoff-apply 复核通过后归档。未通过时退出 1，保留待办。
  --json 输出一行 JSON。交接状态为 ready、blocked 或 needs_delayed_recheck。
- build-antigravity 构建本地 Antigravity 插件与 ZIP，加 --install 一并部署双顶层入口 Skill。`;

/**
 * `studymate export` 的参数。刻意只有这几个：课完默认导一份（没有参数也能跑），
 * 具体怎么导在 `lib/export/cli.ts`（这里只解析）。
 */
export function parseExportArgs(args) {
  const usage = '用法：studymate export [--workspace <目录>] [--out <目录>] [--subject <slug>] [--json] [--quiet]';
  const options = { subjects: [] };
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--json') { options.json = true; continue; }
    if (flag === '--quiet') { options.quiet = true; continue; }
    const value = args[i + 1];
    if (!['--workspace', '--out', '--subject'].includes(flag) || !value || value.startsWith('--')) {
      throw new Error(`不支持的参数：${args.join(' ')}\n${usage}`);
    }
    i += 1;
    if (flag === '--workspace') options.workspace = value;
    else if (flag === '--out') options.out = value;
    else options.subjects.push(value);
  }
  return options;
}

async function learningCommand([command, ...args]) {
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) return console.log(help);
  const json = args.includes('--json');
  try {
    if (command === 'sanitize-svg') {
      const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
        input: { type: 'string' }, output: { type: 'string' }, 'in-place': { type: 'boolean' }, json: { type: 'boolean' },
      } });
      const input = values.input ?? positionals.shift();
      const output = values.output ?? positionals.shift();
      if (!input || positionals.length || Boolean(output) === Boolean(values['in-place'])) {
        throw new Error('用法：studymate sanitize-svg <input.svg> (<output.svg> | --in-place) [--json]');
      }
      const { sanitizeSvgFile } = await import('../lib/export/svg-sanitize.ts');
      const result = sanitizeSvgFile(input, output);
      console.log(json ? JSON.stringify(result) : `已生成静态 SVG：${result.output}（${result.width} × ${result.height}）`);
      return;
    }
    const { values } = parseArgs({ args, options: {
      workspace: { type: 'string' }, file: { type: 'string' }, json: { type: 'boolean' },
    } });
    if (!values.workspace || !values.file) throw new Error(`用法：studymate ${command} --workspace <dir> --file <handoff.md> [--json]`);
    const { processHandoff } = await import('../lib/data/handoff.ts');
    const result = processHandoff(values.workspace, values.file, command === 'handoff-apply');
    console.log(JSON.stringify(result, null, json ? undefined : 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    if (!json) throw error;
    console.log(JSON.stringify({ ok: false, status: 'blocked', errors: [error.message] }));
    process.exitCode = 1;
  }
}

export async function main(args = process.argv.slice(2)) {
  try {
    if (args.length === 0 || (args.length === 1 && ['--help', '-h'].includes(args[0]))) {
      console.log(help);
    }
    else if (args.length === 1 && ['--version', '-v'].includes(args[0])) {
      console.log(metadata.version);
    }
    else if (args[0] === 'export') {
      const options = parseExportArgs(args.slice(1));
      // 动态 import：其余子命令不该被导出域拖进来，保证未装 React 时也能运行其它子命令。
      const { exportCommand } = await import('../lib/export/cli.ts');
      process.exitCode = await exportCommand(options);
    }
    else if (['sanitize-svg', 'handoff-check', 'handoff-apply'].includes(args[0])) {
      await learningCommand(args);
    }
    else if (args[0] === 'summary-map') {
      let inputPath;
      let outputPath;
      const rest = args.slice(1);
      for (let i = 0; i < rest.length; i++) {
        if (rest[i] === '--input' && rest[i + 1] && !rest[i + 1].startsWith('--')) {
          inputPath = rest[++i];
        } else if (rest[i] === '--output' && rest[i + 1] && !rest[i + 1].startsWith('--')) {
          outputPath = rest[++i];
        } else if (!rest[i].startsWith('--')) {
          if (!inputPath) inputPath = rest[i];
          else if (!outputPath) outputPath = rest[i];
          else throw new Error('用法：studymate summary-map <input.json> <output.svg>');
        } else {
          throw new Error('用法：studymate summary-map <input.json> <output.svg>');
        }
      }
      if (!inputPath || !outputPath) {
        throw new Error('用法：studymate summary-map <input.json> <output.svg>');
      }
      const { writeSummaryMapSvg } = await import('../lib/export/summary-map.ts');
      const result = writeSummaryMapSvg(inputPath, outputPath);
      console.log(`已生成复盘思维导图：${result.output}（${result.bytes} 字节）`);
    }
    else if (args[0] === 'build-antigravity') {
      let output;
      let installTop = false;
      let seenOutput = false;
      for (let i = 1; i < args.length; i++) {
        if (args[i] === '--output' && args[i + 1] && !args[i + 1].startsWith('--')) {
          output = args[++i];
          seenOutput = true;
        } else if (args[i] === '--install') {
          installTop = true;
        } else {
          throw new Error('用法：studymate build-antigravity [--output <目录> | --install]');
        }
      }
      if (seenOutput && installTop) {
        throw new Error('不能同时指定 --output 与 --install（--install 固定部署至本机 ~/.gemini/config/）。');
      }
      if (installTop) {
        output = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'studymate');
        const installed = installAntigravityBundle({ pluginDir: output });
        const topSkillLine = installed.skills
          .map(item => `\n顶层入口 Skill (${item.name})：${item.skillFile}`)
          .join('');
        console.log(`StudyMate ${installed.version} Antigravity 插件已构建。\n插件目录：${installed.plugin}\n插件 ZIP：${installed.archive}${topSkillLine}`);
      } else {
        const result = buildAntigravityPlugin({ output });
        console.log(`StudyMate ${result.version} Antigravity 插件已构建。\n插件目录：${result.plugin}\n插件 ZIP：${result.archive}`);
      }
    }
    else {
      throw new Error(`不支持的命令：${args.join(' ')}\n${help}`);
    }
  } catch (error) {
    console.error(`StudyMate：${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fs.existsSync(process.argv[1]) &&
    fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  await main();
}
