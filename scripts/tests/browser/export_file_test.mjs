/* 导出 · **在 `file://` 下打开导出的页面**（#82 验收第 1 条）
   ────────────────────────────────────────────────────────────────────────────────
   跑法：`node scripts/tests/browser/export_file_test.mjs`（或 `npm run test:browser`）。

   这一套与别的浏览器套件不同：**它不搭夹具页**。它先用真导出器导一份产物到临时目录，
   再用真 Chrome 打开 `file://<导出目录>/index.html`——断言的是学生拿到的那份东西本身：
   样式、公式、图片、题目**全部可用**，且控制台/页面错误/失败请求干净。

   三条前提，缺一条就**明确跳过**（退出码 3），不静默绿：
     · 机器上有 Chromium 系浏览器（`harness.mjs` 探测）；
     · 机器上有一份真 React（导出页跑的是阅读端本体，它是 React 组件；解析顺序见
       `lib/export/react.ts`）。找不到时给的是同一句可操作的话。

   `file://` 这条路径不是可选项：ADR-0005 明说「`file://` 打开仍然可用，但不再是主路径」，
   学生拿到的就是这个离线目录。
   ──────────────────────────────────────────────────────────────────────────────── */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { resolveReact, ReactMissingError } from '../../../lib/export/react.ts';
import { runExport } from '../../../lib/export/run.ts';
import { renderSummaryMapSvg } from '../../../lib/export/summary-map.ts';
import { openSession, finishSuite, skipSuite, probeHelp } from './harness.mjs';
import { addSecondSubject, writeExportWorkspace } from '../fixtures/export_workspace.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/* ── 前提一：真 React ──────────────────────────────────────────────────── */

let react;
try {
  react = resolveReact();
} catch (error) {
  if (error instanceof ReactMissingError) skipSuite('export-file', `${error.message}\n${probeHelp()}`);
  throw error;
}
console.log(`真 React：${react.version}（${react.source}）`);

/* ── 前提二：现造两份工作区并导出（跑完即弃）──────────────────────────────
   一份带数学式、一份一个数学式都没有（#96：非数学课 / 老课件的产物不该带 KaTeX 的
   JS / CSS / 字体，页面也不该为它发一条请求）。两份都在同一个临时根下，跑完一起删。 */

const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sm-export-file-'));
const workspace = path.join(root, '学习资料');
fs.mkdirSync(workspace, { recursive: true });
writeExportWorkspace(workspace);
addSecondSubject(workspace);
const outcome = await runExport({ workspace, react });
const entry = pathToFileURL(path.join(outcome.out, 'index.html')).href;
console.log(`导出：${outcome.out}（${outcome.files.length} 个文件，跑完删）`);
console.log(`打开：${entry}`);

const plainWorkspace = path.join(root, '无数学的资料');
fs.mkdirSync(plainWorkspace, { recursive: true });
writeExportWorkspace(plainWorkspace, { math: false });
const plainOutcome = await runExport({ workspace: plainWorkspace, react });
const plainEntry = pathToFileURL(path.join(plainOutcome.out, 'index.html')).href;
console.log(`导出（没有数学式）：${plainOutcome.out}（${plainOutcome.files.length} 个文件）`);
console.log(`打开：${plainEntry}`);

const fusionWorkspace = path.join(root, '融合打印预览');
const fusionLesson = [
  '---',
  'title: 函数与留白练习',
  'goal: 验证留白打印、防作弊、参考资料、CRLF 兼容与 SVG 导图内联预览。',
  '---',
  '',
  '## CRLF 列表与表格',
  '',
  '- 定义域条件：分母非零',
  '- 约分边界：保留剔除点',
  '',
  '1. 先判定分母约束',
  '2. 再完成分子因式分解',
  '',
  '| 性质 | 条件 |',
  '| --- | --- |',
  '| 分式约分 | $x \\neq 2$ |',
  '',
  '## 四步例题',
  '',
  '::: practice 改对 | 同构填步演示',
  '已知 $f(x)=x^2-4$，写出 $x\\neq 2$ 时的因式分解与约分过程。',
  ':::',
  '',
  `::: quiz 读懂 锚点：融合自测`,
  ':::',
  '',
].join('\r\n');
const fusionPool = JSON.stringify({
  融合自测: [
    {
      kind: '客观题',
      q: '下列哪一项是正确结论？',
      opts: ['结论 A', '结论 B', '结论 C'],
      ans: 0,
      why: '因为 $a^2+b^2=c^2$，选 A。',
    },
    {
      kind: '开放题',
      q: '请用一句话写明定义域限制条件。',
      answer: '分母非零且偶次根式被开方数非负。',
      criteria: '需写出分母非零与定义域边界。',
    },
  ],
}, null, 2);
const fusionBuilt = writeExportWorkspace(fusionWorkspace, {
  slug: 'fusion',
  nodes: [{ id: 'limits', title: '极限与留白' }],
  lesson: fusionLesson,
  pool: fusionPool,
  secondLesson: false,
});
fs.writeFileSync(
  path.join(fusionBuilt.subjectDir, 'reference', 'PLAN.md'),
  '# 7天备考计划\n\n| 天数 | 节点 |\n| --- | --- |\n| 第 1 天 | `limits` · $x \\neq 2$ |\n',
);
fs.writeFileSync(
  path.join(fusionBuilt.subjectDir, 'reference', '错题本.md'),
  '# 错题本\n\n<details>\n<summary>点击或打印后至文末核对：变式答案</summary>\n\n- 解析：注意分母非零。\n\n</details>\n\n- 复做：$\\square$ 独立全对\n',
);
fs.writeFileSync(
  path.join(fusionBuilt.subjectDir, 'reference', 'CRLF资料.md'),
  [
    '---',
    'title: CRLF 参考测试',
    '---',
    '',
    '- 条目甲',
    '- 条目乙',
    '',
    '1. 步骤一',
    '2. 步骤二',
    '',
    '| 栏目 | 内容 |',
    '| --- | --- |',
    '| 行一 | $\\alpha + \\beta$ |',
    '',
  ].join('\r\n'),
);
fs.writeFileSync(
  path.join(fusionBuilt.subjectDir, 'reference', '每日复盘导图.svg'),
  renderSummaryMapSvg({
    title: '融合复盘导图',
    core: '函数与极限',
    core_sub: '双分支验证',
    branches: [
      { category: '概念边界', title: '定义域先行', rule: '分母非零', check: '检查端点', check_fix: '补全开闭区间' },
      { category: '错因档案', title: '约分漏条件', rule: '保留 $x\\neq 2$', error: { number: 1, label: '高频错题', mistake: '直接代入未判分母', fix: '先约公因式' } },
    ],
  }),
);
const fusionOutcome = await runExport({ workspace: fusionWorkspace, react });
const fusionEntry = pathToFileURL(path.join(fusionOutcome.out, 'index.html')).href;

