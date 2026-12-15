/* ─────────────────────────────────────────────────────────────────────────
   凉笙学习（StudyMate 融合版）· 每日复盘 SVG 思维导图生成器

   1:1 移植自 `scripts/good-learning/render_summary_map.py` 的矢量导图渲染器，
   数据结构兼容 `scripts/good-learning/summary-map.json`；
   零外部运行时依赖（仅用 `node:fs` 与 `node:path`），在无 Python 环境下即可直接生成
   2048×1180 的高清可编辑 `.svg` 复盘导图。
   ───────────────────────────────────────────────────────────────────────── */

import fs from 'node:fs';
import path from 'node:path';
import { pointerOf, validateAgainstSchema } from '../core/schema.ts';

const inputSchema = JSON.parse(fs.readFileSync(new URL('../../schemas/summary-map.schema.json', import.meta.url), 'utf8'));

export interface SummaryMapError {
  number?: number;
  label?: string;
  mistake?: string;
  fix?: string;
  title?: string;
  reason?: string;
}

export interface SummaryMapBranch {
  side?: 'left' | 'right';
  category?: string;
  title?: string;
  subtitle?: string;
  rule?: string;
  detail?: string;
  items?: string[];
  nodes?: string[];
  error?: SummaryMapError | string;
  ok?: string;
  fix?: string;
  check?: string;
  check_fix?: string;
}

export interface SummaryMapData {
  date?: string;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  status?: string;
  description?: string;
  core_label?: string;
  core_title?: string;
  core_subtitle?: string;
  core?: string;
  core_sub?: string;
  center?: string;
  center_sub?: string;
  core_foot?: string;
  workload?: string;
  error_count?: number;
  legend?: string;
  note_legend?: string;
  footer?: string;
  branches: SummaryMapBranch[];
  errors?: SummaryMapError[];
}

const WIDTH = 2048;
const HEIGHT = 1180;
const CARD_W = 596;
const CARD_H = 252;

const ROWS: Record<number, number[]> = {
  3: [196, 494, 792],
  2: [270, 718],
  1: [494],
  0: [],
};

/** 估算 SVG 文本视觉像素宽（兼容 CJK 全角与 ASCII 混排），防止胶囊/标签与正文叠字。 */
function measureVisualPx(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    const isWide =
      (cp >= 0x2e80 && cp <= 0x9fff)
      || (cp >= 0xf900 && cp <= 0xfaff)
      || (cp >= 0xff00 && cp <= 0xffef);
    if (isWide) {
      units += 1.0;
    } else if (/[A-Z0-9@#%&MW]/.test(ch)) {
      units += 0.68;
    } else {
      units += 0.52;
    }
  }
  return units * fontSize;
}

const PALETTE: Array<[string, string]> = [
  ['#607D6B', '#E7EFE9'],
  ['#6D8794', '#E8F0F3'],
  ['#A17C60', '#F4EDE5'],
  ['#8D7793', '#F0EAF1'],
  ['#A57976', '#F3E9E7'],
  ['#748C78', '#E9F0E9'],
];

interface NormalizedBranch {
  side: 'left' | 'right';
  category: string;
  title: string;
  rule: string;
  detail: string;
  error?: {
    number: number;
    label: string;
    mistake: string;
    fix: string;
  };
  check: string;
  check_fix: string;
}

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function pad2(n: number): string {
  return String(Math.max(0, Math.trunc(n))).padStart(2, '0');
}

function svgText(
  x: number,
  y: number,
  value: unknown,
  css: string,
  extraAttr = '',
): string {
  const attr = extraAttr ? ` ${extraAttr}` : '';
  return `<text x="${x}" y="${y}" class="${css}"${attr}>${escapeXml(value)}</text>`;
}

