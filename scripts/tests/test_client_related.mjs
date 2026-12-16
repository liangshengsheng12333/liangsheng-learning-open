/* 「相关课件」（`::: related`）的链接该往哪去（#202）· 判据 + 渲染出来的元素形状
   ────────────────────────────────────────────────────────────────────────────────
   病根：阅读端把课件正文里的 `[文字](目标)` **一律**按外链渲染（新窗口打开），而 `related`
   的条目本来就写成 `- [标题](链接)`，格式规范 §4 给的例子还是**相对路径**（形如
   `0004-cpp.float`）——学生点下去是死页。维护者拍板的方向：只让 `related` 这一种跳转生效
   （正文里的普通链接照旧不管，那里本来也不该出现仓库内路径）。

   三件事要在这条套件里钉住（真浏览器里点一下那一条在 browser/related_links_test.mjs）：
     1. **判据**：什么算「本科目里的另一课」。外链与页内锚点保持原样（一个字不改），
        `<序号>-<节点id>` 的三种写法（裸的 / 带 `lessons/` 前缀 / 带 `.md`）都认，
        其余一律不认。
     2. **比不中不画成链接**：序号或节点 id 对不上、那一课还没有课件正文、跨科目——
        一律留纯文字。渲染成 `<a>` 就是一个点了没反应的新窗口，比不能点更坏。
     3. **站内那一支不开新窗口**：它是 `<button data-node>`（点了走既有的 `openLesson`），
        没有 `href`、没有 `target="_blank"`；外链那一支仍然是 `target="_blank"` 的 `<a>`。

   怎么拿到工厂里的东西：`lib/client.js` 零构建、没有 export，判据与渲染函数都活在工厂闭包里
   ——走 `fixtures/client_harness.mjs` 那条共用的内部件钩子（与 test_client_lab_run.mjs 同一套口径）。
   数据现造现弃。 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { clientInternals, findByProp, viewText, resetHookState, drainEffects } from './fixtures/client_harness.mjs';

const {
  relatedTarget, relatedIsExternal, isSafeHref, inlineNodes,
  Block, Blocks, SvgFrame, sanitizeInlineSvg, parseLesson, parseReferenceMarkdown,
} = clientInternals();

/* ── 判据 ──────────────────────────────────────────────────────────────── */

/** 一份大纲：0004 与 0012 有课件正文，0005 只有节点、课件还没写。 */
const NODES = [
  { id: 'cpp.float', number: '0004', title: '浮点与精度', lesson_md: '---\ntitle: 浮点\n---\n\n正文\n' },
  { id: 'cpp.int', number: '0005', title: '整数', lesson_md: '' },
  { id: 'cpp.pointer', number: '12', title: '指针', lesson_md: '# 指针\n' },
];

const target = (href, nodes = NODES) => ({ ...relatedTarget(href, nodes) });

test('外链与页内锚点保持外链行为：一个字不改', () => {
  for (const href of [
    'https://oi-wiki.org/lang/branch/',
    'http://example.com/x',
    'mailto:someone@example.com',
    '#小结',
    'https://cdn.example.com/a.png',
  ]) {
    assert.deepEqual(target(href), { kind: 'external' }, `${href} 应当按外链处理`);
    assert.equal(relatedIsExternal(href), true, `${href} 应当被判成外链`);
  }
});

test('本科目里的另一课：三种写法都认（序号补不补零都算同一课）', () => {
  for (const href of [
    '0004-cpp.float',            // 规范 §4 例子里的裸写法
    '0004-cpp.float.md',         // 带后缀
    'lessons/0004-cpp.float',    // 带 lessons/ 前缀
    'lessons/0004-cpp.float.md', // 两个都带
    './0004-cpp.float',          // `./` 这种手滑
    '4-cpp.float',               // 文件没补零：还是那一课
  ]) {
    assert.deepEqual(target(href), { kind: 'lesson', id: 'cpp.float' }, `${href} 应当认成 cpp.float 那一课`);
    assert.equal(relatedIsExternal(href), false, `${href} 不是外链`);
  }
  // 两位数序号、`.md` 大小写各一遍：判据不靠固定宽度
  assert.deepEqual(target('12-cpp.pointer'), { kind: 'lesson', id: 'cpp.pointer' });
  assert.deepEqual(target('0004-cpp.float.MD'), { kind: 'lesson', id: 'cpp.float' });
});

