// Windows 受限环境可能不允许创建管道。用临时文件分别保留两个输出流和真实退出码。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export function capture(command, args, options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studymate-process-'));
  const fds = [];
  const files = ['stdout', 'stderr'].map(name => path.join(dir, name));
  try {
    for (const file of files) fds.push(fs.openSync(file, 'wx'));
    const result = spawnSync(command, args, { ...options, stdio: ['ignore', ...fds], windowsHide: true });
    if (result.error) throw result.error;
    return { status: result.status, stdout: fs.readFileSync(files[0], 'utf8'), stderr: fs.readFileSync(files[1], 'utf8') };
  } finally {
    for (const fd of fds) fs.closeSync(fd);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