/** 结合 CJK 宽度估算把文本收敛进 maxPx：先轻度降字号，仍超长则保留完整语义前段并加省略号。 */
function fitSingleLine(
  raw: unknown,
  baseSize: number,
  maxPx: number,
  minSize = Math.max(12, Math.round(baseSize * 0.72)),
): { text: string; fontSize: number; visualWidth: number } {
  const text = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return { text: '', fontSize: baseSize, visualWidth: 0 };
  const baseW = measureVisualPx(text, baseSize);
  if (baseW <= maxPx) return { text, fontSize: baseSize, visualWidth: baseW };

  let chosenSize = minSize;
  const scaled = Math.floor((baseSize * maxPx) / Math.max(1, baseW));
  if (scaled >= minSize) {
    chosenSize = Math.min(baseSize, scaled);
    while (chosenSize > minSize && measureVisualPx(text, chosenSize) > maxPx) {
      chosenSize -= 0.5;
    }
  }
  if (measureVisualPx(text, chosenSize) <= maxPx) {
    return { text, fontSize: chosenSize, visualWidth: measureVisualPx(text, chosenSize) };
  }

  const chars = Array.from(text);
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = `${chars.slice(0, mid).join('')}…`;
    if (measureVisualPx(candidate, chosenSize) <= maxPx) lo = mid;
    else hi = mid - 1;
  }
  const clipped = lo > 0 ? `${chars.slice(0, lo).join('')}…` : '…';
  return {
    text: clipped,
    fontSize: chosenSize,
    visualWidth: measureVisualPx(clipped, chosenSize),
  };
}

/** 按像素宽度将文本折成最多 maxLines 行；最后一行仍超出时平滑截断加省略号。 */
function wrapLinesByPx(
  raw: unknown,
  fontSize: number,
  maxPx: number,
  maxLines = 2,
): string[] {
  const text = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return [];
  if (measureVisualPx(text, fontSize) <= maxPx || maxLines <= 1) {
    return [fitSingleLine(text, fontSize, maxPx, fontSize).text];
  }
  const chars = Array.from(text);
  const lines: string[] = [];
  let idx = 0;
  while (idx < chars.length && lines.length < maxLines - 1) {
    let end = idx + 1;
    let lastBreak = -1;
    while (end <= chars.length) {
      const slice = chars.slice(idx, end).join('');
      if (measureVisualPx(slice, fontSize) > maxPx) {
        end -= 1;
        break;
      }
      if (/[\s，。、；：·,/)]/.test(chars[end - 1])) lastBreak = end;
      end += 1;
    }
    if (end > chars.length) end = chars.length;
    if (end < chars.length && lastBreak > idx + Math.floor((end - idx) * 0.5)) {
      end = lastBreak;
    }
    lines.push(chars.slice(idx, Math.max(idx + 1, end)).join('').trimEnd());
    idx = Math.max(idx + 1, end);
    while (idx < chars.length && chars[idx] === ' ') idx += 1;
  }
  if (idx < chars.length) {
    const tail = chars.slice(idx).join('').trimStart();
    lines.push(fitSingleLine(tail, fontSize, maxPx, fontSize).text);
  }
  return lines;
}

function fittedSvgText(
  x: number,
  y: number,
  raw: unknown,
  css: string,
  baseSize: number,
  maxPx: number,
  minSize?: number,
  extraAttr = '',
): { svg: string; fontSize: number; visualWidth: number } {
  const fitted = fitSingleLine(raw, baseSize, maxPx, minSize);
  const styleAttr = fitted.fontSize < baseSize ? `style="font-size:${fitted.fontSize}px"` : '';
  const mergedAttr = [extraAttr, styleAttr].filter(Boolean).join(' ');
  return {
    svg: svgText(x, y, fitted.text, css, mergedAttr),
    fontSize: fitted.fontSize,
    visualWidth: fitted.visualWidth,
  };
}

function normalizeBranches(
  branches: SummaryMapBranch[],
  topLevelErrors?: SummaryMapError[],
): NormalizedBranch[] {
  // 先给指定方向的分支留位，避免自动分配挤占已指定的一侧。
  const left = branches.filter(item => item.side === 'left').length;
  const right = branches.filter(item => item.side === 'right').length;
  let autoLeft = Math.min(Math.ceil(branches.length / 2), branches.length - right) - left;
  let topErrorIdx = 0;
  const normalized = branches.map((item, idx) => {
    const side = item.side ?? (autoLeft-- > 0 ? 'left' : 'right');
    const category = item.category || '核心';
    const items = item.items ?? item.nodes ?? [];
    const rule = item.rule ?? item.subtitle ?? items[0] ?? '';
    const detail = item.detail ?? (items.length > 1 ? items.slice(1).join(' · ') : '');
    const fromTop = !item.error && Boolean(topLevelErrors && topErrorIdx < topLevelErrors.length);
    const rawErr = item.error ?? (fromTop ? topLevelErrors![topErrorIdx++] : undefined);
    const err = rawErr
      ? typeof rawErr === 'string'
        ? {
            number: idx + 1,
            label: '易错点',
            mistake: rawErr,
            fix: fromTop ? '' : (item.fix ?? ''),
          }
        : {
            number: rawErr.number ?? idx + 1,
            label: rawErr.label ?? '错题',
            mistake: rawErr.mistake ?? rawErr.reason ?? rawErr.title ?? '',
            fix: rawErr.fix ?? (fromTop ? '' : (item.fix ?? '')),
          }
      : undefined;
    return {
      side,
      category,
      title: item.title ?? '',
      rule,
      detail,
      ...(err ? { error: err } : {}),
      check: item.check ?? item.ok ?? '',
      check_fix: item.check_fix ?? (!err ? (item.fix ?? '') : ''),
    };
  });
  if (topLevelErrors && topErrorIdx < topLevelErrors.length) {
    throw new Error('Too many top-level errors for available branches');
  }
  return normalized;
}

