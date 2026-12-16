/** 离线思维模型的静态 SVG 子集。逐个读取带引号的属性与成对标签，不解析 DTD 或外部实体。 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const NS = 'http://www.w3.org/2000/svg';
const colors = new Map<string, string>([
  ['--background', '#ffffff'], ['--bg', '#ffffff'], ['--surface', '#ffffff'],
  ['--foreground', '#0f172a'], ['--text', '#1e293b'], ['--ink', '#1e293b'],
  ['--card', '#f8fafc'], ['--card-foreground', '#0f172a'], ['--card-border', '#cbd5e1'],
  ['--muted', '#f1f5f9'], ['--muted-foreground', '#64748b'],
  ['--border', '#cbd5e1'], ['--accent', '#2563eb'], ['--primary', '#2563eb'],
  ['--success', '#16a34a'], ['--warning', '#d97706'], ['--error', '#dc2626'], ['--danger', '#dc2626'],
  ['--chart-1', '#2563eb'], ['--chart-2', '#0d9488'], ['--chart-3', '#d97706'],
  ['--chart-4', '#7c3aed'], ['--chart-5', '#e11d48'], ['--chart-6', '#0284c7'],
]);
const colorFallbacks: readonly [string, string][] = [
  ['muted-foreground', '#64748b'],
  ['card-foreground', '#0f172a'],
  ['card-border', '#cbd5e1'],
  ['chart-1', '#2563eb'],
  ['chart-2', '#0d9488'],
  ['chart-3', '#d97706'],
  ['chart-4', '#7c3aed'],
  ['chart-5', '#e11d48'],
  ['chart-6', '#0284c7'],
  ['foreground', '#0f172a'],
  ['background', '#ffffff'],
  ['card', '#f8fafc'],
  ['muted', '#f1f5f9'],
  ['border', '#cbd5e1'],
  ['surface', '#ffffff'],
  ['bg', '#ffffff'],
  ['text', '#1e293b'],
  ['ink', '#1e293b'],
  ['primary', '#2563eb'],
  ['accent', '#2563eb'],
  ['success', '#16a34a'],
  ['warning', '#d97706'],
  ['error', '#dc2626'],
  ['danger', '#dc2626'],
];

function resolveColor(token: string): string {
  const normalized = token.toLowerCase();
  const key = normalized.startsWith('--') ? normalized : '--' + normalized;
  const exact = colors.get(key);
  if (exact) return exact;
  const bare = key.slice(2);
  for (const [part, hex] of colorFallbacks) {
    if (bare.includes(part)) return hex;
  }
  return '#334155';
}
const unsafe = new Set(['script', 'iframe', 'object', 'embed', 'link', 'base', 'meta', 'form',
  'input', 'button', 'audio', 'video', 'animate', 'animatetransform', 'animatemotion', 'animatecolor', 'set', 'discard']);
const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const local = (name: string) => name.split(':').at(-1)!.toLowerCase();
type Attributes = Map<string, string>;

function dimensions(attrs: Attributes) {
  const box = attrs.get('viewBox')?.trim().split(/\s*,\s*|\s+/);
  if (box && (box.length !== 4 || box.some(v => !number.test(v) || !Number.isFinite(Number(v)))
    || Number(box[2]) <= 0 || Number(box[3]) <= 0)) throw new Error('无效的 SVG viewBox');
  function size(key: string, fallback: number) {
    const value = (attrs.get(key) ?? '').trim().replace(/px$/i, '');
    return number.test(value) && Number.isFinite(+value) && +value > 0 ? +value : fallback;
  }
  const width = size('width', box ? +box[2] : 1024);
  const height = size('height', box ? +box[3] : 768);
  attrs.set('xmlns', NS);
  attrs.set('width', String(width));
  attrs.set('height', String(height));
  if (!box) attrs.set('viewBox', '0 0 ' + width + ' ' + height);
  return { width, height };
}

function cssColors(value: string): string {
  // 从内向外消解嵌套的 var。只接受颜色，不能把任意 CSS 片段插回属性。
  if (!/var\(\s*--/i.test(value)) return value;
  value = value.replace(/,\s*rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)(?=\s*\))/gi,
    (_, r, g, b) => ', #' + [r, g, b].map(n => Math.min(+n, 255).toString(16).padStart(2, '0')).join(''));
  for (let i = 0; i < 32 && /var\(\s*--/i.test(value); i++) {
    const next = value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/gi, (_, token: string, fallback?: string) => {
      const hex = fallback?.trim();
      if (hex && /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(hex)) return hex;
      return resolveColor(token);
    });
    if (next === value) throw new Error('无法解析 SVG 中的 CSS 变量');
    value = next;
  }
  if (/var\(\s*--/i.test(value)) throw new Error('无法解析 SVG 中的 CSS 变量');
  return value;
}

function decoded(value: string) {
  return value.replace(/&#(x[\da-fA-F]+|\d+);|&(quot|apos);/g, (_, digits?: string, entity?: string) => {
    if (entity === 'quot') return '"';
    if (entity === 'apos') return '\'';
    const point = digits![0] === 'x' ? parseInt(digits!.slice(1), 16) : Number(digits);
    if (point === 0 || point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff) || point === 65534 || point === 65535) {
      throw new Error('无效的 XML 字符引用');
    }
    return String.fromCodePoint(point);
  });
}

function decodeCssEscapes(css: string, strict: boolean): string {
  return css.replace(/\\(?:([0-9a-fA-F]{1,6})(?:\r\n|[ \t\r\n\f])?|\r\n|[\r\n\f]|([\s\S]))/g,
    (_, hex?: string, literal?: string) => {
      if (hex !== undefined) {
        const point = parseInt(hex, 16);
        if (point === 0 || point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff)) {
          if (strict) throw new Error('不支持含非法 CSS 转义的 SVG 样式');
          return '\ufffd';
        }
        return String.fromCodePoint(point);
      }
      return literal ?? '';
    });
}

function cssCheckForms(value: string, strict: boolean): string[] {
  const raw = decoded(value);
  const rawDecoded = decodeCssEscapes(raw, strict);
  const stripped = raw.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, '');
  const strippedDecoded = decodeCssEscapes(stripped, strict);
  return [
    raw.replace(/\s/g, ''),
    rawDecoded.replace(/\s/g, ''),
    stripped.replace(/\s/g, ''),
    strippedDecoded.replace(/\s/g, ''),
  ];
}

function unsafeCss(text: string): boolean {
  return /javascript:|@import|(?:expression|image-set|src|image)\(|url\((?!["']?#)/i.test(text);
}

function staticStyle(value: string) {
  const raw = decoded(value);
  // 字符串里的 /* 不是 CSS 注释；与 lib/client.js 同口径，直接拒绝样式中的 /* 并双查原串与解码/剥离形态。
  if (raw.includes('/*') || decodeCssEscapes(raw, true).includes('/*') || cssCheckForms(value, true).some(unsafeCss)) {
    throw new Error('不支持含外部或脚本引用的 SVG 样式');
  }
  return value.replace(/((?:^|[;{])\s*opacity\s*:\s*)0?\.420*(?=\s*(?:!important\s*)?(?:[;}]|$))/gi,
    (_, prefix) => prefix + '1');
}

function cleanAttributes(attrs: Attributes, fixes: Set<string>): boolean {
  for (const [key, raw] of attrs) {
    const attr = local(key);
    const value = decoded(raw).trim();
    if (attr.startsWith('on') || ['srcdoc', 'action', 'formaction', 'srcset', 'autofocus', 'tabindex'].includes(attr)
      || /javascript:/i.test(value.replace(/\s/g, ''))
      || (['href', 'src'].includes(attr) && !/^#|^data:image\/(?:png|gif|jpeg|webp);base64,/i.test(value))
      || (attr !== 'style' && cssCheckForms(raw, false).some(unsafeCss))) {
      attrs.delete(key);
      fixes.add('unsafe');
    } else if (attr === 'data-step' && /^(?:k-k|(\d+)\s*-\s*\1)$/.test(value)) {
      return false;
    } else if (attr === 'opacity' && number.test(value)) {
      if (Number(value) === 0) return false;
      if (Number(value) === 0.42) {
        attrs.set(key, '1');
        fixes.add('opacity');
      }
    } else if (attr === 'style') {
      if (/(?:^|;)\s*opacity\s*:\s*(?:0+\.?0*|\.0+)\s*(?:!important\s*)?(?:;|$)/i.test(value)) return false;
      const style = staticStyle(raw);
      if (raw !== style) fixes.add('opacity');
      attrs.set(key, style);
    }
  }
  return true;
}

export function sanitizeSvg(source: string) {
  const fixes = new Set<string>();
  const xml = source.trim().replace(/^<\?xml\s+[^?]*\?>\s*/, '');
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(xml)) throw new Error('SVG 含非法 XML 字符');
  const out: string[] = [];
  const stack: { name: string; skip: boolean; prefixes: Set<string>; styleChunks?: string[] }[] = [];
  let size: ReturnType<typeof dimensions> | undefined;
  let pos = 0;
  function invalid(): never { throw new Error('SVG 不是完整的 XML，位置 ' + pos); }
  function escape(value: string, replaceColors = false) {
    const colored = replaceColors ? cssColors(value) : value;
    if (colored !== value) fixes.add('colors');
    decoded(colored);
    const result = colored.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);)/g, '&amp;');
    if (result !== colored) fixes.add('ampersand');
    return result;
  }
  // sticky 正则只从当前游标读取，不跨过无法识别的字符。
  function take(pattern: RegExp) {
    pattern.lastIndex = pos;
    const match = pattern.exec(xml);
    if (!match) invalid();
    pos = pattern.lastIndex;
    return match;
  }
  while (pos < xml.length) {
    const parent = stack.at(-1);
    if (xml.startsWith('<!--', pos)) {
      const end = xml.indexOf('-->', pos + 4);
      if (end < 0 || xml.slice(pos + 4, end).includes('--')) invalid();
      pos = end + 3;
      continue;
    }
    if (xml.startsWith('</', pos)) {
      const [, name] = take(/<\/([:\w.-]+)\s*>/y);
      const frame = stack.pop();
      if (frame?.name !== name) invalid();
      if (!frame.skip) {
        if (frame.styleChunks) {
          const rawStyle = frame.styleChunks.join('');
          if (rawStyle) {
            const style = staticStyle(rawStyle);
            if (rawStyle !== style) fixes.add('opacity');
            out.push(escape(style, true));
          }
        }
        out.push('</' + name + '>');
      }
      continue;
    }
    if (xml[pos] !== '<' || xml.startsWith('<![CDATA[', pos)) {
      const cdata = xml[pos] === '<';
      let text = cdata ? take(/<!\[CDATA\[([\s\S]*?)\]\]>/y)[1] : take(/[^<]+/y)[0];
      if (!parent && text.trim()) invalid();
      if (!parent || parent.skip) continue;
      if (!cdata && text.includes(']]>')) invalid();
      if (cdata) text = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
      if (parent.styleChunks) {
        parent.styleChunks.push(text);
      } else {
        out.push(escape(text, false));
      }
      continue;
    }

    const [, name] = take(/<([a-zA-Z_][\w.-]*(?::[a-zA-Z_][\w.-]*)?)/y);
    if (!parent && (name !== 'svg' || size)) invalid();
    const attrs: Attributes = new Map();
    const prefixes = new Set(parent?.prefixes ?? ['xml', 'xmlns']);
    while (xml[pos] !== '/' && xml[pos] !== '>') {
      take(/\s+/y);
      if (xml[pos] === '/' || xml[pos] === '>') break;
      const [, key, , raw] = take(/([a-zA-Z_][\w.-]*(?::[a-zA-Z_][\w.-]*)?)\s*=\s*(["'])((?:(?!\2)[^<])*)\2/y);
      if (attrs.has(key)) invalid();
      if (key.startsWith('xmlns:')) {
        if (!raw || key === 'xmlns:xmlns' || (key === 'xmlns:xml' && raw !== 'http://www.w3.org/XML/1998/namespace')) invalid();
        prefixes.add(key.slice(6));
      }
      attrs.set(key, escape(raw, true).replaceAll('"', '&quot;'));
    }
    const selfClosing = take(/\/?>/y)[0] === '/>';
    const tag = local(name);
    if (tag === 'script' && !selfClosing) {
      // 讲义来自 HTML，脚本正文可能含有尚未 XML 转义的比较符。
      const close = xml.indexOf('</' + name, pos);
      if (close < 0) invalid();
      pos = close;
      if (take(/<\/([:\w.-]+)\s*>/y)[1] !== name) invalid();
      fixes.add('unsafe');
      continue;
    }
    const skip = parent?.skip || unsafe.has(tag) || !cleanAttributes(attrs, fixes);
    if (skip && !parent?.skip) fixes.add(unsafe.has(tag) ? 'unsafe' : 'hidden');
    if (!parent) {
      if (skip) invalid();
      const before = new Map(attrs);
      size = dimensions(attrs);
      for (const [key, value] of attrs) if (before.get(key) !== value) fixes.add(key);
    }
    if (!skip) {
      if (attrs.has('xlink:href') && !prefixes.has('xlink')) {
        attrs.set('xmlns:xlink', 'http://www.w3.org/1999/xlink');
        prefixes.add('xlink');
        fixes.add('xmlns:xlink');
      }
      for (const key of [name, ...attrs.keys()]) {
        if (key.includes(':') && !prefixes.has(key.split(':')[0])) invalid();
      }
      out.push('<' + name);
      for (const [key, value] of attrs) out.push(' ' + key + '="' + value + '"');
      out.push(selfClosing ? '/>' : '>');
    }
    if (!selfClosing) {
      stack.push({ name, skip, prefixes, styleChunks: !skip && tag === 'style' ? [] : undefined });
    }
  }
  const svg = out.join('') + '\n';
  if (!size || stack.length || /<script\b/i.test(svg)) invalid();
  return { svg, ...size, fixesApplied: [...fixes] };
}

export function sanitizeSvgFile(input: string, destination?: string) {
  const file = path.resolve(input);
  const output = path.resolve(destination ?? input);
  if (destination !== undefined && fs.existsSync(output)
    && path.relative(fs.realpathSync(file), fs.realpathSync(output)) === '') throw new Error('原位替换请使用 --in-place');
  const { svg, ...summary } = sanitizeSvg(fs.readFileSync(file, 'utf8'));
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const temp = path.join(path.dirname(output), '.svg-' + randomUUID() + '.tmp');
  try {
    fs.writeFileSync(temp, svg, { flag: 'wx' });
    fs.renameSync(temp, output);
  } finally {
    fs.rmSync(temp, { force: true });
  }
  return { output, bytes: Buffer.byteLength(svg), ...summary };
}