const refMathWorkspace = path.join(root, '仅参考资料含公式');
const refMathBuilt = writeExportWorkspace(refMathWorkspace, {
  slug: 'refonly',
  math: false,
  nodes: [{ id: 'intro', title: '无公式主课' }],
  lesson: '# 无公式主课\n\n本课正文没有任何数学公式标记。\n',
  pool: JSON.stringify({}, null, 2),
  secondLesson: false,
});
fs.writeFileSync(
  path.join(refMathBuilt.subjectDir, 'reference', 'ERROR_BOOK.md'),
  '# 错题复盘本\n\n- 第 1 轮复做：$\\square$ 尚未完成\n- 核心判据：$f(x) = x + 1$\n',
);
fs.writeFileSync(
  path.join(refMathBuilt.subjectDir, 'reference', 'CR_ONLY.md'),
  ['---', 'title: 纯 CR 行尾测试', '---', '', '- 条目一', '- 条目二', '', '1. 第一步', '2. 第二步', '', '| 字段 | 取值 |', '| --- | --- |', '| 公式 | $\\alpha + \\beta = 1$ |', ''].join('\r'),
);
const refMathOutcome = await runExport({ workspace: refMathWorkspace, react });
const refMathEntry = pathToFileURL(path.join(refMathOutcome.out, 'index.html')).href;