function buildCategoryColors(branches: NormalizedBranch[]): Map<string, [string, string]> {
  const colors = new Map<string, [string, string]>();
  for (const item of branches) {
    if (!colors.has(item.category)) {
      colors.set(item.category, PALETTE[colors.size % PALETTE.length]);
    }
  }
  return colors;
}

function renderCard(
  item: NormalizedBranch,
  x: number,
  y: number,
  index: number,
  colors: Map<string, [string, string]>,
): string {
  const [accent, tint] = colors.get(item.category) ?? PALETTE[0];
  const error = item.error;
  const label = error ? `${error.label} ${pad2(error.number)}` : '方法自检';
  const note = error ? error.mistake : item.check;
  const fix = error ? error.fix : item.check_fix;
  const dotColor = error ? '#B4775D' : accent;
  const contentMaxW = CARD_W - 60;
  const catFit = fitSingleLine(item.category, 16, 420, 13);
  const pillW = Math.max(62, Math.min(460, Math.round(catFit.visualWidth + 32)));
  const pillX = x + CARD_W - 29 - pillW;
  const pillTextX = pillX + Math.round(pillW / 2);
  const labelFit = fitSingleLine(label, 18, 240, 14);
  const noteX = x + Math.max(204, Math.ceil(53 + labelFit.visualWidth * 1.06 + 22));
  const noteMaxW = Math.max(176, x + CARD_W - 29 - noteX);

  const titleNode = fittedSvgText(x + 31, y + 81, item.title, 'card-title', 30, contentMaxW, 20).svg;
  const ruleNode = fittedSvgText(x + 31, y + 116, item.rule, 'card-rule', 22, contentMaxW, 16).svg;
  let detailNode = '';
  const detailFit = fitSingleLine(item.detail, 20, contentMaxW, 17);
  if (detailFit.text && !detailFit.text.endsWith('…')) {
    detailNode = fittedSvgText(x + 31, y + 152, item.detail, 'card-detail', 20, contentMaxW, 17).svg;
  } else if (item.detail) {
    const wrapped = wrapLinesByPx(item.detail, 17, contentMaxW, 2);
    detailNode = wrapped
      .map((line, lineIdx) => svgText(x + 31, y + 143 + lineIdx * 25, line, 'card-detail', 'style="font-size:17px"'))
      .join('\n');
  }

  const labelStyle = labelFit.fontSize < 18 ? `style="font-size:${labelFit.fontSize}px"` : '';
  const noteNode = fittedSvgText(noteX, y + 201, note, 'note-text', 19, noteMaxW, 14).svg;
  const fixNode = fittedSvgText(x + 31, y + 233, fix, 'fix-text', 19, contentMaxW, 14).svg;
  const catStyle = catFit.fontSize < 16 ? ` style="font-size:${catFit.fontSize}px"` : '';

  return [
    `<g aria-label="${escapeXml(item.title)}">`,
    `<rect x="${x}" y="${y}" width="${CARD_W}" height="${CARD_H}" rx="21" fill="#FFFFFF" stroke="#DDE3DD" stroke-width="1.5" filter="url(#soft-shadow)"/>`,
    `<rect x="${x}" y="${y + 22}" width="5" height="58" rx="2.5" fill="${accent}"/>`,
    svgText(x + 31, y + 39, pad2(index), 'number'),
    `<rect x="${pillX}" y="${y + 17}" width="${pillW}" height="31" rx="15.5" fill="${tint}"/>`,
    `<text x="${pillTextX}" y="${y + 39}" text-anchor="middle" class="category" fill="${accent}"${catStyle}>${escapeXml(catFit.text)}</text>`,
    titleNode,
    ruleNode,
    detailNode,
    `<line x1="${x + 30}" y1="${y + 178}" x2="${x + CARD_W - 30}" y2="${y + 178}" stroke="#E6E8E3" stroke-width="1"/>`,
    `<circle cx="${x + 39}" cy="${y + 195}" r="4" fill="${dotColor}"/>`,
    svgText(x + 53, y + 201, labelFit.text, error ? 'note-label error' : 'note-label', labelStyle),
    noteNode,
    fixNode,
    '</g>',
  ].filter(Boolean).join('\n');
}