test('比不中就落到 missing（渲染成纯文字，不是死链）', () => {
  for (const href of [
    '0009-cpp.float',            // 序号对不上：大纲里 0004 才是浮点
    '0004-cpp.pointer',          // 序号与 id 拼错了
    '0004-nope',                 // 这一科目没有这个节点
    '0005-cpp.int',              // 节点在，但课件正文还没写（点进去只有一句「还没有课件内容文件」）
    '0004-cpp.float/extra',      // 比「一课的写法」更深一层
    '0004-cpp.float.md#小结',    // 课内锚点不是这里认的写法
    'notes/0004-cpp.float',      // 只认 lessons/，别的目录不算
    'README.md',                 // 普通文件名
    '',                          // 空目标
  ]) {
    assert.deepEqual(target(href), { kind: 'missing' }, `${href} 不该被认成能点的一课`);
  }
});

test('跨科目也落在 missing：本科目的大纲里没有它', () => {
  assert.deepEqual(target('0004-other.subject'), { kind: 'missing' });
  assert.deepEqual(target('0004-cpp.float', []), { kind: 'missing' }, '大纲是空的就没有一课比得中');
  assert.deepEqual(target('0004-cpp.float', null), { kind: 'missing' }, '没有大纲也不能抛');
});

/* ── 渲染出来的元素形状 ─────────────────────────────────────────────────── */

/** 树里所有 `type === tag` 的元素（桩的 createElement 把子元素放在 `children`，也认 props.children）。 */
function elements(node, tag, found = [], seen = new Set()) {
  if (node === null || node === undefined || typeof node !== 'object') return found;
  if (Array.isArray(node)) {
    for (const item of node) elements(item, tag, found, seen);
    return found;
  }
  if (seen.has(node)) return found;
  seen.add(node);
  if (node.type === tag) found.push(node);
  if ('children' in node) elements(node.children, tag, found, seen);
  if (node.props && node.props.children !== undefined) elements(node.props.children, tag, found, seen);
  return found;
}

/** 一份四条的 `related`：站内一课 / 外链 / 写错的相对路径 / 没有链接的条目。 */
const BLOCK = {
  type: 'related',
  items: [
    { text: '上节课：浮点与精度', href: 'lessons/0004-cpp.float', note: '' },
    { text: 'OI Wiki · 分支', href: 'https://oi-wiki.org/lang/branch/', note: '' },
    { text: '写错的那一条', href: '0009-cpp.float', note: '' },
    { text: '没有链接的条目', href: '', note: '' },
  ],
};

const ctxWith = (open) => ({
  subject: { slug: 'demo', name: '演示科目', nodes: NODES },
  node: NODES[0],
  renderAnchor: null,
  openLesson: open,
});

test('站内那一课渲染成按钮：没有 href / target，点了走 openLesson 且只走一次', () => {
  const opened = [];
  const tree = Block({ block: BLOCK, ctx: ctxWith((id) => opened.push(id)) });

  const buttons = elements(tree, 'button');
  assert.equal(buttons.length, 1, '四条里只有一条是站内的一课：按钮也应当只有一颗');
  const [button] = buttons;
  assert.equal(button.props.type, 'button');
  assert.equal(button.props['data-node'], 'cpp.float', '按钮要指到那一课的节点 id');
  assert.equal(button.props.href, undefined, '站内跳转不该带 href（它没有被打开的地址）');
  assert.equal(button.props.target, undefined, '站内跳转不许开新窗口');
  assert.equal(button.props.className, 'smb-related__link', '观感靠这个类名，别让它悄悄消失');
  assert.match(String(button.props.className), /smb-related__link/);

  assert.deepEqual(opened, [], '渲染这一步不许自己打开课——只有点了才跳');
  button.props.onClick();
  assert.deepEqual(opened, ['cpp.float']);
});

test('外链那条照旧：target="_blank" + rel="noreferrer" 的 <a>', () => {
  const tree = Block({ block: BLOCK, ctx: ctxWith(() => {}) });
  const anchors = elements(tree, 'a');
  assert.equal(anchors.length, 1, '四条里只有一条是外链：<a> 也应当只有一个');
  const [anchor] = anchors;
  assert.equal(anchor.props.href, 'https://oi-wiki.org/lang/branch/');
  assert.equal(anchor.props.target, '_blank', '外链照旧开新窗口（这条不是这张票要改的）');
  assert.equal(anchor.props.rel, 'noreferrer');
});