let failures = 0;
function check(label, ok, detail = '') {
  failures += ok ? 0 : 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok || !detail ? '' : `  — ${detail}`}`);
}

/* ── 前提三：真浏览器（找不到就跳过）──────────────────────────────────── */

const session = await openSession({ suite: 'export-file', width: 1400, height: 900 });
try {
  /* 主页：样式真的生效了（离线页没有宿主 token，靠阅读端自带的兜底值） */
  await session.scene('export-home', async (ctx) => {
    await ctx.navigate(entry, { settle: 1500 });
    const seen = await ctx.evaluate(`(() => {
      const root = document.querySelector('.smb-root');
      const courses = Array.from(document.querySelectorAll('[data-proto="nav-subject"]'));
      return {
        url: location.href,
        hasRoot: !!root,
        subjects: courses.length,
        names: courses.map((el) => el.textContent.trim().slice(0, 12)),
        background: root && getComputedStyle(root).backgroundColor,
        color: root && getComputedStyle(root).color,
        fontSize: root && getComputedStyle(root).fontSize,
        width: root && Math.round(root.getBoundingClientRect().width),
        scripts: Array.from(document.querySelectorAll('script[src]')).map((el) => el.getAttribute('src')),
        moduleScripts: document.querySelectorAll('script[type="module"]').length,
        bodyText: (document.body.textContent || '').slice(0, 200),
      };
    })()`);
    check('页面是从 file:// 打开的', String(seen.url).startsWith('file://'), String(seen.url));
    check('阅读端本体挂起来了（.smb-root 在）', seen.hasRoot, JSON.stringify(seen.bodyText));
    check('两门科目都列出来了', seen.subjects === 2, JSON.stringify(seen.names));
    check('样式生效：背景/文字/字号都是阅读端那套（离线兜底值）',
      seen.background === 'rgb(246, 247, 249)' && seen.color === 'rgb(27, 31, 39)' && seen.fontSize === '13px',
      JSON.stringify([seen.background, seen.color, seen.fontSize]));
    check('画布撑满视口（1400 宽）', Number(seen.width) >= 1300, String(seen.width));
    check('全部是 classic script（file:// 下 ES 模块加载不了）',
      seen.moduleScripts === 0 && seen.scripts.length === 9, JSON.stringify(seen.scripts));
    // #96 的携带那一侧：有数学式的产物里，引擎是静态 classic script，所以它**在首页就被取了**
    // （懒执行不等于懒请求——正是这条让无数学式的科目白白拖 272KB，也是本票要收掉的那笔账）。
    const asked = ctx.requests.map((request) => request.url);
    check('有数学式的产物带着公式引擎，首页就会取它（#96 的另一侧）',
      asked.some((url) => url.endsWith('vendor/katex.production.js')), JSON.stringify(asked));
    return { ...seen, requests: asked };
  });

  /* 科目页 → 课件页：公式、图片、代码块、题目 */
  await session.scene('export-lesson', async (ctx) => {
    await ctx.navigate(entry, { settle: 1500 });
    // 离线壳在 fetch 内直接应答，CDP 的网络日志看不到这些请求。
    await ctx.evaluate(`(() => {
      const fetchData = window.fetch.bind(window);
      window.readerCalls = [];
      window.fetch = (input, init) => {
        window.readerCalls.push({ url: String(input.url || input), method: init?.method || input.method || 'GET' });
        return fetchData(input, init);
      };
    })()`);
    await ctx.evaluate(`document.querySelectorAll('[data-proto="nav-subject"]')[0].click()`);
    await ctx.sleep(400);
    const refs = await ctx.evaluate(`(() => ({
      hint: document.querySelector('[data-proto="reference-readonly"]')?.textContent,
      readable: !!document.querySelector('.smb-refitem__open:not([disabled])'),
      writable: !!document.querySelector('.smb-addform') || /加一份|保存到 reference/.test(document.body.innerText),
    }))()`);
    check('已有资料可打开，离线只读提示指向 Antigravity 授课窗，隐藏添加入口',
      refs.readable && !refs.writable && /只读.*Antigravity.*授课窗/.test(refs.hint), JSON.stringify(refs));
    await ctx.evaluate(`document.querySelectorAll('[data-proto="open-node"]')[0].click()`);
    await ctx.sleep(600);
    // 右栏默认收起（规格 §4.1）：题目在右栏里，点开它才会渲染
    await ctx.evaluate(`document.querySelector('[data-proto="toggle-quiz"]').click()`);
    await ctx.sleep(400);
    const seen = await ctx.evaluate(`(() => {
      const math = document.querySelector('.smb-math-block');
      const inline = document.querySelector('.smb-math');
      const qtext = document.querySelector('.smb-q__text');
      const styled = getComputedStyle(document.querySelector('.smb-doc'));
      const texOf = (el) => (el ? (el.querySelector('annotation[encoding="application/x-tex"]') || {}).textContent : null);
      const img = document.querySelector('.smb-figure img');
      const code = document.querySelector('.smb-code code');
      const options = Array.from(document.querySelectorAll('[data-proto="option"]'));
      const groups = Array.from(document.querySelectorAll('.smb-agroup'));
      return {
        crumb: document.querySelector('.smb-crumb--current') && document.querySelector('.smb-crumb--current').textContent.trim(),
        // #91：块级公式必须**排出来**（.katex 在里面），不是把 TeX 原文露给学生。
        // 判据分三层：①容器里有没有 .katex；②TeX 是不是原样躺在里面当文本；③字体有没有真的加载。
        math: math && math.textContent.trim(),
        mathKatex: !!(math && math.querySelector('.katex')),
        // 「还是 TeX 原文」= 容器里根本没有 KaTeX 的输出（块级那份外面还包着一层 .katex-display）
        mathRaw: math ? !math.querySelector('.katex') : null,
        mathTex: texOf(math),
        inlineKatex: !!(inline && inline.querySelector('.katex')),
        inlineTex: texOf(inline),
        questionKatex: !!(qtext && qtext.querySelector('.katex')),
        questionTex: texOf(qtext),
        mathFont: document.fonts ? document.fonts.check('16px KaTeX_Main') : null,
        mathStylesheet: Array.from(document.styleSheets).some((sheet) => String(sheet.href || '').includes('katex.min.css')),
        docFamily: styled && styled.fontFamily,
        imgSrc: img && img.getAttribute('src'),
        imgLoaded: img ? (img.complete && img.naturalWidth > 0) : false,
        imgSize: img ? [img.naturalWidth, img.naturalHeight] : null,
        code: code && code.textContent.trim(),
        groups: groups.length,
        options: options.length,
        optionStates: options.map((el) => el.dataset.state),
        bodyText: (document.querySelector('.smb-doc') || document.body).textContent.slice(0, 160),
      };
    })()`);
    check('进了课件页（面包屑停在节点名上）', seen.crumb === '变量', String(seen.crumb));
    // #91 换掉了原来那条**假绿**断言：它断的是 TeX 原文在不在（`/E\s*=\s*mc/`），
    // 排版一行没做也照样过。现在断的是「真的排出来了」：
    //   ① 容器里是 KaTeX 的输出（.katex），不是一段原样躺着的文本；
    //   ② 那一段正是课件的块级公式（从 KaTeX 输出里的 annotation 读回 TeX）；
    //   ③ 排版用的字体真的加载了（离线产物带得走字体，不是「看起来像但字形是兜底」）。
    check('块级公式真的排出来了（.katex 在容器里，不是 TeX 原文）',
      seen.mathKatex && seen.mathRaw === false, JSON.stringify([seen.mathKatex, seen.mathRaw, seen.math]));
    check('排的就是正文那个块级公式', /E\s*=\s*mc/.test(String(seen.mathTex)), JSON.stringify(seen.mathTex));
    check('行内公式也排出来了', seen.inlineKatex && /a\^2\s*\+\s*b\^2/.test(String(seen.inlineTex)),
      JSON.stringify([seen.inlineKatex, seen.inlineTex]));
    check('题面里的公式同样排出来（题库字段走同一个排版器）',
      seen.questionKatex && /x/.test(String(seen.questionTex)), JSON.stringify([seen.questionKatex, seen.questionTex]));
    check('KaTeX 的字体在 file:// 下真的加载了', seen.mathFont === true, String(seen.mathFont));
    check('样式表随产物带上了（assets/katex/…）', seen.mathStylesheet === true, String(seen.mathStylesheet));
    check('配图是导出目录里的本地文件', seen.imgSrc === 'assets/demo/assets/img/pool/dot.png', String(seen.imgSrc));
    check('配图真的解码出来了（naturalWidth > 0）', seen.imgLoaded === true, JSON.stringify(seen.imgSize));
    check('代码块逐字保留', String(seen.code).includes("console.log('代码块里的内容也要能看')"), JSON.stringify(seen.code));
    check('题目与选项都在（锚点对上了题库）', seen.groups === 1 && seen.options === 3,
      `groups=${seen.groups} options=${seen.options}`);

    /* 作答：点一个选项 → 判分状态与解析出来（离线页面不落盘，只在当场回顾） */
    await ctx.evaluate(`document.querySelectorAll('[data-proto="option"]')[0].click()`);
    await ctx.sleep(300);
    const answered = await ctx.evaluate(`(() => {
      const options = Array.from(document.querySelectorAll('[data-proto="option"]'));
      const why = document.querySelector('.smb-why');
      return {
        hostButton: !!document.querySelector('[data-proto="lab-run-button"], [data-proto="toggle-ask"], [data-proto="tab-ask"]'),
        states: options.map((el) => el.dataset.state),
        why: why && why.textContent.trim(),
        right: why && why.dataset.right,
      };
    })()`);
    check('点下去就判分：选中的是 right、正确答案标出来',
      answered.states[0] === 'right' && answered.states[1] === null, JSON.stringify(answered.states));
    check('解析跟着出来', answered.right === 'true' && String(answered.why).includes('变量是名字'),
      JSON.stringify(answered));
    check('离线作答显示本页判分，不承诺写入', !answered.hostButton && /仅本页判分/.test(answered.why), JSON.stringify(answered));
    await ctx.evaluate(`document.querySelector('[data-proto="tab-ask-guide"]').click()`);
    await ctx.sleep(300);
    const guide = await ctx.evaluate(`(() => ({
      hint: document.querySelector('[data-proto="ask-guide"]')?.textContent,
      actions: ['toggle-ask', 'tab-ask', 'qa-chip', 'qa-new', 'qa-history', 'lab-run-button']
        .filter(name => document.querySelector('[data-proto="' + name + '"]')),
      calls: window.readerCalls,
    }))()`);
    check('离线提问指引指向学习窗口，不提供宿主写入按钮',
      /Antigravity.*学习窗口/.test(guide.hint) && !guide.actions.length, JSON.stringify(guide));
    check('正常离线阅读与判分不请求写入、会话、实验或任务接口',
      guide.calls.every(({ url, method }) => method === 'GET' && !/studymate\/(qa|lab-run|tasks|attempts)\b/.test(url)),
      JSON.stringify(guide.calls));
    await ctx.evaluate(`document.querySelector('[data-proto="tab-quiz"]').click()`);
    await ctx.sleep(300);
    check('回到题目后保留本次判分', await ctx.evaluate(`document.querySelector('.smb-why')?.dataset.right === 'true'`));
    // #96 的「数学课照旧」那一侧：资源按需取，而这里真的取到了（样式表 + 字体，全在产物里）
    const asked = ctx.requests.map((request) => request.url);
    check('公式资源是阅读端按需从产物里取的（样式表 + woff2 字体都在请求日志里）',
      asked.some((url) => url.endsWith('assets/katex/katex.min.css'))
      && asked.some((url) => /assets\/katex\/fonts\/.+\.woff2$/.test(url)), JSON.stringify(asked));
    return { ...seen, answered, requests: asked };
  });

  /* #96：没有数学式的产物 —— 产物里不该有 KaTeX 的引用，打开后一个公式资源的请求都不发 */
  await session.scene('export-no-math', async (ctx) => {
    await ctx.navigate(plainEntry, { settle: 1500 });
    const home = await ctx.evaluate(`(() => ({
      hasRoot: !!document.querySelector('.smb-root'),
      courses: document.querySelectorAll('[data-proto="nav-subject"]').length,
      scripts: Array.from(document.querySelectorAll('script[src]')).map((el) => el.getAttribute('src')),
      mathDecl: JSON.stringify(window.__STUDYMATE_MATH__ || null),
    }))()`);
    check('没带公式资源的页面照常起来（不是空白）', home.hasRoot === true && home.courses === 1,
      JSON.stringify(home));
    check('脚本表里没有公式引擎（那是一条静态 classic script，排了就会真去取 272KB）',
      home.scripts.length === 8 && !home.scripts.some((src) => /katex/i.test(src)),
      JSON.stringify(home.scripts));
    check('宿主声明里没有指着 KaTeX 的路径（两边都是空串 = 这次导出没带公式资源）',
      home.mathDecl === '{"css":"","js":""}', String(home.mathDecl));

    // 进课件页 → 打开题库：这一份内容里一个数学式都没有，整场不该有半条公式资源请求
    await ctx.evaluate(`document.querySelectorAll('[data-proto="nav-subject"]')[0].click()`);
    await ctx.sleep(400);
    await ctx.evaluate(`document.querySelectorAll('[data-proto="open-node"]')[0].click()`);
    await ctx.sleep(600);
    await ctx.evaluate(`document.querySelector('[data-proto="toggle-quiz"]').click()`);
    await ctx.sleep(500);
    const seen = await ctx.evaluate(`(() => ({
      docText: (document.querySelector('.smb-doc') || document.body).textContent.slice(0, 80),
      mathElements: document.querySelectorAll('.smb-math, .smb-math-block').length,
      questions: document.querySelectorAll('.smb-q').length,
      stylesheets: Array.from(document.styleSheets).map((sheet) => String(sheet.href || 'inline')),
    }))()`);
    const asked = ctx.requests.map((request) => request.url);
    check('课件页与题库都渲染出来了', Number(seen.questions) >= 1 && String(seen.docText).length > 0,
      JSON.stringify(seen));
    check('页面里一个数学元素都没有（这份内容本来就没有数学式）', seen.mathElements === 0,
      String(seen.mathElements));
    // 判据是 CDP 的请求日志（不是 performance entries：`file://` 下那份读数是空的，实测过）
    check('零请求：整场没有一条去取 KaTeX 的请求（JS / CSS / 字体）',
      asked.every((url) => !/katex/i.test(url)), JSON.stringify(asked));
    check('也没有把 KaTeX 的样式表插进来',
      seen.stylesheets.every((href) => !/katex/i.test(href)), JSON.stringify(seen.stylesheets));
    return { home, seen, requests: asked };
  });

  /* 写请求与推送：离线页面只读，且不去连那条不存在的推送流 */
  await session.scene('export-readonly', async (ctx) => {
    await ctx.navigate(entry, { settle: 1500 });
    const seen = await ctx.evaluate(`(async () => {
      const attempts = await fetch('/api/studymate/attempts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ subject: 'demo', node: 'var', stateKey: 'var|x|0', patch: { chosen: 0 } }),
      });
      const attemptsBody = await attempts.json();
      return {
        attemptsStatus: attempts.status,
        attemptsOk: attemptsBody.ok,
        attemptsCode: attemptsBody.error && attemptsBody.error.code,
        attemptsMessage: attemptsBody.error && attemptsBody.error.message,
        eventSource: typeof window.EventSource === 'function' ? window.EventSource.name : null,
        readyState: (new window.EventSource('/api/studymate/events')).readyState,
      };
    })()`);
    check('作答写请求明确回 403 并说清去哪写（离线页面不假装落盘）',
      seen.attemptsStatus === 403 && seen.attemptsOk === false && seen.attemptsCode === 'read-only'
        && /Antigravity/.test(String(seen.attemptsMessage)),
      JSON.stringify(seen));
    check('推送流用静默替身：不连 /api/studymate/events（file:// 下连不上，控制台会脏）',
      seen.eventSource === 'SilentEventSource' && seen.readyState === 0, JSON.stringify(seen));
    return seen;
  });

  /* 参考资料：离线页面里读得到（写要明确拒绝） */
  await session.scene('export-reference', async (ctx) => {
    await ctx.navigate(entry, { settle: 1500 });
    const seen = await ctx.evaluate(`(async () => {
      const response = await fetch('/api/studymate/reference?subject=demo&path=' + encodeURIComponent('notes.md'));
      const payload = await response.json();
      const write = await fetch('/api/studymate/reference', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ subject: 'demo', title: 'x', markdown: 'y' }),
      });
      const writePayload = await write.json();
      const missing = await fetch('/api/studymate/reference?subject=demo&path=' + encodeURIComponent('没有这份.md'));
      const missingBody = await missing.json();
      const library = await (await fetch('/api/studymate/library')).json();
      const denied = await fetch('/api/studymate/library', { method: 'POST' });
      const deniedBody = await denied.json();
      return {
        readOk: response.ok, text: (payload.text || '').slice(0, 20),
        writeStatus: write.status, writeOk: writePayload.ok,
        writeCode: writePayload.error && writePayload.error.code,
        writeMessage: writePayload.error && writePayload.error.message,
        missingStatus: missing.status, missingBody,
        deniedStatus: denied.status, deniedBody,
        librarySubjects: (library.subjects || []).map((subject) => subject.slug),
      };
    })()`);
    check('参考资料读得到（内联在 data.js 里）', seen.readOk && String(seen.text).includes('参考资料'),
      JSON.stringify(seen));
    check('写资料明确回 403 并说清去哪写',
      seen.writeStatus === 403 && seen.writeOk === false && seen.writeCode === 'read-only'
        && /Antigravity/.test(String(seen.writeMessage)),
      JSON.stringify(seen));
    check('没内联的资料回 404 和 not-found 错误信封',
      seen.missingStatus === 404 && seen.missingBody.ok === false
        && seen.missingBody.error?.code === 'not-found' && !!seen.missingBody.error.message, JSON.stringify(seen));
    check('library 非 GET 回 405 和 read-only 错误信封',
      seen.deniedStatus === 405 && seen.deniedBody.ok === false
        && seen.deniedBody.error?.code === 'read-only' && !!seen.deniedBody.error.message, JSON.stringify(seen));
    check('library 那条接口由页面就地作答', JSON.stringify(seen.librarySubjects) === JSON.stringify(['demo', 'extra']),
      JSON.stringify(seen.librarySubjects));
    return seen;
  });

  /* 凉笙学习融合项：SVG 导图内联预览、Markdown 参考资料解析渲染、窄窗/收起右栏下的试卷留白模式与打印防作弊 */
  await session.scene('export-liangsheng-print-and-preview', async (ctx) => {
    await ctx.navigate(fusionEntry, { settle: 1500 });
    await ctx.evaluate(`(() => {
      document.querySelector('[data-proto="nav-subject"]').click();
    })()`);
    await ctx.sleep(600);

    // 1) 点开每日复盘导图.svg，确认以内联 SVG 图片渲染而非纯文本或禁用
    await ctx.evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('.smb-refitem__open')).find((b) => /每日复盘导图/.test(b.textContent || ''));
      if (btn) btn.click();
    })()`);
    await ctx.sleep(500);
    const svgCheck = await ctx.evaluate(`(() => {
      const img = document.querySelector('.smb-reader__svg img');
      return img ? { src: img.getAttribute('src') || '', complete: img.complete, naturalWidth: img.naturalWidth } : null;
    })()`);
    check('.svg 导图可在 reference/ 中点击并在浏览器真实加载出画面',
      !!svgCheck && svgCheck.src.startsWith('data:image/svg+xml') && svgCheck.complete && svgCheck.naturalWidth >= 1000,
      JSON.stringify(svgCheck));

    await ctx.evaluate(`document.querySelector('.smb-reader__svg img').click()`);
    await ctx.sleep(250);
    check('灯箱打开后焦点在关闭按钮', await ctx.evaluate(`document.activeElement.matches('[data-proto="svg-close"]')`));
    await ctx.evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await ctx.sleep(250);
    check('Escape 关闭灯箱并还原预览图焦点', await ctx.evaluate(`!document.querySelector('.smb-svgmodal')
      && document.activeElement === document.querySelector('.smb-reader__svg img')`));

    // 2) 点开 PLAN.md 与 错题本.md，确认走 Markdown 解析排版（非 <pre> 纯文本，且含标题/表格/公式/折叠块转化）
    await ctx.evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('.smb-refitem__open')).find((b) => /PLAN/.test(b.textContent || ''));
      if (btn) btn.click();
    })()`);
    await ctx.sleep(400);
    const mdCheck = await ctx.evaluate(`(() => {
      const prose = document.querySelector('.smb-reader__prose');
      const rawPre = document.querySelector('.smb-reader__body');
      const heading = prose ? prose.querySelector('h1, h2') : null;
      return {
        hasProse: !!prose,
        hasTable: !!(prose && prose.querySelector('table')),
        hasHeading: !!heading,
        headingText: heading ? (heading.textContent || '').trim() : '',
        hasMath: !!(prose && prose.querySelector('.katex')),
        hasRawPre: !!rawPre,
      };
    })()`);
    await ctx.evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('.smb-refitem__open')).find((b) => /错题本/.test(b.textContent || ''));
      if (btn) btn.click();
    })()`);
    await ctx.sleep(400);
    const errBookState = await ctx.evaluate(`(() => {
      const prose = document.querySelector('.smb-reader__prose');
      const details = prose ? prose.querySelector('details.smb-details') : null;
      const summary = details ? details.querySelector('summary') : null;
      const text = prose ? (prose.textContent || '') : '';
      const startsCollapsed = details ? !details.open : false;
      if (summary) summary.click();
      const openedOnClick = details ? !!details.open : false;
      const toggleBtn = document.querySelector('[data-proto="print-loose-toggle"]');
      if (toggleBtn) toggleBtn.click();
      return {
        hasDetails: !!details,
        startsCollapsed,
        openedOnClick,
        hasSummaryText: !!(summary && /变式答案/.test(summary.textContent || '')),
        hasDetailsBodyList: !!(details && details.querySelector('.smb-details__body li')),
        noRawDetailsTag: !/<details|<summary>/i.test(text),
        hasAnswerText: text.includes('注意分母非零'),
        hasMathSquare: !!(prose && prose.querySelector('.katex')),
      };
    })()`);
    await ctx.sleep(200);
    const errBookPrint = await ctx.evaluate(`(() => {
      const body = document.querySelector('.smb-reader__prose .smb-details__body');
      const hiddenInPrintMode = body ? getComputedStyle(body).display === 'none' : false;
      const bodyLoose = document.body.classList.contains('sm-print-loose');
      const toggleBtn = document.querySelector('[data-proto="print-loose-toggle"]');
      if (toggleBtn) toggleBtn.click();
      return { bodyLoose, hiddenInPrintMode };
    })()`);
    await ctx.sleep(200);
    const errBookCheck = { ...errBookState, ...errBookPrint };
    check('.md 参考资料走块解析渲染出标题、表格、公式与折叠块（非裸 pre，且打印防剧透）',
      mdCheck.hasProse && mdCheck.hasTable && mdCheck.hasHeading
        && mdCheck.headingText.includes('7天备考计划') && mdCheck.hasMath && !mdCheck.hasRawPre
        && errBookCheck.hasDetails && errBookCheck.startsCollapsed && errBookCheck.openedOnClick
        && errBookCheck.bodyLoose && errBookCheck.hiddenInPrintMode && errBookCheck.hasSummaryText
        && errBookCheck.hasDetailsBodyList && errBookCheck.noRawDetailsTag
        && errBookCheck.hasAnswerText && errBookCheck.hasMathSquare,
      JSON.stringify({ mdCheck, errBookCheck }));

    // 3) 点开 CRLF资料.md 与 CRLF 课件节点，验证不崩溃（rootHtmlLen > 0）且表格与列表正常渲染
    await ctx.evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('.smb-refitem__open')).find((b) => /CRLF资料/.test(b.textContent || ''));
      if (btn) btn.click();
    })()`);
    await ctx.sleep(300);
    const crlfRefCheck = await ctx.evaluate(`(() => {
      const prose = document.querySelector('.smb-reader__prose');
      return {
        rootHtmlLen: (document.querySelector('.smb-root')?.innerHTML || '').length,
        hasTable: !!(prose && prose.querySelector('table')),
        hasUl: !!(prose && prose.querySelector('ul')),
        hasOl: !!(prose && prose.querySelector('ol')),
      };
    })()`);
    check('CRLF（\\r\\n）参考资料可解析渲染表格与有/无序列表且不白屏',
      crlfRefCheck.rootHtmlLen > 0 && crlfRefCheck.hasTable && crlfRefCheck.hasUl && crlfRefCheck.hasOl,
      JSON.stringify(crlfRefCheck));

    // 4) 进课件，故意先在右栏点选题目并展开开放题参考答案，制造「作答后切打印」防作弊压力场景
    await ctx.evaluate(`(() => {
      const card = document.querySelector('[data-proto="open-node"]');
      if (card) card.click();
    })()`);
    await ctx.sleep(600);
    const crlfLessonCheck = await ctx.evaluate(`(() => {
      const doc = document.querySelector('.smb-doc');
      return {
        rootHtmlLen: (document.querySelector('.smb-root')?.innerHTML || '').length,
        hasTable: !!(doc && doc.querySelector('table')),
        hasUl: !!(doc && doc.querySelector('ul')),
        hasOl: !!(doc && doc.querySelector('ol')),
        titleText: (document.querySelector('.smb-doc__head h1, .smb-doc h1')?.textContent || '').trim(),
        docText: (doc?.textContent || ''),
        leakedFm: /title:\s*函数与留白练习/.test(doc?.textContent || ''),
      };
    })()`);
    check('CRLF（\\r\\n）课件正文与 FrontMatter 渲染不崩溃且表格与有/无序列表完整呈现',
      crlfLessonCheck.rootHtmlLen > 0 && crlfLessonCheck.hasTable && crlfLessonCheck.hasUl && crlfLessonCheck.hasOl
        && crlfLessonCheck.titleText.includes('极限与留白')
        && crlfLessonCheck.docText.includes('定义域条件：分母非零')
        && crlfLessonCheck.docText.includes('先判定分母约束')
        && !crlfLessonCheck.leakedFm,
      JSON.stringify({ ...crlfLessonCheck, docText: crlfLessonCheck.docText.slice(0, 160) }));
    await ctx.evaluate(`(() => {
      const marker = document.querySelector('[data-proto="quiz-marker"]');
      if (marker) marker.click();
    })()`);
    await ctx.sleep(400);
    await ctx.evaluate(`(() => {
      const opt = document.querySelector('[data-proto="option"]');
      if (opt) opt.click();
      const revealBtn = Array.from(document.querySelectorAll('.smb-btn')).find((b) => /展开参考答案/.test(b.textContent || ''));
      if (revealBtn) revealBtn.click();
    })()`);
    await ctx.sleep(300);
    // 再收起右栏并缩窄到 700px 窄窗（最容易触发题目消失/抽屉隐藏的场景）
    await session.send('Emulation.setDeviceMetricsOverride', { width: 700, height: 800, deviceScaleFactor: 1, mobile: false });
    await ctx.evaluate(`(() => {
      const closeBtn = document.querySelector('[data-proto="pane-drawer-close"]');
      if (closeBtn) closeBtn.click();
      const toggleBtn = document.querySelector('[data-proto="print-loose-toggle"]');
      if (toggleBtn) toggleBtn.click();
    })()`);
    await ctx.sleep(400);

    const looseMetrics = await ctx.evaluate(`(() => {
      const hiddenAll = (sel) => Array.from(document.querySelectorAll(sel)).every((el) => getComputedStyle(el).display === 'none');
      const ws = document.querySelector('[data-proto="print-worksheet"]');
      const ak = document.querySelector('[data-proto="print-answerkey"]');
      const wsQuestions = Array.from(document.querySelectorAll('[data-proto="ws-question"]'));
      const wsTextareas = ws ? ws.querySelectorAll('.smb-ta').length : -1;
      const practice = document.querySelector('.smb-practice');
      const practiceAfter = practice ? getComputedStyle(practice, '::after').content : '';
      const optWithStateInWs = ws ? ws.querySelectorAll('.smb-opt[data-state]').length : -1;
      return {
        bodyLoose: document.body.classList.contains('sm-print-loose'),
        btnText: (document.querySelector('[data-proto="print-loose-toggle"]')?.textContent || '').trim(),
        wsHeight: ws ? Math.round(ws.getBoundingClientRect().height) : 0,
        wsQuestions: wsQuestions.length,
        wsTextareas,
        optWithStateInWs,
        akText: ak ? (ak.textContent || '').trim() : '',
        whyHidden: hiddenAll('.smb-why'),
        refHidden: hiddenAll('.smb-ref'),
        reviewHidden: hiddenAll('.smb-review'),
        taHidden: hiddenAll('.smb-ta'),
        rightHidden: hiddenAll('.smb-right, .smb-drawer'),
        practiceAfter,
      };
    })()`);
    check('窄窗收起右栏切入试卷留白模式：题目卷与文末答案区完整出现，且无双重框与泄露',
      looseMetrics.bodyLoose
        && looseMetrics.btnText.includes('交互做题模式')
        && looseMetrics.wsHeight > 120
        && looseMetrics.wsQuestions === 2
        && looseMetrics.wsTextareas === 0
        && looseMetrics.optWithStateInWs === 0
        && looseMetrics.whyHidden
        && looseMetrics.refHidden
        && looseMetrics.reviewHidden
        && looseMetrics.taHidden
        && looseMetrics.rightHidden
        && /手写练习/.test(looseMetrics.practiceAfter)
        && looseMetrics.akText.includes('Q1')
        && looseMetrics.akText.includes('Q2')
        && looseMetrics.akText.includes('分母非零'),
      JSON.stringify(looseMetrics));

    // 5) 切入浏览器 print 媒体仿真（含深色模式），确认打印态下题目卷与文末答案区不被隐藏且外层 body / .smb-root 还原白底黑字
    await ctx.evaluate(`(() => { document.body.setAttribute('data-ds-dark-theme', '1'); })()`);
    await session.send('Emulation.setEmulatedMedia', { media: 'print' });
    await ctx.sleep(200);
    const printMediaMetrics = await ctx.evaluate(`(() => {
      const ws = document.querySelector('[data-proto="print-worksheet"]');
      const ak = document.querySelector('[data-proto="print-answerkey"]');
      const drawer = document.querySelector('.smb-drawer');
      const rootEl = document.querySelector('.smb-root');
      return {
        wsDisplay: ws ? getComputedStyle(ws).display : 'missing',
        akDisplay: ak ? getComputedStyle(ak).display : 'missing',
        drawerDisplay: drawer ? getComputedStyle(drawer).display : 'absent',
        bodyBg: getComputedStyle(document.body).backgroundColor,
        rootBg: rootEl ? getComputedStyle(rootEl).backgroundColor : 'missing',
        rootColor: rootEl ? getComputedStyle(rootEl).color : 'missing',
      };
    })()`);
    check('@media print 仿真（含深色模式）下：试卷与文末答案区保持可见、抽屉隐藏且还原纸白底色',
      printMediaMetrics.wsDisplay !== 'none'
        && printMediaMetrics.wsDisplay !== 'missing'
        && printMediaMetrics.akDisplay !== 'none'
        && printMediaMetrics.akDisplay !== 'missing'
        && ['none', 'absent'].includes(printMediaMetrics.drawerDisplay)
        && printMediaMetrics.bodyBg === 'rgb(255, 255, 255)'
        && printMediaMetrics.rootBg === 'rgb(255, 255, 255)'
        && printMediaMetrics.rootColor !== 'rgb(255, 255, 255)',
      JSON.stringify(printMediaMetrics));

    await ctx.evaluate(`(() => { document.body.removeAttribute('data-ds-dark-theme'); })()`);
    await session.send('Emulation.setEmulatedMedia', { media: '' });
    await session.send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
    return { svgCheck, mdCheck, crlfRefCheck, crlfLessonCheck, looseMetrics, printMediaMetrics };
  });

  /* 复盘 SVG 导图真实浏览器 getBBox() 零重叠回归检测（常规 6 分支样例 + 多行折行压力样例） */
  await session.scene('summary-map-bbox', async (ctx) => {
    const sampleSvg = renderSummaryMapSvg(JSON.parse(fs.readFileSync(
      path.resolve(HERE, '../../good-learning/summary-map.json'),
      'utf8',
    )));
    const stressSvg = renderSummaryMapSvg({
      title: '线性系统与连续时间傅里叶变换高频易错点与二轮压轴重构总览图（gyqp 超长标题防溢框测试）',
      subtitle: '副标题：检查 eyebrow / main-title / subtitle 垂直间距零重叠 · pqgy 基线校验',
      status: '倒计时 7 天 · 一轮闭环已完成',
      core_title: '傅里叶卷积与 Parseval 能量定理与双行自适应 gyqp 测试',
      core_sub: '时域卷积对应频域直接相乘 · 能量守恒系数防漏 pq',
      core_foot: '注脚行：与 workload 行垂直间距检查',
      footer: '下一步：独立完成三道同构变式题并核对 ROC 交集（gyqp 底部防越界检查）',
      branches: [
        {
          category: '高频计算陷阱',
          title: '因果稳定系统的系统函数收敛域 ROC 判定 pqgy',
          rule: '因果系统收敛域必在最右极点右侧；稳定系统收敛域必须包含虚轴 jω',
          detail: '当存在右半平面极点时因果性与稳定性不可兼得，必须结合题干判定双边信号还是单边因果信号，严禁只看极点左半平面就直接断定系统稳定',
          error: { number: 1, label: '高危高频错因卡', mistake: '只看极点在左半平面就直接断定稳定，忽略题目给定了左边信号导致丢分', fix: '审题先圈出信号时间支集（因果/反因果/双边），再画收敛域并与虚轴求交集' },
        },
        {
          category: '概念边界',
          title: '定义域与单值对应条件 pqgy',
          rule: '分母非零与偶次根式非负同步检验',
          detail: '复合函数求定义域需先内后外再取交集，避免约分后遗漏被消去零点的间断点限制要求',
          check: '端点开闭与间断点补齐核对',
          check_fix: '最后反代验证定义域端点值',
        },
        {
          category: '积分变换',
          title: '傅里叶逆变换积分系数与奇偶对称性 pg',
          rule: '正反变换 1/(2π) 系数必须与角频率 ω 定义严格配套使用',
          detail: '涉及对称性公式变换时符号易反转，特别当原函数为奇函数或含阶跃直流分量时需拆奇偶分别积分并核对冲激系数',
          error: { number: 2, label: '符号系数遗漏', mistake: '直接背 1/(2π) 忘记角频率 ω 与频率 f 互换时的缩放因子', fix: '推导起步先写出变换积分定义式并带入脉冲 δ(t) 快速验算常数项' },
        },
        {
          category: '抽样定理',
          title: '奈奎斯特抽样频率与频谱混叠边界 gy',
          rule: '实际抽样频率 ω_s 必须严格大于最高角频率 2ω_m 才不发生混叠',
          detail: '当信号先经过乘积调制或平方非线性环节再抽样时，带宽会倍增至二倍甚至更高，必须在非线性运算之后重新测定最高频',
          check: '乘积调制与微分环节后的最高带宽重测',
          check_fix: '画频谱搬移图标记 ±ω_m 顶点',
        },
        {
          category: '离散系统',
          title: 'Z 变换初始值定理与终值定理前提 pqy',
          rule: '终值定理要求 (z-1)X(z) 的全部极点严格落在单位圆内部',
          detail: '若极点在单位圆上除 z=1 外还有共轭极点产生等幅振荡，套用终值定理极限不存在且会得出错误稳态数值',
          error: { number: 3, label: '滥用终值定理', mistake: '未检查极点分布就直接代 z=1 导致震荡系统算出假稳态值', fix: '代公式前先列分母全部极点并验证模长严格小于 1' },
        },
        {
          category: '状态空间',
          title: '能控性与能观性对偶判断与秩判据 gqp',
          rule: '连续线性定常系统矩阵 [B AB ... A^{n-1}B] 满秩等价于完全能控',
          detail: '经由传函零极点对消会破坏系统能控或能观性，高阶系统先做最小实现分解再判断稳定性与能控能观标准型',
          check: '约当块同特征值对应输入行线性无关检查',
          check_fix: '必要时回代 PBH 秩判据复核特征向量正交性',
        },
      ],
    });
    await ctx.navigate(fusionEntry, { settle: 1000 });
    const bboxResults = await ctx.evaluate(`((svgs) => {
      const results = [];
      for (const item of svgs) {
        const host = document.createElement('div');
        host.style.position = 'fixed';
        host.style.left = '0';
        host.style.top = '0';
        host.style.visibility = 'hidden';
        host.innerHTML = item.svg;
        document.body.appendChild(host);
        const svgEl = host.querySelector('svg');
        const vb = (svgEl?.getAttribute('viewBox') || '0 0 2048 1180').trim().split(/\s+/).map(Number);
        const [vx, vy, vw, vh] = vb.length === 4 ? vb : [0, 0, 2048, 1180];
        const texts = Array.from(host.querySelectorAll('svg text')).filter((el) => (el.textContent || '').trim().length > 0);
        const boxes = texts.map((el) => {
          const b = el.getBBox();
          return {
            cls: el.getAttribute('class') || '',
            txt: (el.textContent || '').trim().slice(0, 18),
            x1: b.x,
            y1: b.y,
            x2: b.x + b.width,
            y2: b.y + b.height,
          };
        });
        const collisions = [];
        for (let i = 0; i < boxes.length; i++) {
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i];
            const b = boxes[j];
            const ox = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
            const oy = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
            if (ox > 0.2 && oy > 0.2) {
              collisions.push({
                a: a.cls + ':' + a.txt,
                b: b.cls + ':' + b.txt,
                ox: Math.round(ox * 10) / 10,
                oy: Math.round(oy * 10) / 10,
              });
            }
          }
        }
        const oob = boxes
          .filter((b) => b.x1 < vx - 1 || b.y1 < vy - 1 || b.x2 > vx + vw + 1 || b.y2 > vy + vh + 1)
          .map((b) => ({ txt: b.txt, x1: Math.round(b.x1), y1: Math.round(b.y1), x2: Math.round(b.x2), y2: Math.round(b.y2) }));
        host.remove();
        results.push({ name: item.name, textCount: boxes.length, textCollisions: collisions.length, oobCount: oob.length, collisions, oob });
      }
      return results;
    })(${JSON.stringify([{ name: 'canonical', svg: sampleSvg }, { name: 'stress', svg: stressSvg }])})`);

    for (const res of bboxResults) {
      check(`复盘 SVG 导图（${res.name}）浏览器 getBBox() 文本包围盒零重叠且不越界`,
        res.textCount > 0 && res.textCollisions === 0 && res.oobCount === 0
          && (res.name !== 'stress' || res.textCount >= 60),
        JSON.stringify(res));
    }
    return bboxResults;
  });

  /* P0/P1 真实浏览器闭环：仅 reference/*.md 含公式时也注入并渲染 KaTeX，且纯 CR (\r) 参考资料不白屏 */
  await session.scene('ref-only-katex-and-cr', async (ctx) => {
    await ctx.navigate(refMathEntry, { settle: 1500 });
    const homeInfo = await ctx.evaluate(`(() => ({
      scripts: Array.from(document.querySelectorAll('script[src]')).map((el) => el.getAttribute('src')),
      mathDecl: window.__STUDYMATE_MATH__ || null,
    }))()`);
    await ctx.evaluate(`document.querySelector('[data-proto="nav-subject"]').click()`);
    await ctx.sleep(400);

    await ctx.evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('.smb-refitem__open')).find((b) => /ERROR_BOOK/.test(b.textContent || ''));
      if (btn) btn.click();
    })()`);
    await ctx.sleep(500);
    const errBookMath = await ctx.evaluate(`(() => {
      const prose = document.querySelector('.smb-reader__prose');
      return {
        katexCount: prose ? prose.querySelectorAll('.katex').length : 0,
        text: (prose?.textContent || '').slice(0, 120),
      };
    })()`);

    await ctx.evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('.smb-refitem__open')).find((b) => /CR_ONLY/.test(b.textContent || ''));
      if (btn) btn.click();
    })()`);
    await ctx.sleep(400);
    const crOnlyCheck = await ctx.evaluate(`(() => {
      const prose = document.querySelector('.smb-reader__prose');
      return {
        rootHtmlLen: (document.querySelector('.smb-root')?.innerHTML || '').length,
        hasUl: !!(prose && prose.querySelector('ul')),
        hasOl: !!(prose && prose.querySelector('ol')),
        hasTable: !!(prose && prose.querySelector('table')),
        katexCount: prose ? prose.querySelectorAll('.katex').length : 0,
        leakedFm: /纯 CR 行尾测试/.test(prose?.textContent || ''),
      };
    })()`);

    check('仅 reference/*.md 含公式时自动携带 KaTeX 并在浏览器渲染出公式',
      homeInfo.scripts.some((s) => /katex\.production\.js/.test(s))
        && Boolean(homeInfo.mathDecl && homeInfo.mathDecl.css === 'assets/katex/katex.min.css')
        && errBookMath.katexCount >= 2,
      JSON.stringify({ homeInfo, errBookMath }));
    check('纯 CR (\\r) reference/*.md 在浏览器正确解析 frontmatter、列表、表格与公式',
      crOnlyCheck.rootHtmlLen > 0 && crOnlyCheck.hasUl && crOnlyCheck.hasOl
        && crOnlyCheck.hasTable && crOnlyCheck.katexCount >= 1 && !crOnlyCheck.leakedFm,
      JSON.stringify(crOnlyCheck));
    return { homeInfo, errBookMath, crOnlyCheck };
  });
} finally {
  const problems = await session.finish(path.join(process.cwd(), '.shots', 'export-file'));
  await session.close();
  fs.rmSync(root, { recursive: true, force: true });
  if (failures || problems) {
    console.error(`\nexport-file：${failures} 条断言失败，${problems} 个场景有控制台/页面/请求问题`);
    process.exit(1);
  }
  console.log('export-file：通过（导出的页面在 file:// 下样式、公式、图片、题目全部可用）');
}