function sourceYFor(count: number, index: number): number {
  if (count === 3) return [572, 630, 688][index];
  if (count === 2) return [590, 670][index];
  return 630;
}

/** 结构由随包 schema 决定，布局与跨字段约束在此补齐。 */
export function validateSummaryMapInput(input: unknown) {
  const [problem] = validateAgainstSchema(input, inputSchema);
  if (problem) throw new Error(`summary-map ${pointerOf(problem.path)}: ${problem.message}`);
  const data = input as SummaryMapData;
  if (data.branches.length > 6) {
    throw new Error('Use 1 to 6 main branches');
  }
  const branches = normalizeBranches(data.branches, data.errors);
  const sides: Record<'left' | 'right', NormalizedBranch[]> = {
    left: branches.filter((item) => item.side === 'left'),
    right: branches.filter((item) => item.side === 'right'),
  };
  if (!ROWS[sides.left.length] || !ROWS[sides.right.length]) {
    throw new Error('Each side can contain at most 3 branches');
  }
  if (typeof data.error_count === 'number') {
    const actualErrors = branches.filter((item) => Boolean(item.error)).length;
    if (actualErrors !== data.error_count) {
      throw new Error('error_count does not match branch data');
    }
  }

  return { data, branches, sides };
}

/** 将结构化复盘 JSON 渲染为 2048×1180 的每日复盘思维导图 SVG。 */
export function renderSummaryMapSvg(input: SummaryMapData): string {
  return renderValidatedMap(validateSummaryMapInput(input));
}