test('比不中与没有链接的条目：一句话都不少，但都不是链接', () => {
  const tree = Block({ block: BLOCK, ctx: ctxWith(() => {}) });
  const text = viewText(tree).replace(/\s+/g, ' ');
  for (const label of ['上节课：浮点与精度', 'OI Wiki · 分支', '写错的那一条', '没有链接的条目']) {
    assert.ok(text.includes(label), `「${label}」应当还在页面上：${text}`);
  }
  // 写错的那一条与没有链接的那一条：不属于任何 <a> / <button>（树里只有上面那两颗）
  assert.equal(elements(tree, 'button').length, 1);
  assert.equal(elements(tree, 'a').length, 1);
  assert.equal(findByProp(tree, 'href', '0009-cpp.float').length, 0, '写错的相对路径不许渲染成链接');
});

test('拿不到 openLesson 时站内那一课退成纯文字（不能开就别画成链接）', () => {
  for (const ctx of [{}, { subject: { slug: 'demo', nodes: NODES } }]) {
    const tree = Block({ block: BLOCK, ctx });
    assert.equal(elements(tree, 'button').length, 0, '没有打开路径就一颗按钮都不该有');
    assert.equal(elements(tree, 'a').length, 1, '外链不受影响');
    assert.ok(viewText(tree).includes('上节课：浮点与精度'), '文字还在，只是不能点');
  }
});

/* ── 安全回归：链接协议白名单 + SvgFrame / sanitizeInlineSvg XSS 拦截 ───── */

test('链接协议白名单：放行 http/https/mailto/# 与本地相对路径，拒绝协议相对地址、.. 路径穿越和危险协议', () => {
  for (const ok of [
    'https://example.com/a',
    'http://example.com',
    'mailto:user@example.com',
    '#section-1',
    '#anchor', './local.png', 'assets/local.png', 'assets/fig..1.png', 'notes.md#sec',
  ]) {
    assert.equal(isSafeHref(ok), true, `${ok} 应被放行`);
  }
  for (const bad of [
    '//cdn.example.com/x.png', '///host/x', '/\\host/x', '\\\\host\\x', 'C:/local.png',
    '../notes.md', 'a/../notes.md', '..', 'a/b/..', '../notes.md#sec',
    '%2e%2e/notes.md', 'a/%2e%2e/notes.md', '.%2e/notes.md', 'a%2f..%2fb',
    'javascript:alert(1)',
    '  JaVaScRiPt:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    '',
  ]) {
    assert.equal(isSafeHref(bad), false, `${bad} 必须被拦截`);
    assert.equal(relatedIsExternal(bad), false, `${bad} 不得判为外链`);
    assert.deepEqual(target(bad), { kind: 'missing' }, `${bad} 在 related 中必须降级 missing`);
  }
});

test('inlineNodes / related / resources 对危险协议降级为纯文本 <span>', () => {
  const inline = inlineNodes('看 [正常](https://example.com) 与 [坏1](javascript:alert(1)) 与 [坏2](data:text/html,hi)', 'sec');
  const inlineAnchors = elements(inline, 'a');
  assert.equal(inlineAnchors.length, 1);
  assert.equal(inlineAnchors[0].props.href, 'https://example.com');
  assert.ok(viewText(inline).includes('坏1') && viewText(inline).includes('坏2'), '降级后文案应保留');

  const badRelated = Block({
    block: {
      type: 'related',
      items: [
        { text: '脚本链接', href: 'javascript:alert(1)', note: '' },
        { text: '数据链接', href: 'data:text/html,<svg onload=alert(1)>', note: '' },
      ],
    },
    ctx: ctxWith(() => {}),
  });
  assert.equal(elements(badRelated, 'a').length, 0);
  assert.equal(elements(badRelated, 'button').length, 0);
  assert.ok(viewText(badRelated).includes('脚本链接') && viewText(badRelated).includes('数据链接'));

  const badResources = Block({
    block: {
      type: 'resources',
      items: [
        { text: '安全资料', href: 'https://example.com/doc', note: '官方' },
        { text: '恶意资料', href: 'javascript:alert(2)', note: '应降级' },
        { text: '恶意数据', href: 'vbscript:msgbox(1)', note: '' },
      ],
    },
    ctx: ctxWith(() => {}),
  });
  const resAnchors = elements(badResources, 'a');
  assert.equal(resAnchors.length, 1);
  assert.equal(resAnchors[0].props.href, 'https://example.com/doc');
  assert.ok(viewText(badResources).includes('恶意资料') && viewText(badResources).includes('应降级'));
});

