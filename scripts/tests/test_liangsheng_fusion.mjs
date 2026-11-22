/* 凉笙学习融合特性回归测试：
   验证 Study-Mate × Good-Learning 融合后的术语、ADR、三份融合模板、两类非编程演练场原型、
   纯 TypeScript 复盘 SVG 导图生成与 CLI、以及阅读端「试卷留白打印模式」。 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { renderSummaryMapSvg, writeSummaryMapSvg } from '../../lib/export/summary-map.ts';
import { ROOT, tempDir } from './fixtures/tools.mjs';

function readText(...segments) {
  return fs.readFileSync(path.join(ROOT, ...segments), 'utf8');
}

function findPosixSh() {
  const works = (cmd) => {
    if (!cmd) return false;
    const probe = spawnSync(cmd, ['-c', 'command -v mktemp >/dev/null 2>&1'], {
      encoding: 'utf8',
      windowsHide: true,
    });
    return !probe.error && probe.status === 0;
  };
  const whereSh = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', ['sh'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (whereSh.status === 0) {
    for (const candidate of String(whereSh.stdout || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
      if (works(candidate)) return candidate;
    }
  }
  if (process.platform === 'win32') {
    const whereGit = spawnSync('where.exe', ['git'], { encoding: 'utf8', windowsHide: true });
    if (whereGit.status === 0) {
      for (const line of String(whereGit.stdout || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
        const candidate = path.resolve(path.dirname(line), '..', 'bin', 'sh.exe');
        if (fs.existsSync(candidate) && works(candidate)) return candidate;
      }
    }
  }
  throw new Error('找不到带 mktemp 的 POSIX sh（Windows 请确保 PATH 中有 sh 或 Git for Windows）');
}

test('领域文档（GLOSSARY + ADR 0015~0017）与上游参考素材完整就位', () => {
  const glossary = readText('GLOSSARY.md');
  assert.ok(glossary.includes('## 凉笙学习融合扩展术语'), 'GLOSSARY.md 应包含融合扩展术语章节');
  for (const term of [
    '**知识清单**:',
    '**备考计划**:',
    '**四步例题法**:',
    '**错题本**:',
    '**每日复盘导图**:',
    '**试卷留白模式**:',
    '**三类演练场**:',
    '**模拟数据隔离**:',
  ]) {
    assert.ok(glossary.includes(term), `GLOSSARY.md 缺少术语：${term}`);
  }

  for (const adr of [
    '0015-融合Good-Learning双模规划与四步例题法.md',
    '0016-双轨错题本与模拟数据隔离.md',
    '0017-网页内建试卷留白打印模式与三类演练场.md',
  ]) {
    const body = readText('docs', 'adr', adr);
    assert.ok(body.trim().length > 100, `ADR 内容过短：${adr}`);
  }

  for (const upstreamScript of [
    'render_summary_map.py',
    'render_study_pdf.py',
    'compile_study_pdf.py',
    'summary-map.json',
  ]) {
    assert.ok(
      fs.existsSync(path.join(ROOT, 'scripts', 'good-learning', upstreamScript)),
      `缺少移植上游脚本/样例：${upstreamScript}`,
    );
  }
});

test('融合模板（知识清单 / 备考计划 / 双轨错题本）符合约定与隔离规则', () => {
  const knowledgeList = readText('templates', 'reference', 'KNOWLEDGE_LIST.md');
  assert.ok(knowledgeList.includes('节点 ID'), 'KNOWLEDGE_LIST.md 应按节点 ID 索引');
  assert.ok(knowledgeList.includes('范围待核'), 'KNOWLEDGE_LIST.md 应保留范围待核边界标记');

  const plan = readText('templates', 'reference', 'PLAN.md');
  assert.ok(plan.includes('备考计划'), 'PLAN.md 应为倒计时备考计划模板');
  assert.ok(plan.includes('KNOWLEDGE_LIST.md'), 'PLAN.md 应通过节点 ID 引用 KNOWLEDGE_LIST.md');

  const errorBook = readText('templates', 'reference', 'ERROR_BOOK.md');
  for (const marker of [
    '[模拟]',
    'misconceptions.yaml',
    'progress.yaml',
    '原题与出处',
    '当时作答原貌',
    '具体错步与证据错因',
    '正确的第一步与完整订正',
    '再做一题',
    '$\\square$',
    '第 1 轮复做',
    '第 5 轮考前抽查',
  ]) {
    assert.ok(errorBook.includes(marker), `ERROR_BOOK.md 缺少关键元素：${marker}`);
  }
  assert.equal((errorBook.match(/\$\\square\$/g) || []).length, 5, 'ERROR_BOOK.md 应含 5 轮复做勾选框');
});

test('非编程演练场原型（数理备考 + 人文案例）满足四文件契约，多目录自检与占位符/探针拦截均有效', (t) => {
  const archetypes = [
    { name: '0001-数理备考示例', answerRel: path.join('作答', '步骤推导卡.md'), probeRel: path.join('探针', '关键步核对.txt') },
    { name: '0002-人文案例示例', answerRel: path.join('作答', '案例拆解与费曼卡.md'), probeRel: path.join('探针', '核心要点对照.txt') },
  ];
  for (const item of archetypes) {
    for (const file of ['任务单.md', 'check.sh', '断言.sh', item.answerRel, item.probeRel]) {
      assert.ok(
        fs.existsSync(path.join(ROOT, 'templates', 'lab-archetypes', item.name, file)),
        `${item.name} 缺少 ${file}`,
      );
    }
    const solPath = path.join(ROOT, 'templates', 'lab-archetypes', 'solutions', item.name, item.answerRel);
    assert.ok(fs.existsSync(solPath), `${item.name} 缺少参考作答 ${item.answerRel}`);
    assert.doesNotMatch(fs.readFileSync(solPath, 'utf8'), /<[^>\n]{2,}>/, `${item.name} 参考解不得残余占位符`);
  }
  for (const runner of ['干净态.sh', '作答态.sh', '自检.sh']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'templates', 'lab-archetypes', runner)), `lab-archetypes 缺少 ${runner}`);
  }

  const sh = findPosixSh();

  // 1) 多目录自检：templates/lab-archetypes/自检.sh 必须同时覆盖 0001 与 0002 两个目录
  const multi = tempDir(t, 'liangsheng-lab-multi-');
  fs.cpSync(path.join(ROOT, 'templates', 'lab-archetypes'), multi, { recursive: true });
  const multiRes = spawnSync(sh, ['自检.sh'], { cwd: multi, encoding: 'utf8', windowsHide: true });
  assert.equal(multiRes.status, 0, `lab-archetypes 自检.sh 应退出 0，stdout=${multiRes.stdout}\nstderr=${multiRes.stderr}`);
  assert.match(multiRes.stdout, /任务退出码（0001-数理备考示例）：1/);
  assert.match(multiRes.stdout, /任务退出码（0002-人文案例示例）：1/);
  assert.match(multiRes.stdout, /任务退出码（0001-数理备考示例）：0/);
  assert.match(multiRes.stdout, /任务退出码（0002-人文案例示例）：0/);
  assert.match(multiRes.stdout, /^干净态退出码：1$/m);
  assert.match(multiRes.stdout, /^作答态退出码：0$/m);

  // 2) 反证：填字面量 <...> 占位符 或 缺人文探针必含词时，断言必须失败
  const fakeWork = tempDir(t, 'liangsheng-lab-fake-');
  fs.cpSync(path.join(ROOT, 'templates', 'lab-archetypes', '0002-人文案例示例'), fakeWork, { recursive: true });
  fs.writeFileSync(
    path.join(fakeWork, '作答', '案例拆解与费曼卡.md'),
    '核心论点：<未替换占位符>\n正反对比依据：正面与反例\n费曼大白话输出：通俗比喻\n自查盲点：适用条件\n',
  );
  const placeholderFail = spawnSync(sh, ['check.sh'], { cwd: fakeWork, encoding: 'utf8', windowsHide: true });
  assert.notEqual(placeholderFail.status, 0, '0002 填写 <...> 占位符时必须失败');

  fs.writeFileSync(
    path.join(fakeWork, '作答', '案例拆解与费曼卡.md'),
    '核心论点：只写了表面结论\n正反对比依据：有对照\n费曼大白话输出：大白话解释\n自查盲点：有盲点\n',
  );
  const missingProbeFail = spawnSync(sh, ['check.sh'], { cwd: fakeWork, encoding: 'utf8', windowsHide: true });
  assert.notEqual(missingProbeFail.status, 0, '0002 未覆盖探针必含词时必须失败');

  // 3) 正常数学/论证不等式符号（a < b 且 c > d、0<x && y>1）不得被误判为占位符
  const mathIneqWork = tempDir(t, 'liangsheng-lab-ineq-');
  fs.cpSync(path.join(ROOT, 'templates', 'lab-archetypes', '0001-数理备考示例'), mathIneqWork, { recursive: true });
  fs.writeFileSync(
    path.join(mathIneqWork, '作答', '步骤推导卡.md'),
    '关键填步：当 0<x && y>1 时 (x-2)(x+2)/(x-2)=x+2\n最终答案：6\n',
  );
  const mathIneqPass = spawnSync(sh, ['check.sh'], { cwd: mathIneqWork, encoding: 'utf8', windowsHide: true });
  assert.equal(mathIneqPass.status, 0, `0001 含正常不等式不应误判占位符：${mathIneqPass.stdout}`);

  fs.writeFileSync(
    path.join(fakeWork, '作答', '案例拆解与费曼卡.md'),
    '核心论点：内在动机与外在奖赏存在边界：成本 < 收益 且 长期 > 短期\n正反对比依据：正面与反例对比\n费曼大白话输出：清晰大白话\n自查盲点：边界成立条件\n',
  );
  const proseIneqPass = spawnSync(sh, ['check.sh'], { cwd: fakeWork, encoding: 'utf8', windowsHide: true });
  assert.equal(proseIneqPass.status, 0, `0002 含 < 与 > 对比符号不应误判占位符：${proseIneqPass.stdout}`);
});

test('纯 TypeScript 复盘 SVG 导图生成器与 studymate summary-map CLI 正常产出', (t) => {
  const sampleJsonPath = path.join(ROOT, 'scripts', 'good-learning', 'summary-map.json');
  const sampleData = JSON.parse(fs.readFileSync(sampleJsonPath, 'utf8'));

  const svg = renderSummaryMapSvg(sampleData);
  assert.ok(svg.startsWith('<svg '), '应输出合法 SVG 根节点');
  assert.ok(svg.includes('width="2048" height="1180"'), '画布尺寸应保持 2048×1180');
  assert.ok(svg.includes('函数与极限'), '应渲染中心概念标题');
  assert.ok(svg.includes('定义域'), '应渲染左侧分支标题');
  assert.ok(svg.includes('遗漏分母不能为零'), '应渲染错题提示');
  assert.ok(svg.includes('下一步：独立完成变式题'), '应渲染页脚行动指引');

  assert.throws(
    () => renderSummaryMapSvg({ ...sampleData, error_count: 99 }),
    /error_count does not match/,
    'error_count 与分支错题数量不匹配时应明确报错',
  );

  const outDir = tempDir(t, 'liangsheng-svg-');
  const directSvgPath = path.join(outDir, 'direct.svg');
  const written = writeSummaryMapSvg(sampleJsonPath, directSvgPath);
  assert.equal(written.output, path.resolve(directSvgPath));
  assert.ok(written.bytes > 1000);
  assert.equal(fs.readFileSync(directSvgPath, 'utf8'), svg);

  const cliSvgPath = path.join(outDir, 'nested', 'cli.svg');
  const cli = spawnSync(
    process.execPath,
    [path.join(ROOT, 'bin', 'studymate.mjs'), 'summary-map', sampleJsonPath, cliSvgPath],
    { cwd: ROOT, encoding: 'utf8', windowsHide: true },
  );
  assert.equal(cli.status, 0, `CLI 应退出 0，stderr=${cli.stderr}`);
  assert.ok(fs.existsSync(cliSvgPath), 'CLI 应写出目标 SVG 文件');
  assert.equal(fs.readFileSync(cliSvgPath, 'utf8'), svg);

  // 容错与自适应排版：UTF-8 BOM、1~3 分支、core/core_sub 别名、长中文标签/分类胶囊防溢框与防叠字
  const bomJsonPath = path.join(outDir, 'bom-two-branch.json');
  fs.writeFileSync(
    bomJsonPath,
    `\uFEFF${JSON.stringify({
      title: '单侧与双分支容错验证',
      core: '核心别名标题',
      core_sub: 'core_sub 副标题',
      branches: [
        {
          category: '概率分布与期望',
          title: '超长分类胶囊不应溢框',
          rule: '按视觉像素宽度自适应',
          check: '长标签防重叠检查',
          check_fix: '对齐修复验证',
        },
        {
          title: '第二分支',
          rule: '双分支左一右一应合法渲染',
          error: { number: 1, label: '高危高频错因卡', mistake: '错因说明正文', fix: '立即修正' },
        },
      ],
    })}`,
    'utf8',
  );
  const bomSvgPath = path.join(outDir, 'bom-two-branch.svg');
  writeSummaryMapSvg(bomJsonPath, bomSvgPath);
  const bomSvg = fs.readFileSync(bomSvgPath, 'utf8');
  assert.ok(bomSvg.includes('核心别名标题') && bomSvg.includes('core_sub 副标题'), '应兼容 core / core_sub 别名');
  const pills = [...bomSvg.matchAll(/<rect x="\d+" y="\d+" width="(\d+)" height="31"/g)].map((m) => Number(m[1]));
  assert.ok(pills.some((w) => w > 120), '长中文分类胶囊 width 应动态增宽而非写死 62');
  const noteTextMatches = [...bomSvg.matchAll(/<text x="(\d+)" y="\d+" class="note-text">/g)];
  assert.ok(noteTextMatches.some((m) => Number(m[1]) > 272), '长左标签应将 note-text x 右移防止与 label 叠字');

  const oneBranchSvg = renderSummaryMapSvg({
    title: '单分支极简导图',
    branches: [{ title: '唯一核心支点', rule: '允许 1 个分支渲染', check: '检查项', check_fix: '对策' }],
  });
  assert.ok(oneBranchSvg.includes('唯一核心支点'));

  // 超长中文标题、中心概念与卡片正文需自适应缩放或折行，避免溢框
  const overflowSvg = renderSummaryMapSvg({
    title: '线性系统与连续时间傅里叶变换高频易错点与二轮压轴重构总览图（超长标题防溢框测试）',
    status: '倒计时 7 天 · 一轮闭环已完成',
    core_title: '傅里叶卷积与Parseval能量定理',
    core_sub: '时域卷积对应频域直接相乘 · 能量守恒系数防漏',
    branches: [
      {
        category: '高频计算陷阱',
        title: '因果稳定系统的系统函数收敛域 ROC 判定',
        rule: '因果系统收敛域必在最右极点右侧；稳定系统收敛域必须包含虚轴 jω',
        detail: '当存在右半平面极点时因果性与稳定性不可兼得，必须结合题干判定双边信号还是单边因果信号，严禁只看极点左半平面就直接断定系统稳定',
        error: '只看极点在左半平面就直接断定稳定，忽略题目给定了左边信号导致收敛域未含虚轴而丢分',
        fix: '审题先圈出信号时间支集（因果/反因果/双边），再画收敛域并与虚轴求交集',
      },
    ],
  });
  assert.match(overflowSvg, /class="core-title" style="font-size:/, '超长中心标题应自动降字号或双行居中排版');

  // 顶层 errors 注入、错题计数防绕过与超额错题拦截
  const topErrSvg = renderSummaryMapSvg({
    title: '顶层 errors 兼容验证',
    error_count: 1,
    errors: [{ number: 1, label: '易错', mistake: '顶层错题正文', fix: '顶层订正动作' }],
    branches: [{ title: '分支一', rule: '规则说明', fix: '分支原有检查建议' }],
  });
  assert.ok(topErrSvg.includes('顶层错题正文') && topErrSvg.includes('顶层订正动作'));
  assert.ok(!topErrSvg.includes('分支原有检查建议'), '顶层错题不应误借分支原有 fix');

  assert.throws(
    () => renderSummaryMapSvg({
      title: '禁止 error_count: 0 绕过校验',
      error_count: 0,
      branches: [{ title: '含错分支', rule: '规则', error: '真实错题' }],
    }),
    /error_count does not match/,
  );

  assert.throws(
    () => renderSummaryMapSvg({
      title: '顶层 errors 超出可用分支数应报错',
      errors: [
        { number: 1, mistake: '错题 1' },
        { number: 2, mistake: '错题 2' },
      ],
      branches: [{ title: '唯一分支', rule: '规则' }],
    }),
    /Too many top-level errors/,
  );
  assert.match(overflowSvg, /class="card-detail" style="font-size:17px"/, '超长卡片明细应自适应降字号或双行折行防溢框');
});

test('阅读端内置试卷留白打印模式且宿主适配器已指向凉笙学习默认库', () => {
  const client = readText('lib', 'client.js');
  for (const token of ['sm-print-loose', '@media print', '试卷留白模式', '交互做题模式', 'smb-printbtn']) {
    assert.ok(client.includes(token), `lib/client.js 缺少打印模式标记：${token}`);
  }

  const adapter = readText('bin', 'antigravity', 'antigravity-interaction.mjs');
  assert.ok(adapter.includes('LIANGSHENG_STUDY_WORKSPACE'), 'Antigravity 交互脚本应优先识别 LIANGSHENG_STUDY_WORKSPACE');
  assert.ok(adapter.includes('~/StudyMate'), 'Antigravity 交互脚本应包含通用默认工作区 ~/StudyMate');

  const rules = readText('skills', 'platforms', 'antigravity', 'rules', 'AGENTS.md');
  assert.ok(rules.includes('开启凉笙学习'), 'Antigravity 规则文件应包含凉笙学习唤醒词');
  assert.ok(rules.includes('~/StudyMate'), 'Antigravity 规则文件应指引通用默认学习库 ~/StudyMate');
});

test('lab 自检失败传播与非编程断言边界回归（<x,y> 内积放行、多词必含词保空格）', (t) => {
  const sh = findPosixSh();

  // 1) 干净态.sh 失败或误返 0 时，自检.sh 不得吞掉失败返回 0（templates/lab 与 templates/lab-archetypes 双处）
  for (const relSkeleton of [path.join('templates', 'lab'), path.join('templates', 'lab-archetypes')]) {
    const dirA = tempDir(t, 'liangsheng-selfcheck-crash-');
    fs.cpSync(path.join(ROOT, relSkeleton), dirA, { recursive: true });
    fs.writeFileSync(path.join(dirA, '干净态.sh'), '#!/bin/sh\necho "clean broken" >&2\nexit 2\n', 'utf8');
    const crashRes = spawnSync(sh, ['自检.sh'], { cwd: dirA, encoding: 'utf8', windowsHide: true });
    assert.notEqual(crashRes.status, 0, `${relSkeleton}/自检.sh 不得吞掉 干净态.sh 的异常退出码`);

    const dirB = tempDir(t, 'liangsheng-selfcheck-zero-');
    fs.cpSync(path.join(ROOT, relSkeleton), dirB, { recursive: true });
    fs.writeFileSync(path.join(dirB, '干净态.sh'), '#!/bin/sh\nprintf "干净态退出码：0\\n"\nexit 0\n', 'utf8');
    const zeroRes = spawnSync(sh, ['自检.sh'], { cwd: dirB, encoding: 'utf8', windowsHide: true });
    assert.notEqual(zeroRes.status, 0, `${relSkeleton}/自检.sh 在干净态退出码为 0 时必须非零退出`);
  }

  // 2) 0001 / 0002 is_placeholder() 放行数学内积/序偶 <x,y>，同时继续拦截模板占位符
  const mathDir = tempDir(t, 'liangsheng-lab-innerprod-');
  fs.cpSync(path.join(ROOT, 'templates', 'lab-archetypes', '0001-数理备考示例'), mathDir, { recursive: true });
  fs.writeFileSync(
    path.join(mathDir, '作答', '步骤推导卡.md'),
    '关键填步：<x,y>\n最终答案：6\n',
    'utf8',
  );
  const innerProdPass = spawnSync(sh, ['check.sh'], { cwd: mathDir, encoding: 'utf8', windowsHide: true });
  assert.equal(innerProdPass.status, 0, `0001 独立数学内积 <x,y> 不应被误判为占位符：${innerProdPass.stdout}`);

  fs.writeFileSync(path.join(mathDir, '探针', '关键步核对.txt'), '<x,y>\n', 'utf8');
  fs.writeFileSync(path.join(mathDir, '作答', '步骤推导卡.md'), '关键填步：内积推导\n最终答案：<x,y>\n', 'utf8');
  const innerProdAnswerPass = spawnSync(sh, ['check.sh'], { cwd: mathDir, encoding: 'utf8', windowsHide: true });
  assert.equal(innerProdAnswerPass.status, 0, `0001 最终答案为独立内积 <x,y> 应同样放行：${innerProdAnswerPass.stdout}`);

  fs.writeFileSync(path.join(mathDir, '探针', '关键步核对.txt'), '6\n', 'utf8');
  fs.writeFileSync(
    path.join(mathDir, '作答', '步骤推导卡.md'),
    '关键填步：<核心公式>\n最终答案：6\n',
    'utf8',
  );
  const placeholderStillFails = spawnSync(sh, ['check.sh'], { cwd: mathDir, encoding: 'utf8', windowsHide: true });
  assert.notEqual(placeholderStillFails.status, 0, '0001 模板占位符 <核心公式> 仍必须拦截');

  // 3) 0002 必含词保留词间空格（如「必含词：外在 奖赏」）且独立 <u, v> 不误判占位符
  const humDir = tempDir(t, 'liangsheng-lab-multiword-');
  fs.cpSync(path.join(ROOT, 'templates', 'lab-archetypes', '0002-人文案例示例'), humDir, { recursive: true });
  fs.writeFileSync(path.join(humDir, '探针', '核心要点对照.txt'), '必含词：外在 奖赏\n', 'utf8');
  fs.writeFileSync(
    path.join(humDir, '作答', '案例拆解与费曼卡.md'),
    '核心论点：过度外在 奖赏会挤出内在动机\r\n正反对比依据：正面与反例对比\r\n费曼大白话输出：<u, v>\r\n自查盲点：仅看短期绩效\r\n',
    'utf8',
  );
  const multiWordPass = spawnSync(sh, ['check.sh'], { cwd: humDir, encoding: 'utf8', windowsHide: true });
  assert.equal(multiWordPass.status, 0, `0002 带空格必含词与 <u, v> 应通过：${multiWordPass.stdout}`);

  fs.writeFileSync(
    path.join(humDir, '作答', '案例拆解与费曼卡.md'),
    '核心论点：外在奖赏（无空格）\n正反对比依据：有对照\n费曼大白话输出：通俗说明\n自查盲点：适用条件\n',
    'utf8',
  );
  const missingSpaceFail = spawnSync(sh, ['check.sh'], { cwd: humDir, encoding: 'utf8', windowsHide: true });
  assert.notEqual(missingSpaceFail.status, 0, '0002 探针必含词含空格时不得被 tr -d [:space:] 吞掉空格');

  // 4) 0001 带撇号/下标/LaTeX 尖括号内积 <x', y'>, <f[0], g[0]>, <\alpha, \beta> + CRLF 放行
  fs.writeFileSync(path.join(mathDir, '探针', '关键步核对.txt'), "<x', y'>\r\n", 'utf8');
  fs.writeFileSync(path.join(mathDir, '作答', '步骤推导卡.md'), "关键填步：内积变换\r\n最终答案：<x', y'>\r\n", 'utf8');
  const primeTuplePass = spawnSync(sh, ['check.sh'], { cwd: mathDir, encoding: 'utf8', windowsHide: true });
  assert.equal(primeTuplePass.status, 0, `0001 带撇号内积 <x', y'> 应放行：${primeTuplePass.stdout}`);

  fs.writeFileSync(path.join(mathDir, '探针', '关键步核对.txt'), '<f[0], g[0]>\n', 'utf8');
  fs.writeFileSync(path.join(mathDir, '作答', '步骤推导卡.md'), '关键填步：<\\alpha, \\beta>\n最终答案：<f[0], g[0]>\n', 'utf8');
  const bracketTuplePass = spawnSync(sh, ['check.sh'], { cwd: mathDir, encoding: 'utf8', windowsHide: true });
  assert.equal(bracketTuplePass.status, 0, `0001 下标内积 <f[0], g[0]> 与 <\\alpha, \\beta> 应放行：${bracketTuplePass.stdout}`);

  // 5) 0002 以短横线开头的必含词（如「必含词：-flag 选项」）不触发 grep option parse error
  fs.writeFileSync(path.join(humDir, '探针', '核心要点对照.txt'), '必含词：-flag 选项\n', 'utf8');
  fs.writeFileSync(
    path.join(humDir, '作答', '案例拆解与费曼卡.md'),
    '核心论点：命令行必须传入 -flag 选项触发校验\n正反对比依据：不传参数则跳过\n费曼大白话输出：显式开关控制行为\n自查盲点：忽略默认值陷阱\n',
    'utf8',
  );
  const hyphenKwPass = spawnSync(sh, ['check.sh'], { cwd: humDir, encoding: 'utf8', windowsHide: true });
  assert.equal(hyphenKwPass.status, 0, `0002 短横线开头必含词「-flag 选项」应正常匹配通过：${hyphenKwPass.stdout}`);
});

test('多学科资料目录分层治理与阅读端分组渲染逻辑就位', () => {
  const scoutSkill = readText('skills', 'roles', 'resource-scout', 'SKILL.md');
  assert.ok(scoutSkill.includes('<subject_path>/reference/参考教材/'), 'resource-scout 应将本地教材默认落入 reference/参考教材/');
  assert.ok(scoutSkill.includes('(reference/参考教材/<文件名>.md)'), 'resource-scout 指针示例应指向 reference/参考教材/');

  const ownerDoc = readText('docs', '规范', '文件归属.md');
  for (const marker of ['reference/参考教材/*.md', 'reference/复盘导图/', 'reference/速查页/']) {
    assert.ok(ownerDoc.includes(marker), `文件归属.md 应记录分层路径：${marker}`);
  }

  const controllerSkill = readText('skills', 'liangsheng', 'liangsheng-learning', 'SKILL.md');
  for (const marker of ['多学科资料目录分层治理', 'reference/参考教材/', 'reference/复盘导图/', '课堂笔记/<subject_slug>/']) {
    assert.ok(controllerSkill.includes(marker), `liangsheng-learning/SKILL.md 应包含多学科分层规范：${marker}`);
  }

  const clientJs = readText('lib', 'client.js');
  for (const marker of ['.smb-refgroup', '.smb-refgroup__head', '核心台账', 'renderRefGroups']) {
    assert.ok(clientJs.includes(marker), `lib/client.js 应支持参考资料子目录分组折叠：${marker}`);
  }
});