function renderValidatedMap({ data, branches, sides }: ReturnType<typeof validateSummaryMapInput>): string {
  const colors = buildCategoryColors(branches);
  const title = data.title ?? '学习复盘导图';
  const description = data.description ?? data.subtitle ?? title;
  const eyebrow = data.eyebrow ?? 'LEARNING MAP';
  const subtitle = data.subtitle ?? data.date ?? '';
  const status = data.status ?? '学习记录 · 真实进展';
  const statusFit = fitSingleLine(status, 18, 560, 14);
  const statusW = Math.max(220, Math.min(640, Math.round(statusFit.visualWidth + 56)));
  const statusX = 1967 - statusW;
  const headerMaxW = Math.max(760, statusX - 104);
  const titleRendered = fittedSvgText(76, 130, title, 'main-title', 50, headerMaxW, 30);
  const subtitleRendered = fittedSvgText(78, 174, subtitle, 'subtitle', 22, headerMaxW, 15);

  const coreMaxW = 456;
  const coreLabel = data.core_label ?? 'DAY REVIEW · 学习复盘';
  const coreTitle = data.core_title ?? data.core ?? data.center ?? title;
  const coreSubtitle = data.core_subtitle ?? data.core_sub ?? data.center_sub ?? subtitle;
  const workload = data.workload ?? `${branches.length} 个核心分支`;
  const coreFoot = data.core_foot ?? '';
  const coreLabelFit = fitSingleLine(coreLabel, 18, coreMaxW, 13);
  const coreTitleFit = fitSingleLine(coreTitle, 48, coreMaxW, 30);
  const coreSubFit = fitSingleLine(coreSubtitle, 25, coreMaxW, 16);
  const workloadFit = fitSingleLine(workload, 23, coreMaxW, 16);
  const coreFootFit = fitSingleLine(coreFoot, 18, coreMaxW, 13);

  let coreTitleSvg = `<text x="1024" y="596" text-anchor="middle" class="core-title"${coreTitleFit.fontSize < 48 ? ` style="font-size:${coreTitleFit.fontSize}px"` : ''}>${escapeXml(coreTitleFit.text)}</text>`;
  let coreSubY = 648;
  if (coreTitleFit.text.endsWith('…') && String(coreTitle).length > 14) {
    const coreLines = wrapLinesByPx(coreTitle, 30, coreMaxW, 2);
    if (coreLines.length === 2) {
      coreTitleSvg = [
        `<text x="1024" y="568" text-anchor="middle" class="core-title" style="font-size:30px">${escapeXml(coreLines[0])}</text>`,
        `<text x="1024" y="614" text-anchor="middle" class="core-title" style="font-size:30px">${escapeXml(coreLines[1])}</text>`,
      ].join('\n    ');
      coreSubY = 656;
    }
  }

  const legend = data.legend ?? '彩色分支：知识模块';
  const noteLegend = data.note_legend ?? '错题/自检：依据真实作答与错因归因';
  const footer = data.footer ?? '';
  const legendRendered = fittedSvgText(76, 1130, legend, 'footer-strong', 19, 520, 14);
  const noteLegendX = Math.max(488, Math.ceil(76 + legendRendered.visualWidth * 1.06 + 32));
  const footerMaxW = footer ? Math.min(720, Math.max(420, 1972 - noteLegendX - 300)) : 0;
  const footerFit = fitSingleLine(footer, 19, footerMaxW || 1, 14);
  const footerLeft = footer ? 1972 - Math.ceil(footerFit.visualWidth * 1.06) : 1972;
  const noteLegendMaxW = Math.max(180, footerLeft - 32 - noteLegendX);
  const noteLegendRendered = fittedSvgText(noteLegendX, 1130, noteLegend, 'footer', 19, noteLegendMaxW, 14);

  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img" aria-labelledby="map-title map-desc">`,
    `<title id="map-title">${escapeXml(title)}</title>`,
    `<desc id="map-desc">${escapeXml(description)}</desc>`,
    `<defs>
  <filter id="soft-shadow" x="-20%" y="-20%" width="140%" height="150%">
    <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#4D6253" flood-opacity=".065"/>
  </filter>
  <style>
    text { font-family: "Noto Sans CJK SC", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif; fill: #27332D; }
    .eyebrow { font-size: 17px; font-weight: 700; letter-spacing: 2px; fill: #65746B; }
    .main-title { font-size: 50px; font-weight: 700; letter-spacing: 1px; }
    .subtitle { font-size: 22px; fill: #69776E; }
    .status { font-size: 18px; font-weight: 700; fill: #805A48; }
    .number { font-size: 19px; font-weight: 700; fill: #8B9890; }
    .category { font-size: 16px; font-weight: 700; }
    .card-title { font-size: 30px; font-weight: 700; }
    .card-rule { font-size: 22px; font-weight: 500; }
    .card-detail { font-size: 20px; fill: #67746B; }
    .note-label { font-size: 18px; font-weight: 700; fill: #607D6B; }
    .note-label.error { fill: #A36A52; }
    .note-text { font-size: 19px; fill: #5E6961; }
    .fix-text { font-size: 19px; font-weight: 600; fill: #4C6755; }
    .core-small { font-size: 18px; font-weight: 700; letter-spacing: 2px; fill: #BDD0C2; }
    .core-title { font-size: 48px; font-weight: 700; fill: #FFFFFF; }
    .core-subtitle { font-size: 25px; fill: #E0E8E0; }
    .core-count { font-size: 23px; font-weight: 600; fill: #FFFFFF; }
    .core-foot { font-size: 18px; fill: #C0CFC2; }
    .footer { font-size: 19px; fill: #66756A; }
    .footer-strong { font-size: 19px; font-weight: 700; fill: #344338; }
  </style>
</defs>`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="#F6F5F0"/>`,
    '<circle cx="1024" cy="630" r="297" fill="#EDEFE9" opacity=".55"/>',
    svgText(76, 66, eyebrow, 'eyebrow'),
    titleRendered.svg,
    subtitleRendered.svg,
    `<rect x="${statusX}" y="87" width="${statusW}" height="45" rx="22.5" fill="#F3E7DF"/>`,
    svgText(statusX + 28, 117, statusFit.text, 'status', statusFit.fontSize < 18 ? `style="font-size:${statusFit.fontSize}px"` : ''),
    '<line x1="76" y1="183" x2="1972" y2="183" stroke="#D8DFD7" stroke-width="1.5"/>',
  ];

  // 连接曲线先画在卡片下层
  for (const side of ['left', 'right'] as const) {
    const items = sides[side];
    const rows = ROWS[items.length];
    items.forEach((item, j) => {
      const targetY = rows[j] + Math.floor(CARD_H / 2);
      const sourceY = sourceYFor(items.length, j);
      const sourceX = side === 'left' ? 772 : 1276;
      const targetX = side === 'left' ? 670 : 1378;
      const ctrl1X = side === 'left' ? 704 : 1344;
      const ctrl2X = side === 'left' ? 726 : 1322;
      const pathD = `M ${sourceX} ${sourceY} C ${ctrl1X} ${sourceY}, ${ctrl2X} ${targetY}, ${targetX} ${targetY}`;
      const [accent] = colors.get(item.category) ?? PALETTE[0];
      out.push(
        `<path d="${pathD}" fill="none" stroke="${accent}" stroke-width="3.4" stroke-linecap="round" opacity=".8"/>`,
      );
      out.push(`<circle cx="${targetX}" cy="${targetY}" r="5.5" fill="${accent}"/>`);
    });
  }

  // 中心概念卡
  out.push(
    '<rect x="772" y="473" width="504" height="314" rx="34" fill="#293A30" filter="url(#soft-shadow)"/>',
    '<circle cx="1024" cy="509" r="4" fill="#91B49B"/>',
    `<text x="1024" y="520" text-anchor="middle" class="core-small"${coreLabelFit.fontSize < 18 ? ` style="font-size:${coreLabelFit.fontSize}px"` : ''}>${escapeXml(coreLabelFit.text)}</text>`,
    coreTitleSvg,
    `<text x="1024" y="${coreSubY}" text-anchor="middle" class="core-subtitle"${coreSubFit.fontSize < 25 ? ` style="font-size:${coreSubFit.fontSize}px"` : ''}>${escapeXml(coreSubFit.text)}</text>`,
    '<line x1="846" y1="682" x2="1202" y2="682" stroke="#799183" stroke-width="1.5"/>',
    `<text x="1024" y="721" text-anchor="middle" class="core-count"${workloadFit.fontSize < 23 ? ` style="font-size:${workloadFit.fontSize}px"` : ''}>${escapeXml(workloadFit.text)}</text>`,
    `<text x="1024" y="757" text-anchor="middle" class="core-foot"${coreFootFit.fontSize < 18 ? ` style="font-size:${coreFootFit.fontSize}px"` : ''}>${escapeXml(coreFootFit.text)}</text>`,
  );

  // 左右分支卡片
  const sideConfigs: Array<{ side: 'left' | 'right'; x: number; offset: number }> = [
    { side: 'left', x: 74, offset: 1 },
    { side: 'right', x: 1378, offset: sides.left.length + 1 },
  ];
  for (const { side, x, offset } of sideConfigs) {
    const items = sides[side];
    const rows = ROWS[items.length];
    items.forEach((item, j) => {
      out.push(renderCard(item, x, rows[j], offset + j, colors));
    });
  }

  // 页脚图例与下一步提示
  out.push(
    '<line x1="76" y1="1095" x2="1972" y2="1095" stroke="#D8DFD7" stroke-width="1.5"/>',
    legendRendered.svg,
    noteLegendRendered.svg,
    footer
      ? `<text x="1972" y="1130" text-anchor="end" class="footer"${footerFit.fontSize < 19 ? ` style="font-size:${footerFit.fontSize}px"` : ''}>${escapeXml(footerFit.text)}</text>`
      : '',
    '</svg>',
  );

  return `${out.join('\n')}\n`;
}

/**
 * 读取 JSON 并渲染导出复盘思维导图 SVG 到指定路径。
 */
export function writeSummaryMapSvg(
  inputPath: string,
  outputPath: string,
): { output: string; bytes: number } {
  const resolvedInput = path.resolve(inputPath);
  const resolvedOutput = path.resolve(outputPath);
  const raw = fs.readFileSync(resolvedInput, 'utf8').replace(/^\uFEFF/, '');
  const svg = renderValidatedMap(validateSummaryMapInput(JSON.parse(raw)));
  fs.mkdirSync(path.dirname(resolvedOutput), { recursive: true });
  fs.writeFileSync(resolvedOutput, svg, 'utf8');
  return {
    output: resolvedOutput,
    bytes: Buffer.byteLength(svg, 'utf8'),
  };
}