/** 最小 XML/SVG DOM 桩：用于在无浏览器 Node 环境实测 sanitizeInlineSvg 的白名单与属性剥离。 */
function installMiniSvgDom() {
  const prevParser = globalThis.DOMParser;
  const prevSer = globalThis.XMLSerializer;

  class MiniEl {
    constructor(name, attrs = [], inheritedNs = null) {
      this.nodeType = 1;
      this.nodeName = name;
      this.localName = name.includes(':') ? name.split(':').pop() : name;
      const xmlnsAttr = attrs.find(([k]) => k === 'xmlns');
      this.namespaceURI = xmlnsAttr ? xmlnsAttr[1] : inheritedNs;
      this.attributes = attrs.map(([k, v]) => ({
        name: k,
        localName: k.includes(':') ? k.split(':').pop() : k,
        value: v,
        namespaceURI: k.startsWith('xlink:') ? 'http://www.w3.org/1999/xlink' : null,
      }));
      this.childNodes = [];
      this.parentNode = null;
    }
    get textContent() {
      return this.childNodes.map((c) => (c.nodeType === 3 || c.nodeType === 4 ? c.data : c.textContent)).join('');
    }
    set textContent(data) { this.childNodes = []; this.appendChild({ nodeType: 3, data }); }
    setAttribute(name, value) {
      this.removeAttribute(name);
      this.attributes.push({ name, value });
    }
    appendChild(child) { child.parentNode = this; this.childNodes.push(child); return child; }
    replaceChild(next, old) {
      const idx = this.childNodes.indexOf(old);
      if (idx >= 0) {
        old.parentNode = null;
        next.parentNode = this;
        this.childNodes[idx] = next;
      }
      return old;
    }
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) this.childNodes.splice(idx, 1);
      child.parentNode = null;
    }
    removeAttribute(name) { this.attributes = this.attributes.filter((a) => a.name !== name); }
    removeAttributeNS(ns, local) {
      this.attributes = this.attributes.filter((a) => !(a.namespaceURI === ns && a.localName === local));
    }
  }

  function parseXml(src) {
    const tokens = src.match(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\/?[^>]+>|[^<]+/g) || [];
    const stack = [];
    let root = null;
    let error = false;
    for (const tok of tokens) {
      if (tok.startsWith('<![CDATA[')) {
        if (stack.length) {
          stack[stack.length - 1].appendChild({ nodeType: 4, data: tok.slice(9, -3), parentNode: null });
        }
        continue;
      }
      if (tok.startsWith('<!--')) {
        if (stack.length) stack[stack.length - 1].appendChild({ nodeType: 8, data: tok, parentNode: null });
        continue;
      }
      if (tok.startsWith('</')) {
        const close = tok.slice(2, -1).trim();
        const top = stack.pop();
        if (!top || top.nodeName !== close) { error = true; break; }
        continue;
      }
      if (tok.startsWith('<')) {
        const selfClose = tok.endsWith('/>');
        const inner = tok.slice(1, selfClose ? -2 : -1).trim();
        const nameMatch = /^([A-Za-z_][\w:.-]*)/.exec(inner);
        if (!nameMatch) { error = true; break; }
        const attrs = [];
        const rest = inner.slice(nameMatch[0].length);
        for (const m of rest.matchAll(/([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
          attrs.push([m[1], m[2] !== undefined ? m[2] : m[3]]);
        }
        const parentNs = stack.length ? stack[stack.length - 1].namespaceURI : null;
        const el = new MiniEl(nameMatch[1], attrs, parentNs);
        if (stack.length) stack[stack.length - 1].appendChild(el);
        else root = el;
        if (!selfClose) stack.push(el);
        continue;
      }
      if (stack.length) stack[stack.length - 1].appendChild({ nodeType: 3, data: tok, parentNode: null });
    }
    if (stack.length !== 0 || !root) error = true;
    return {
      documentElement: error ? new MiniEl('parsererror') : root,
      createTextNode: (data) => ({ nodeType: 3, data: String(data), parentNode: null }),
      getElementsByTagName: (tag) => (error && tag === 'parsererror' ? [new MiniEl('parsererror')] : []),
    };
  }

  function escapeText(text) {
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function serialize(el) {
    const attrs = el.attributes.map((a) => ` ${a.name}="${a.value}"`).join('');
    if (!el.childNodes.length) return `<${el.nodeName}${attrs}/>`;
    const body = el.childNodes.map((c) => {
      if (c.nodeType === 3) return escapeText(c.data);
      if (c.nodeType === 4) return `<![CDATA[${c.data}]]>`;
      return serialize(c);
    }).join('');
    return `<${el.nodeName}${attrs}>${body}</${el.nodeName}>`;
  }

  globalThis.DOMParser = class { parseFromString(s) { return parseXml(s); } };
  globalThis.XMLSerializer = class { serializeToString(node) { return serialize(node); } };
  return () => {
    if (prevParser === undefined) delete globalThis.DOMParser; else globalThis.DOMParser = prevParser;
    if (prevSer === undefined) delete globalThis.XMLSerializer; else globalThis.XMLSerializer = prevSer;
  };
}

test('sanitizeInlineSvg 与 SvgFrame：无 DOMParser 或 XML 解析失败一律安全降级为空', () => {
  const prev = globalThis.DOMParser;
  delete globalThis.DOMParser;
  try {
    assert.equal(sanitizeInlineSvg('<svg><rect width="10" height="10"/></svg>'), '');
  } finally {
    if (prev !== undefined) globalThis.DOMParser = prev;
  }

  const restore = installMiniSvgDom();
  try {
    assert.equal(sanitizeInlineSvg('<svg><rect></svg>'), '', '畸形 XML 必须拒绝注入');
    assert.equal(sanitizeInlineSvg('<html><body><script>alert(1)</script></body></html>'), '', '非 svg 根节点必须拒绝');
  } finally {
    restore();
  }
});

test('sanitizeInlineSvg 剔除 script/foreignObject/iframe/img/on*/危险 href 与 style，保留安全图形', () => {
  const restore = installMiniSvgDom();
  try {
    const dirty = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="alert(1)">',
      '<script>alert(1)</script>',
      '<foreignObject><iframe src="javascript:alert(1)"></iframe></foreignObject>',
      '<object data="evil.swf"></object>',
      '<embed src="evil.swf"/>',
      '<img src="x" onerror="alert(1)"/>',
      '<style>@import url(https://evil.test/x.css);</style>',
      '<style>.a { fill: \\75rl(https://evil.test/x); }</style>',
      '<image href="https://evil.test/track.png" onerror="alert(2)"/>',
      '<a xlink:href="javascript:alert(3)"><text onclick="alert(4)">点我</text></a>',
      '<a href="https://example.com"><text>安全链接</text></a>',
      '<rect width="50" height="50" fill="url(#g1)" style="background:url(https://evil.test/b);width:expression(alert(1))"/>',
      '<path d="M0 0 L10 10" stroke="#2f6fdc" fill="url(https://evil.test/p)"/>',
      '<use href="#ok-id"/>',
      '</svg>',
    ].join('');
    const clean = sanitizeInlineSvg(dirty);
    assert.ok(clean.startsWith('<svg'), `安全根节点应保留：${clean}`);
    for (const forbidden of ['<script', '<foreignObject', '<iframe', '<object', '<embed', '<img', 'onload', 'onerror', 'onclick', 'javascript:', '@import', 'expression(', 'evil.test']) {
      assert.ok(!clean.toLowerCase().includes(forbidden.toLowerCase()), `清洗结果残留危险片段 ${forbidden}：${clean}`);
    }
    assert.ok(clean.includes('fill="url(#g1)"'), '局部渐变引用 url(#g1) 应保留');
    assert.ok(clean.includes('href="https://example.com"'), '<a> 的安全 https 链接应保留');
    assert.ok(clean.includes('href="#ok-id"'), '<use> 的局部片段引用应保留');
    assert.ok(clean.includes('d="M0 0 L10 10"'), '安全矢量路径应保留');

    // 验证 ReferenceList .md 预览复用 Blocks -> Block -> SvgFrame 同一清洗链路
    const mdBlocks = parseReferenceMarkdown('::: svg\n<svg><script>alert(1)</script><circle r="5"/></svg>\n:::');
    const blockTree = Block({ block: mdBlocks[0], ctx: ctxWith(null) });
    const frames = elements(blockTree, SvgFrame);
    assert.equal(frames.length, 1, 'Reference .md 的 ::: svg 应经 Block 走 SvgFrame');
    assert.equal(elements(Blocks({ blocks: mdBlocks, ctx: ctxWith(null) }), Block).length, 1, 'Blocks 应委托给 Block');

    resetHookState();
    const frameNode = SvgFrame({ svg: dirty, label: '图' });
    const fakeEl = { innerHTML: 'untouched' };
    frameNode.props.ref.current = fakeEl;
    drainEffects();
    assert.ok(fakeEl.innerHTML.includes('<path') && !fakeEl.innerHTML.includes('<script'),
      `SvgFrame 写入 DOM 前必须完成清洗：${fakeEl.innerHTML}`);
  } finally {
    restore();
  }
});

test('sanitizeInlineSvg 高危绕过回归：非 SVG 命名空间根、title/desc/style CDATA mXSS、未闭合与注释/转义 url(', () => {
  const restore = installMiniSvgDom();
  try {
    // 1) P0：非 SVG 命名空间根节点（XHTML）必须整棵拒绝，不得跳过清洗原样序列化
    const xhtmlRoot = '<svg xmlns="http://www.w3.org/1999/xhtml" onload="alert(1)"><script>alert(1)</script></svg>';
    assert.equal(sanitizeInlineSvg(xhtmlRoot), '', '非 SVG 命名空间根节点必须直接返回空串');

    // 2) P0：title/desc HTML Integration Point + style CDATA 逃逸
    const mxssTitle = '<svg xmlns="http://www.w3.org/2000/svg"><title><style><![CDATA[</style><img src=x onerror=alert(1)>]]></style></title><rect width="10" height="10"/></svg>';
    const cleanTitle = sanitizeInlineSvg(mxssTitle);
    assert.ok(!cleanTitle.includes('<![CDATA[') && !cleanTitle.includes('<style') && !cleanTitle.includes('<img') && !cleanTitle.includes('onerror'),
      `title 内嵌套元素与 CDATA 必须被阻断：${cleanTitle}`);
    assert.ok(cleanTitle.includes('<rect width="10" height="10"/>'), '安全兄弟图形应保留');

    const mxssDescCdata = '<svg xmlns="http://www.w3.org/2000/svg"><desc><![CDATA[<img src=x onerror=alert(1)>]]></desc></svg>';
    const cleanDesc = sanitizeInlineSvg(mxssDescCdata);
    assert.ok(!cleanDesc.includes('<![CDATA[') && !cleanDesc.includes('<img'), `desc 内 CDATA 必须转为实体转义文本：${cleanDesc}`);
    assert.ok(cleanDesc.includes('&lt;img'), 'CDATA 文本内容应安全转义保留');

    const mxssStyle = '<svg xmlns="http://www.w3.org/2000/svg"><style><![CDATA[</style><img src=x onerror=alert(1)>]]></style><circle r="4"/></svg>';
    const cleanStyle = sanitizeInlineSvg(mxssStyle);
    assert.ok(!cleanStyle.includes('<style') && !cleanStyle.includes('onerror'), `<style> 含 < 闭合尝试必须整块移除：${cleanStyle}`);
    assert.ok(cleanStyle.includes('<circle r="4"/>'));

    // 3) P1：未闭合 url(、CSS 注释与反斜杠转义呈现属性拦截，同时放行合法 url(#grad.1) 与普通 aria-label
    const bypassAttrs = [
      '<svg xmlns="http://www.w3.org/2000/svg">',
      '<style>rect{fill:url(https://evil.test/a</style>',
      '<rect id="r1" fill="url(https://evil.test/a"/>',
      '<rect id="r2" fill="u\\72l(https://evil.test/b)"/>',
      '<rect id="r3" fill="url/*x*/(https://evil.test/c)"/>',
      '<rect id="r4" fill="url(#grad.1)" aria-label="路径 C:\\docs\\a"/>',
      '</svg>',
    ].join('');
    const cleanAttrs = sanitizeInlineSvg(bypassAttrs);
    assert.ok(!cleanAttrs.includes('evil.test'), `未闭合/转义/注释拆分 url( 均必须拦截：${cleanAttrs}`);
    assert.ok(!cleanAttrs.includes('<style'), `含未闭合外链 url( 的 <style> 必须移除：${cleanAttrs}`);
    assert.ok(cleanAttrs.includes('fill="url(#grad.1)"'), '含点号的合法局部渐变 url(#grad.1) 应放行');
    assert.ok(cleanAttrs.includes('aria-label="路径 C:\\docs\\a"'), '含反斜杠但无 url( 的普通文本属性不得误杀');
  } finally {
    restore();
  }
});

test('SVG 根与后代只保留 SVG 命名空间：裸 <svg> 安全补齐 xmlns，显式空命名空间与 XHTML 仍严格拒绝', () => {
  const restore = installMiniSvgDom();
  try {
    // 显式写了空命名空间或非 SVG 命名空间必须严格拒绝
    for (const ns of [' xmlns=""', ' xmlns="http://www.w3.org/1999/xhtml"', ' xmlns="http://example.com/other"']) {
      assert.equal(sanitizeInlineSvg('<svg' + ns + '><path/></svg>'), '', `显式非法命名空间${ns}必须拒绝`);
    }
    // 根元素写了合法 SVG 命名空间，但后代混入空命名空间或 XHTML 节点 → 必须剥除后代
    const clean = sanitizeInlineSvg('<svg xmlns="http://www.w3.org/2000/svg"><g xmlns=""><rect/></g><g xmlns="http://www.w3.org/1999/xhtml"><text/></g><circle/></svg>');
    assert.doesNotMatch(clean, /<g|<rect|<text/);
    assert.match(clean, /<circle/);

    // 裸 <svg>（完全没写 xmlns）允许补齐 SVG 命名空间，但混合 XHTML 子节点与 script 仍必须剥除
    const bareMixed = sanitizeInlineSvg('<svg viewBox="0 0 40 20"><g xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></g><script>alert(2)</script><path d="M0 0h10"/></svg>');
    assert.ok(bareMixed.includes('xmlns="http://www.w3.org/2000/svg"'), `裸 <svg> 应补齐 SVG xmlns：${bareMixed}`);
    assert.ok(bareMixed.includes('<path d="M0 0h10"/>'), `合法子图形应保留：${bareMixed}`);
    assert.doesNotMatch(bareMixed, /<g|<script|alert/i, `裸 <svg> 内的 XHTML 与 script 仍必须剥除：${bareMixed}`);
  } finally { restore(); }
});

test('端到端回归：无 xmlns 规范示例与自闭合 <svg .../> 正常提取与清洗，XHTML 根严格拒绝', () => {
  const restore = installMiniSvgDom();
  try {
    // 1) docs/规范/课件内容格式.md:363 规范风格：完全没写 xmlns 的 <svg viewBox="0 0 200 100"> 与官方示例
    const specMd = [
      '---',
      'title: 矢量图测试',
      '---',
      '',
      '::: svg',
      'alt: 双指针向中间收拢',
      'caption: 收拢过程',
      '',
      '<svg viewBox="0 0 200 100"><path d="M2 50h196" stroke="currentColor"/></svg>',
      ':::',
      '',
      '::: svg',
      'alt: 官方规范行内示例',
      '',
      '<svg viewBox="0 0 40 20" role="img" aria-hidden="true"><path d="M2 10h36" stroke="currentColor"/></svg>',
      ':::',
      '',
      '::: svg',
      'alt: 自闭合示例',
      '',
      '<svg viewBox="0 0 10 10"/>',
      ':::',
    ].join('\n');

    const parsed = parseLesson(specMd);
    const figs = parsed.blocks.filter((b) => b.type === 'figure' && b.kind === 'svg');
    assert.equal(figs.length, 3, '三个 ::: svg 块都应被提取');

    // (a) <svg viewBox="0 0 200 100"> 无 xmlns 示例
    assert.equal(figs[0].svg, '<svg viewBox="0 0 200 100"><path d="M2 50h196" stroke="currentColor"/></svg>');
    const clean0 = sanitizeInlineSvg(figs[0].svg);
    assert.ok(clean0.startsWith('<svg') && clean0.includes('xmlns="http://www.w3.org/2000/svg"'), `无 xmlns SVG 必须补齐命名空间输出非空 SVG：${clean0}`);
    assert.ok(clean0.includes('viewBox="0 0 200 100"') && clean0.includes('<path d="M2 50h196"'), `图形内容不得丢失：${clean0}`);

    // (b) 规范 363 行官方示例（含自闭合子元素 <path .../>，不得被自闭合正则截断）
    assert.equal(figs[1].svg, '<svg viewBox="0 0 40 20" role="img" aria-hidden="true"><path d="M2 10h36" stroke="currentColor"/></svg>');
    const clean1 = sanitizeInlineSvg(figs[1].svg);
    assert.ok(clean1.includes('viewBox="0 0 40 20"') && clean1.includes('<path d="M2 10h36"'), `含自闭合子元素的成对 SVG 不得截断：${clean1}`);

    // (c) 自闭合 <svg viewBox="0 0 10 10"/> 正常提取与消毒
    assert.equal(figs[2].svg, '<svg viewBox="0 0 10 10"/>');
    const clean2 = sanitizeInlineSvg(figs[2].svg);
    assert.ok(clean2.startsWith('<svg') && clean2.includes('xmlns="http://www.w3.org/2000/svg"') && clean2.includes('viewBox="0 0 10 10"'),
      `自闭合 <svg .../> 应正常输出合法非空 SVG：${clean2}`);

    // 经 SvgFrame 挂载写入 DOM 也必须非空合法
    resetHookState();
    const frame = SvgFrame({ svg: figs[0].svg, label: figs[0].alt });
    const fakeEl = { innerHTML: '' };
    frame.props.ref.current = fakeEl;
    drainEffects();
    assert.ok(fakeEl.innerHTML.includes('<path d="M2 50h196"') && fakeEl.innerHTML.includes('xmlns="http://www.w3.org/2000/svg"'),
      `SvgFrame 渲染无 xmlns 合法 SVG 不得空白：${fakeEl.innerHTML}`);

    // (d) 显式 XHTML 命名空间根 + 混合 XHTML 子节点仍严格拦截
    assert.equal(sanitizeInlineSvg('<svg xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></svg>'), '');
    const mixed = sanitizeInlineSvg('<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></div></foreignObject><g xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="alert(1)"/></g><rect width="4" height="4"/></svg>');
    assert.doesNotMatch(mixed, /<foreignObject|<div|<script|<g|<img|onerror/i, mixed);
    assert.match(mixed, /<rect width="4" height="4"\/>/, mixed);
  } finally {
    restore();
  }
});

test('SVG 样式表与行内样式均拦截外部资源函数', () => {
  const restore = installMiniSvgDom();
  try {
    for (const value of ['image-set("a.png" 1x)', '-webkit-image-set("b.png" 2x)', 'im/**/age-set("a")', 'SRC("a")', 'content:"/*";background:image-set("a");content:"*/"', '@import "evil.css"']) {
      const clean = sanitizeInlineSvg('<svg xmlns="http://www.w3.org/2000/svg"><style>.a{background:' + value + '}</style><rect style=\'background:' + value + '\'/></svg>');
      assert.match(clean, /<rect/);
      assert.doesNotMatch(clean, /<style|style=/i, value);
    }
  } finally { restore(); }
});

test('SVG 样式限定到各自图内，每个选择器都不能污染阅读端', () => {
  const restore = installMiniSvgDom();
  try {
    const raw = '<svg xmlns="http://www.w3.org/2000/svg"><style>body,html,*,.label,text{fill:red}.smb-root{display:none}</style><text class="label" style="fill:blue">图</text></svg>';
    const clean = sanitizeInlineSvg(raw);
    const scope = /data-smb-svg="([\w-]+)"/.exec(clean)?.[1];
    assert.ok(scope, clean);
    assert.ok(!sanitizeInlineSvg(raw).includes('data-smb-svg="' + scope + '"'));
    assert.match(clean, /style="fill:blue"/);
    const css = /<style>(.*?)<\/style>/.exec(clean)?.[1];
    assert.match(css, /\.label/);
    for (const rule of css.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
      for (const sel of rule[1].split(',')) assert.ok(sel.trim().startsWith('[data-smb-svg="' + scope + '"] '), sel);
    }
    for (const invalid of ['@media screen {body{color:red}}', '.x{color:red}body', '.x{&amp; + body{color:red}}', ':is(.a,body){color:red}']) {
      assert.doesNotMatch(sanitizeInlineSvg(raw.replace(/<style>.*<\/style>/, '<style>' + invalid + '</style>')), /<style/);
    }
  } finally { restore(); }
});
