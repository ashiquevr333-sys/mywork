import type {
  BulletMarkerStyle,
  DateFormatStyle,
  LetterBlocksLayout,
  LetterColors,
  LetterDocument,
  LetterFontFamily,
  NumberingMarkerStyle,
  TextCaseMode,
} from '../types/letter';
import { buildGoogleFontCss } from './googleFonts';

export interface TextSpan {
  text: string;
  bold: boolean;
  italic: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  subscript?: boolean;
  superscript?: boolean;
  highlightColor?: string;
  href?: string;
}

export interface ParsedLine {
  kind: 'empty' | 'bullet' | 'numbered' | 'paragraph';
  prefix?: string;
  indentLevel?: number;
  spans: TextSpan[];
}

const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatLetterDate(dateIso: string, style: DateFormatStyle): string {
  if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    return dateIso || '';
  }

  const [yearStr, monthStr, dayStr] = dateIso.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;
  const dayNum = Number(dayStr);
  const monthName = MONTHS_FULL[monthIdx] ?? monthStr;

  switch (style) {
    case 'dd-mm-yyyy':
      return `${dayStr}-${monthStr}-${yearStr}`;
    case 'dd-month-yyyy':
      return `${dayNum} ${monthName} ${year}`;
    case 'month-dd-yyyy':
      return `${monthName} ${dayNum}, ${year}`;
    case 'iso':
      return dateIso;
    default:
      return `${dayNum} ${monthName} ${year}`;
  }
}

export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function normalizeLinkHref(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  if (/^(javascript|data|vbscript):/i.test(trimmed)) {
    return undefined;
  }

  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) {
    return trimmed;
  }

  if (/^www\./i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  if (/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(trimmed)) {
    return `mailto:${trimmed}`;
  }

  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/[^\s]*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return undefined;
}

interface SpanStyleContext {
  bold: boolean;
  italic: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  subscript?: boolean;
  superscript?: boolean;
  highlightColor?: string;
  href?: string;
}

function makeSpan(text: string, ctx: SpanStyleContext): TextSpan {
  return {
    text,
    bold: ctx.bold,
    italic: ctx.italic,
    ...(ctx.underline ? { underline: true } : {}),
    ...(ctx.strikethrough ? { strikethrough: true } : {}),
    ...(ctx.subscript ? { subscript: true } : {}),
    ...(ctx.superscript ? { superscript: true } : {}),
    ...(ctx.highlightColor ? { highlightColor: ctx.highlightColor } : {}),
    ...(ctx.href ? { href: ctx.href } : {}),
  };
}

function parseEmphasisSpans(
  line: string,
  href?: string,
  ctx: SpanStyleContext = { bold: false, italic: false, href },
  depth = 0
): TextSpan[] {
  if (!line) return [makeSpan('', ctx)];
  if (depth > 5) return [makeSpan(line, ctx)];

  const spans: TextSpan[] = [];
  const tokenRegex =
    /(\*\*\*[^\n*]+?\*\*\*|\*\*[^\n*]+?\*\*|\*[^\n*]+?\*|__[^\n_]+?__|~~[^\n~]+?~~|==(?:\[#[0-9A-Fa-f]{6}\])?[^\n=]+?==|~[^\s~\n][^~\n]*?~|\^[^\s^\n][^^\n]*?\^)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      spans.push(makeSpan(line.slice(lastIndex, match.index), ctx));
    }

    const token = match[0];
    if (token.startsWith('***') && token.endsWith('***') && token.length > 6) {
      spans.push(
        ...parseEmphasisSpans(
          token.slice(3, -3),
          href,
          { ...ctx, bold: true, italic: true },
          depth + 1
        )
      );
    } else if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      spans.push(
        ...parseEmphasisSpans(
          token.slice(2, -2),
          href,
          { ...ctx, bold: true },
          depth + 1
        )
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      spans.push(
        ...parseEmphasisSpans(
          token.slice(1, -1),
          href,
          { ...ctx, italic: true },
          depth + 1
        )
      );
    } else if (token.startsWith('__') && token.endsWith('__') && token.length > 4) {
      spans.push(
        ...parseEmphasisSpans(
          token.slice(2, -2),
          href,
          { ...ctx, underline: true },
          depth + 1
        )
      );
    } else if (token.startsWith('~~') && token.endsWith('~~') && token.length > 4) {
      spans.push(
        ...parseEmphasisSpans(
          token.slice(2, -2),
          href,
          { ...ctx, strikethrough: true },
          depth + 1
        )
      );
    } else if (token.startsWith('==') && token.endsWith('==') && token.length > 4) {
      const inner = token.slice(2, -2);
      const colorMatch = inner.match(/^\[(#[0-9A-Fa-f]{6})\]([\s\S]+)$/);
      const hlColor = colorMatch ? colorMatch[1] : '#FEF08A';
      const hlText = colorMatch ? colorMatch[2] : inner;
      spans.push(
        ...parseEmphasisSpans(
          hlText,
          href,
          { ...ctx, highlightColor: hlColor },
          depth + 1
        )
      );
    } else if (token.startsWith('~') && token.endsWith('~') && token.length > 2) {
      spans.push(
        ...parseEmphasisSpans(
          token.slice(1, -1),
          href,
          { ...ctx, subscript: true, superscript: false },
          depth + 1
        )
      );
    } else if (token.startsWith('^') && token.endsWith('^') && token.length > 2) {
      spans.push(
        ...parseEmphasisSpans(
          token.slice(1, -1),
          href,
          { ...ctx, superscript: true, subscript: false },
          depth + 1
        )
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    spans.push(makeSpan(line.slice(lastIndex), ctx));
  }

  return spans.length > 0 ? spans : [makeSpan(line, ctx)];
}

function splitTrailingPunctuation(rawUrl: string): { clean: string; trailing: string } {
  let clean = rawUrl;
  let trailing = '';

  while (clean.length > 0 && /[.,;:!?)]$/.test(clean)) {
    const lastChar = clean[clean.length - 1];
    if (lastChar === ')') {
      const openCount = (clean.match(/\(/g) || []).length;
      const closeCount = (clean.match(/\)/g) || []).length;
      if (closeCount <= openCount) break;
    }
    trailing = lastChar + trailing;
    clean = clean.slice(0, -1);
  }

  return { clean, trailing };
}

export function parseInlineSpans(line: string): TextSpan[] {
  if (!line) return [{ text: '', bold: false, italic: false }];

  const linkRegex =
    /(\[[^\]]+\]\([^)\s]+\)|https?:\/\/[^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)*|www\.[^\s<>()]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;

  const spans: TextSpan[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = linkRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      spans.push(...parseEmphasisSpans(line.slice(lastIndex, match.index)));
    }

    const token = match[0];
    if (token.startsWith('[') && token.includes('](') && token.endsWith(')')) {
      const splitIdx = token.indexOf('](');
      const label = token.slice(1, splitIdx);
      const rawUrl = token.slice(splitIdx + 2, -1);
      const href = normalizeLinkHref(rawUrl);
      spans.push(...parseEmphasisSpans(label, href));
    } else {
      const { clean, trailing } = splitTrailingPunctuation(token);
      const href = normalizeLinkHref(clean);
      spans.push(...parseEmphasisSpans(clean, href));
      if (trailing) {
        spans.push(...parseEmphasisSpans(trailing));
      }
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    spans.push(...parseEmphasisSpans(line.slice(lastIndex)));
  }

  return spans.length > 0 ? spans : [{ text: line, bold: false, italic: false }];
}

const BULLET_CHAR_PATTERN =
  '(?:[-•◦▪▫□■●○◆◇❖✦✧★☆✪➢➤➔➜▸▹►▶▲✓✔✗✕♦♠♣♥※§¶†‡‣⁃→⇒]|\\p{So})\\uFE0F?';
const BULLET_LINE_REGEX = new RegExp(`^([ \\t]*)(${BULLET_CHAR_PATTERN})\\s+(.*)$`, 'u');
const NUMBERED_LINE_REGEX =
  /^([ \t]*)((?:\d+|[A-Za-z]|[ivxlcdmIVXLCDM]+)\)|\d+\.)\s+(.*)$/;

function computeIndentLevel(leadingWhitespace: string): number {
  if (!leadingWhitespace) return 0;
  const normalized = leadingWhitespace.replace(/\t/g, '  ');
  return Math.min(6, Math.floor(normalized.length / 2));
}

export function parseRichLines(bodyContent: string): ParsedLine[] {
  const rawLines = bodyContent.replace(/\r\n/g, '\n').split('\n');

  return rawLines.map((raw): ParsedLine => {
    const trimmed = raw.trim();
    if (!trimmed) {
      return { kind: 'empty', spans: [] };
    }

    const bulletMatch = raw.match(BULLET_LINE_REGEX);
    if (bulletMatch) {
      const indentLevel = computeIndentLevel(bulletMatch[1]);
      const symbol = bulletMatch[2] === '-' ? '•' : bulletMatch[2];
      return {
        kind: 'bullet',
        prefix: symbol,
        ...(indentLevel > 0 ? { indentLevel } : {}),
        spans: parseInlineSpans(bulletMatch[3]),
      };
    }

    const numMatch = raw.match(NUMBERED_LINE_REGEX);
    if (numMatch) {
      const indentLevel = computeIndentLevel(numMatch[1]);
      return {
        kind: 'numbered',
        prefix: numMatch[2],
        ...(indentLevel > 0 ? { indentLevel } : {}),
        spans: parseInlineSpans(numMatch[3]),
      };
    }

    const leadingMatch = raw.match(/^([ \t]*)(.*)$/);
    const indentLevel = leadingMatch ? computeIndentLevel(leadingMatch[1]) : 0;
    const content = leadingMatch && indentLevel > 0 ? leadingMatch[2] : raw;

    return {
      kind: 'paragraph',
      ...(indentLevel > 0 ? { indentLevel } : {}),
      spans: parseInlineSpans(content),
    };
  });
}

export function clampPercentage(value: number, min = 5, max = 95): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value * 10) / 10));
}

export function getLetterFontCss(family: LetterFontFamily): string {
  return buildGoogleFontCss(family);
}

export function buildExportFileName(subjectHeading: string, dateIso: string, ext: 'pdf' | 'png'): string {
  const cleanHeading = (subjectHeading || 'school-letter')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const base = cleanHeading || 'school-letter';
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(dateIso) ? dateIso : 'letter';
  return `zeeque-${base}-${datePart}.${ext}`;
}

export const DEFAULT_LETTER_COLORS: LetterColors = {
  refNumber: '#1E293B',
  date: '#1E293B',
  recipient: '#0F172A',
  subjectHeading: '#0F172A',
  salutation: '#0F172A',
  bodyContent: '#0F172A',
  signatory: '#0F172A',
};

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function computeDefaultBlockLayout(
  doc: Pick<LetterDocument, 'margins' | 'recipientBlock' | 'subjectHeading' | 'extraHeadings' | 'typography'>
): LetterBlocksLayout {
  const leftPct = round1((doc.margins.leftMm / 210) * 100);
  const widthPct = round1(Math.max(25, ((210 - doc.margins.leftMm - doc.margins.rightMm) / 210) * 100));
  const topMm = doc.margins.topMm;
  const lineMm = (doc.typography.fontSizePt * (25.4 / 72)) * doc.typography.lineHeight;

  let cursorMm = topMm;
  const refPos = { xPercent: leftPct, yPercent: round1((cursorMm / 297) * 100) };
  const datePos = {
    xPercent: round1(Math.min(82, Math.max(leftPct + 35, ((210 - doc.margins.rightMm) / 210) * 100 - 19.5))),
    yPercent: round1((cursorMm / 297) * 100),
  };

  cursorMm += lineMm * 1.45;
  const recipientPos = {
    xPercent: leftPct,
    yPercent: round1((cursorMm / 297) * 100),
    widthPercent: widthPct,
  };

  if (doc.recipientBlock.trim()) {
    const recLines = doc.recipientBlock.replace(/\r\n/g, '\n').split('\n').length;
    cursorMm += recLines * lineMm * 0.95 + lineMm * 0.7;
  }

  const subjectPos = {
    xPercent: leftPct,
    yPercent: round1((cursorMm / 297) * 100),
    widthPercent: widthPct,
  };

  if (doc.subjectHeading.trim()) {
    const hLines = Math.max(1, doc.subjectHeading.replace(/\r\n/g, '\n').split('\n').length);
    const hLineMm = ((doc.typography.headingFontSizePt || doc.typography.fontSizePt * 1.08) * (25.4 / 72)) * 1.45;
    cursorMm += hLines * hLineMm + lineMm * 0.5;
  }

  for (const extra of doc.extraHeadings ?? []) {
    if (!extra.text.trim()) continue;
    const eLines = Math.max(1, extra.text.replace(/\r\n/g, '\n').split('\n').length);
    const eLineMm = ((extra.fontSizePt || doc.typography.headingFontSizePt || doc.typography.fontSizePt * 1.08) * (25.4 / 72)) * 1.45;
    const extraStartMm = (extra.position.yPercent / 100) * 297;
    cursorMm = Math.max(cursorMm, extraStartMm) + eLines * eLineMm + lineMm * 0.65;
  }

  const bodyPos = {
    xPercent: leftPct,
    yPercent: round1(Math.min(80, (cursorMm / 297) * 100)),
    widthPercent: widthPct,
  };

  return {
    refNumber: refPos,
    date: datePos,
    recipient: recipientPos,
    subjectHeading: subjectPos,
    bodyContent: bodyPos,
  };
}

export function getEffectiveLayout(doc: LetterDocument): LetterBlocksLayout {
  const defaults = computeDefaultBlockLayout(doc);
  if (!doc.layout) return defaults;
  return {
    refNumber: { ...defaults.refNumber, ...(doc.layout.refNumber ?? {}) },
    date: { ...defaults.date, ...(doc.layout.date ?? {}) },
    recipient: { ...defaults.recipient, ...(doc.layout.recipient ?? {}) },
    subjectHeading: { ...defaults.subjectHeading, ...(doc.layout.subjectHeading ?? {}) },
    bodyContent: { ...defaults.bodyContent, ...(doc.layout.bodyContent ?? {}) },
    ...(doc.layout.bodyPages ? { bodyPages: doc.layout.bodyPages } : {}),
  };
}

export function getEffectiveColors(doc: LetterDocument): LetterColors {
  return {
    ...DEFAULT_LETTER_COLORS,
    ...(doc.colors ?? {}),
  };
}

function toRoman(num: number): string {
  const pairs: Array<[number, string]> = [
    [1000, 'm'],
    [900, 'cm'],
    [500, 'd'],
    [400, 'cd'],
    [100, 'c'],
    [90, 'xc'],
    [50, 'l'],
    [40, 'xl'],
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i'],
  ];
  let rem = Math.max(1, num);
  let res = '';
  for (const [val, sym] of pairs) {
    while (rem >= val) {
      res += sym;
      rem -= val;
    }
  }
  return res;
}

function toAlpha(num: number): string {
  let n = Math.max(1, num);
  let res = '';
  while (n > 0) {
    const mod = (n - 1) % 26;
    res = String.fromCharCode(97 + mod) + res;
    n = Math.floor((n - mod) / 26);
  }
  return res;
}

export function formatListMarker(index1Based: number, style: NumberingMarkerStyle): string {
  switch (style) {
    case 'decimal':
      return `${index1Based}.`;
    case 'decimal-paren':
      return `${index1Based})`;
    case 'upper-alpha':
      return `${toAlpha(index1Based).toUpperCase()})`;
    case 'lower-alpha':
      return `${toAlpha(index1Based)})`;
    case 'upper-roman':
      return `${toRoman(index1Based).toUpperCase()})`;
    case 'lower-roman':
      return `${toRoman(index1Based)})`;
    default:
      return `${index1Based}.`;
  }
}

const ANY_LIST_PREFIX_REGEX = new RegExp(
  `^([ \\t]*)(?:${BULLET_CHAR_PATTERN}|(?:\\d+|[A-Za-z]|[ivxlcdmIVXLCDM]+)\\)|\\d+\\.)\\s+`,
  'u'
);

function getSelectedLineRange(
  text: string,
  selectionStart: number,
  selectionEnd: number
): { normalized: string; blockStart: number; blockEnd: number; lines: string[] } {
  const normalized = text.replace(/\r\n/g, '\n');
  const safeStart = Math.max(0, Math.min(selectionStart, normalized.length));
  const safeEnd = Math.max(safeStart, Math.min(selectionEnd, normalized.length));
  const blockStart = normalized.lastIndexOf('\n', safeStart - 1) + 1;
  let blockEnd = normalized.indexOf('\n', safeEnd);
  if (blockEnd === -1) blockEnd = normalized.length;
  const selectedBlock = normalized.slice(blockStart, blockEnd);
  return {
    normalized,
    blockStart,
    blockEnd,
    lines: selectedBlock.split('\n'),
  };
}

/**
 * Toggles bullet or numbered prefixes on the selected lines, preserving indentation and supporting custom marker styles.
 */
export function toggleListPrefixOnLines(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  mode: 'bullet' | 'numbered',
  bulletStyle: BulletMarkerStyle = '-',
  numberingStyle: NumberingMarkerStyle = 'decimal'
): { text: string; selectionStart: number; selectionEnd: number } {
  const { normalized, blockStart, blockEnd, lines } = getSelectedLineRange(
    text,
    selectionStart,
    selectionEnd
  );

  const isBulletMatch = (line: string) => BULLET_LINE_REGEX.test(line);
  const isNumberedMatch = (line: string) => NUMBERED_LINE_REGEX.test(line);

  const nonEmptyLines = lines.filter((l) => l.trim().length > 0);
  const allAlreadyTargetMode =
    nonEmptyLines.length > 0 &&
    nonEmptyLines.every((l) => (mode === 'bullet' ? isBulletMatch(l) : isNumberedMatch(l)));

  const sameExactBulletStyle =
    mode === 'bullet' &&
    allAlreadyTargetMode &&
    nonEmptyLines.every((l) => {
      const m = l.match(BULLET_LINE_REGEX);
      if (!m) return false;
      const cur = m[2];
      if (bulletStyle === '-') return cur === '-' || cur === '•';
      return cur === bulletStyle;
    });

  const sameExactNumberStyle =
    mode === 'numbered' &&
    allAlreadyTargetMode &&
    nonEmptyLines.every((l, idx) => {
      const m = l.match(NUMBERED_LINE_REGEX);
      return m ? m[2] === formatListMarker(idx + 1, numberingStyle) : false;
    });

  const shouldRemove =
    mode === 'bullet' ? sameExactBulletStyle : sameExactNumberStyle;

  let numCounter = 1;
  const transformed = lines.map((line) => {
    const indentMatch = line.match(/^([ \t]*)/);
    const indent = indentMatch ? indentMatch[1] : '';
    const strippedBody = line.replace(ANY_LIST_PREFIX_REGEX, '').replace(/^[ \t]*/, '');
    if (shouldRemove) {
      return `${indent}${strippedBody}`;
    }
    if (!line.trim() && lines.length > 1) {
      return line;
    }
    if (mode === 'bullet') {
      return `${indent}${bulletStyle} ${strippedBody}`;
    }
    const marker = formatListMarker(numCounter, numberingStyle);
    numCounter += 1;
    return `${indent}${marker} ${strippedBody}`;
  });

  const replacement = transformed.join('\n');
  const nextText = normalized.slice(0, blockStart) + replacement + normalized.slice(blockEnd);

  return {
    text: nextText,
    selectionStart: blockStart,
    selectionEnd: blockStart + replacement.length,
  };
}

/**
 * Formats selected lines as a multilevel list using each line's indentation depth (0 -> 1./•, 1 -> a)/◦, 2 -> i)/▪).
 */
export function applyMultilevelListOnLines(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  preset: 'numbered' | 'bullet' = 'numbered'
): { text: string; selectionStart: number; selectionEnd: number } {
  const { normalized, blockStart, blockEnd, lines } = getSelectedLineRange(
    text,
    selectionStart,
    selectionEnd
  );

  const counters = new Map<number, number>();
  const bulletCycle: BulletMarkerStyle[] = ['•', '◦', '▪', '➢', '✓', '◆'];
  const numberCycle: NumberingMarkerStyle[] = [
    'decimal',
    'lower-alpha',
    'lower-roman',
    'decimal-paren',
    'upper-alpha',
    'upper-roman',
  ];

  const transformed = lines.map((line) => {
    if (!line.trim()) return line;
    const indentMatch = line.match(/^([ \t]*)/);
    const rawIndent = indentMatch ? indentMatch[1] : '';
    const level = computeIndentLevel(rawIndent);
    const strippedBody = line.replace(ANY_LIST_PREFIX_REGEX, '').replace(/^[ \t]*/, '');

    // Reset deeper counters whenever a parent level advances
    for (const k of Array.from(counters.keys())) {
      if (k > level) counters.delete(k);
    }

    if (preset === 'bullet') {
      const sym = bulletCycle[level % bulletCycle.length];
      return `${'  '.repeat(level)}${sym} ${strippedBody}`;
    }

    const nextCount = (counters.get(level) ?? 0) + 1;
    counters.set(level, nextCount);
    const marker = formatListMarker(nextCount, numberCycle[level % numberCycle.length]);
    return `${'  '.repeat(level)}${marker} ${strippedBody}`;
  });

  const replacement = transformed.join('\n');
  const nextText = normalized.slice(0, blockStart) + replacement + normalized.slice(blockEnd);

  return {
    text: nextText,
    selectionStart: blockStart,
    selectionEnd: blockStart + replacement.length,
  };
}

/**
 * Increases or decreases indentation (2 spaces per level, clamped 0..6) on lines overlapping the selection.
 */
export function adjustIndentOnLines(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  delta: 1 | -1
): { text: string; selectionStart: number; selectionEnd: number } {
  const { normalized, blockStart, blockEnd, lines } = getSelectedLineRange(
    text,
    selectionStart,
    selectionEnd
  );

  const transformed = lines.map((line) => {
    if (!line.trim()) return line;
    if (delta === 1) {
      const currentLevel = computeIndentLevel(line.match(/^([ \t]*)/)?.[1] ?? '');
      if (currentLevel >= 6) return line;
      return `  ${line}`;
    }
    if (line.startsWith('  ')) return line.slice(2);
    if (line.startsWith('\t') || line.startsWith(' ')) return line.slice(1);
    return line;
  });

  const replacement = transformed.join('\n');
  const nextText = normalized.slice(0, blockStart) + replacement + normalized.slice(blockEnd);

  return {
    text: nextText,
    selectionStart: blockStart,
    selectionEnd: blockStart + replacement.length,
  };
}

/**
 * Removes any bullet or numbered list prefix and leading list indentation from selected lines.
 */
export function clearListPrefixOnLines(
  text: string,
  selectionStart: number,
  selectionEnd: number
): { text: string; selectionStart: number; selectionEnd: number } {
  const { normalized, blockStart, blockEnd, lines } = getSelectedLineRange(
    text,
    selectionStart,
    selectionEnd
  );

  const transformed = lines.map((line) => {
    if (!line.trim()) return line;
    return line.replace(ANY_LIST_PREFIX_REGEX, '').replace(/^[ \t]*/, '');
  });

  const replacement = transformed.join('\n');
  const nextText = normalized.slice(0, blockStart) + replacement + normalized.slice(blockEnd);

  return {
    text: nextText,
    selectionStart: blockStart,
    selectionEnd: blockStart + replacement.length,
  };
}

/**
 * Sets selected lines to a specific bullet list level (0..5) with matching indentation and marker.
 */
export function setListLevelOnLines(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  level: number,
  customBullet?: BulletMarkerStyle
): { text: string; selectionStart: number; selectionEnd: number } {
  const { normalized, blockStart, blockEnd, lines } = getSelectedLineRange(
    text,
    selectionStart,
    selectionEnd
  );

  const targetLevel = Math.max(0, Math.min(5, Math.round(level)));
  const bulletCycle: BulletMarkerStyle[] = ['•', '◦', '▪', '➢', '✓', '◆'];
  const marker =
    customBullet && customBullet.trim()
      ? customBullet.trim()
      : bulletCycle[targetLevel % bulletCycle.length];
  const indent = '  '.repeat(targetLevel);

  const transformed = lines.map((line) => {
    if (!line.trim()) return line;
    const strippedBody = line.replace(ANY_LIST_PREFIX_REGEX, '').replace(/^[ \t]*/, '');
    return `${indent}${marker} ${strippedBody}`;
  });

  const replacement = transformed.join('\n');
  const nextText = normalized.slice(0, blockStart) + replacement + normalized.slice(blockEnd);

  return {
    text: nextText,
    selectionStart: blockStart,
    selectionEnd: blockStart + replacement.length,
  };
}

/**
 * Sorts lines alphabetically (A-Z or Z-A). Sorts selected lines if >1 line selected, otherwise sorts the whole block.
 */
export function sortLinesInText(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  order: 'asc' | 'desc' = 'asc'
): { text: string; selectionStart: number; selectionEnd: number } {
  const normalized = text.replace(/\r\n/g, '\n');
  const hasMultiLineSelection =
    selectionEnd > selectionStart &&
    normalized.slice(selectionStart, selectionEnd).includes('\n');

  const rangeStart = hasMultiLineSelection ? selectionStart : 0;
  const rangeEnd = hasMultiLineSelection ? selectionEnd : normalized.length;

  const { blockStart, blockEnd, lines } = getSelectedLineRange(
    normalized,
    rangeStart,
    rangeEnd
  );

  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  if (nonEmpty.length < 2) {
    return { text: normalized, selectionStart, selectionEnd };
  }

  const stripPrefixForSort = (line: string) =>
    line.replace(ANY_LIST_PREFIX_REGEX, '').trim();

  const sorted = [...nonEmpty].sort((a, b) => {
    const cmp = stripPrefixForSort(a).localeCompare(stripPrefixForSort(b), undefined, {
      numeric: true,
      sensitivity: 'base',
    });
    return order === 'asc' ? cmp : -cmp;
  });

  // If lines were numbered (e.g. 1., 2.), keep clean sequential re-numbering
  const allNumbered = sorted.every((l) => /^\s*\d+\.\s+/.test(l));
  const finalLines = allNumbered
    ? sorted.map((l, idx) => l.replace(/^([ \t]*)\d+\.\s+/, `$1${idx + 1}. `))
    : sorted;

  const emptyCount = lines.length - nonEmpty.length;
  const replacement =
    finalLines.join('\n') + (emptyCount > 0 ? '\n'.repeat(emptyCount) : '');
  const nextText =
    normalized.slice(0, blockStart) + replacement + normalized.slice(blockEnd);

  return {
    text: nextText,
    selectionStart: blockStart,
    selectionEnd: blockStart + replacement.length,
  };
}

export const FONT_SIZE_STEPS = [
  6, 7, 8, 9, 9.5, 10, 10.5, 11, 11.5, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36,
];

/**
 * Steps a font size in pt up or down using the standard Word-like size scale.
 */
export function stepFontSizePt(currentPt: number, delta: 1 | -1): number {
  const safe = Number.isFinite(currentPt) ? currentPt : 11;
  if (delta === 1) {
    const next = FONT_SIZE_STEPS.find((s) => s > safe + 0.05);
    return next ?? FONT_SIZE_STEPS[FONT_SIZE_STEPS.length - 1];
  }
  const prev = [...FONT_SIZE_STEPS].reverse().find((s) => s < safe - 0.05);
  return prev ?? FONT_SIZE_STEPS[0];
}

/**
 * Toggles inline emphasis markers (`**` or `*`) around a non-empty text selection.
 */
export function toggleInlineMarkerOnSelection(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  marker: '**' | '*'
): { text: string; selectionStart: number; selectionEnd: number } {
  return toggleExtendedInlineMarker(text, selectionStart, selectionEnd, marker, marker);
}

/**
 * Toggles any symmetric or asymmetric inline formatting marker (e.g. `__`, `~~`, `~`, `^`, `==[#FEF08A]`/`==`) around selected text.
 */
export function toggleExtendedInlineMarker(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  prefix: string,
  suffix: string = prefix
): { text: string; selectionStart: number; selectionEnd: number } {
  const safeStart = Math.max(0, Math.min(selectionStart, text.length));
  const safeEnd = Math.max(safeStart, Math.min(selectionEnd, text.length));
  if (safeStart === safeEnd) {
    return { text, selectionStart: safeStart, selectionEnd: safeEnd };
  }

  const pLen = prefix.length;
  const sLen = suffix.length;
  const selected = text.slice(safeStart, safeEnd);

  // Case 1: markers sit just outside the selection
  const before = text.slice(Math.max(0, safeStart - pLen), safeStart);
  const after = text.slice(safeEnd, safeEnd + sLen);
  const extraBefore = text.slice(Math.max(0, safeStart - pLen - 1), safeStart);
  const extraAfter = text.slice(safeEnd, safeEnd + sLen + 1);
  if (
    before === prefix &&
    after === suffix &&
    !(prefix === '*' && extraBefore === '**' && extraAfter === '**') &&
    !(prefix === '~' && extraBefore === '~~' && extraAfter === '~~')
  ) {
    const nextText =
      text.slice(0, safeStart - pLen) + selected + text.slice(safeEnd + sLen);
    return {
      text: nextText,
      selectionStart: safeStart - pLen,
      selectionEnd: safeEnd - pLen,
    };
  }

  // Case 2: selection itself includes the surrounding markers
  if (
    selected.length > pLen + sLen &&
    selected.startsWith(prefix) &&
    selected.endsWith(suffix) &&
    !(prefix === '*' && selected.startsWith('**') && selected.endsWith('**')) &&
    !(prefix === '~' && selected.startsWith('~~') && selected.endsWith('~~'))
  ) {
    const unwrapped = selected.slice(pLen, -sLen);
    const nextText = text.slice(0, safeStart) + unwrapped + text.slice(safeEnd);
    return {
      text: nextText,
      selectionStart: safeStart,
      selectionEnd: safeStart + unwrapped.length,
    };
  }

  const nextText = text.slice(0, safeStart) + prefix + selected + suffix + text.slice(safeEnd);
  return {
    text: nextText,
    selectionStart: safeStart + pLen,
    selectionEnd: safeEnd + pLen,
  };
}

function applyCaseTransform(raw: string, mode: TextCaseMode): string {
  switch (mode) {
    case 'lower':
      return raw.toLowerCase();
    case 'upper':
      return raw.toUpperCase();
    case 'title':
      return raw
        .toLowerCase()
        .replace(/(^|[\s([{"'/-])([a-z\u00C0-\u024F])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
    case 'sentence':
      return raw
        .toLowerCase()
        .replace(/(^\s*|[.!?]\s+|\n\s*)([a-z\u00C0-\u024F])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
    case 'toggle':
      return Array.from(raw)
        .map((ch) => {
          const upper = ch.toUpperCase();
          const lower = ch.toLowerCase();
          if (ch === upper && ch !== lower) return lower;
          if (ch === lower && ch !== upper) return upper;
          return ch;
        })
        .join('');
    default:
      return raw;
  }
}

/**
 * Converts text case on the active selection, or across the whole string if nothing is selected.
 */
export function transformTextCase(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  mode: TextCaseMode
): { text: string; selectionStart: number; selectionEnd: number } {
  const safeStart = Math.max(0, Math.min(selectionStart, text.length));
  const safeEnd = Math.max(safeStart, Math.min(selectionEnd, text.length));
  const hasSelection = safeEnd > safeStart;
  const targetStart = hasSelection ? safeStart : 0;
  const targetEnd = hasSelection ? safeEnd : text.length;
  const slice = text.slice(targetStart, targetEnd);
  const converted = applyCaseTransform(slice, mode);
  const nextText = text.slice(0, targetStart) + converted + text.slice(targetEnd);
  return {
    text: nextText,
    selectionStart: targetStart,
    selectionEnd: targetStart + converted.length,
  };
}

function unwrapFormattingMarkers(raw: string): string {
  let out = raw;
  let prev = '';
  // Iteratively unwrap outer/nested markers cleanly without corrupting plain characters
  for (let i = 0; i < 4 && out !== prev; i++) {
    prev = out;
    out = out
      .replace(/\*\*\*([^\n*]+?)\*\*\*/g, '$1')
      .replace(/\*\*([^\n*]+?)\*\*/g, '$1')
      .replace(/\*([^\n*]+?)\*/g, '$1')
      .replace(/__([^\n_]+?)__/g, '$1')
      .replace(/~~([^\n~]+?)~~/g, '$1')
      .replace(/==(?:\[#[0-9A-Fa-f]{6}\])?([^\n=]+?)==/g, '$1')
      .replace(/~([^\s~\n][^~\n]*?)~/g, '$1')
      .replace(/\^([^\s^\n][^^\n]*?)\^/g, '$1');
  }
  return out;
}

/**
 * Removes inline formatting markers from selected text, or across the entire string if nothing is selected.
 */
export function stripInlineFormatting(
  text: string,
  selectionStart: number,
  selectionEnd: number
): { text: string; selectionStart: number; selectionEnd: number } {
  const safeStart = Math.max(0, Math.min(selectionStart, text.length));
  const safeEnd = Math.max(safeStart, Math.min(selectionEnd, text.length));
  const hasSelection = safeEnd > safeStart;
  const targetStart = hasSelection ? safeStart : 0;
  const targetEnd = hasSelection ? safeEnd : text.length;
  const stripped = unwrapFormattingMarkers(text.slice(targetStart, targetEnd));
  const nextText = text.slice(0, targetStart) + stripped + text.slice(targetEnd);
  return {
    text: nextText,
    selectionStart: targetStart,
    selectionEnd: targetStart + stripped.length,
  };
}

/**
 * Inserts a symbol or special character at the current cursor/selection range.
 */
export function insertSymbolAtSelection(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  symbol: string
): { text: string; selectionStart: number; selectionEnd: number } {
  const safeStart = Math.max(0, Math.min(selectionStart, text.length));
  const safeEnd = Math.max(safeStart, Math.min(selectionEnd, text.length));
  const nextText = text.slice(0, safeStart) + symbol + text.slice(safeEnd);
  const nextCursor = safeStart + symbol.length;
  return {
    text: nextText,
    selectionStart: nextCursor,
    selectionEnd: nextCursor,
  };
}

/**
 * Resizes a horizontal text box width from either its left or right edge within A4 bounds.
 */
export function resizeBoxHorizontal(
  xPercent: number,
  widthPercent: number,
  edge: 'left' | 'right',
  pointerXPct: number
): { xPercent: number; widthPercent: number } {
  const MIN_WIDTH = 8;
  const MAX_WIDTH = 96;
  const MIN_X = 2;
  const MAX_RIGHT = 98;

  if (edge === 'right') {
    const maxAllowedWidth = Math.min(MAX_WIDTH, MAX_RIGHT - xPercent);
    const nextWidth = clampPercentage(pointerXPct - xPercent, MIN_WIDTH, Math.max(MIN_WIDTH, maxAllowedWidth));
    return { xPercent: round1(xPercent), widthPercent: nextWidth };
  }

  const rightEdge = Math.min(MAX_RIGHT, xPercent + widthPercent);
  const maxLeft = Math.max(MIN_X, rightEdge - MIN_WIDTH);
  const minLeft = Math.max(MIN_X, rightEdge - MAX_WIDTH);
  const nextX = clampPercentage(pointerXPct, minLeft, maxLeft);
  const nextWidth = round1(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, rightEdge - nextX)));
  return { xPercent: nextX, widthPercent: nextWidth };
}

/**
 * Clears all editable content blocks and hides signature/seal on the A4 letter (keeps letterhead background).
 */
export function clearAllLetterBlocks(doc: LetterDocument): LetterDocument {
  return {
    ...doc,
    showRefNumber: false,
    refNumber: '',
    showDate: false,
    recipientBlock: '',
    subjectHeading: '',
    extraHeadings: [],
    salutation: '',
    bodyContent: '',
    signature: {
      ...doc.signature,
      blockVisible: false,
    },
    seal: {
      ...doc.seal,
      enabled: false,
    },
  };
}

/**
 * Clears or hides a single selected block on the A4 letter via Delete/Backspace.
 */
export function clearSingleLetterBlock(doc: LetterDocument, target: string): LetterDocument {
  if (target === 'refNumber') {
    return { ...doc, showRefNumber: false, refNumber: '' };
  }
  if (target === 'date') {
    return { ...doc, showDate: false };
  }
  if (target === 'recipient') {
    return { ...doc, recipientBlock: '' };
  }
  if (target === 'subjectHeading') {
    return { ...doc, subjectHeading: '' };
  }
  if (target.startsWith('extra:')) {
    const id = target.slice(6);
    return {
      ...doc,
      extraHeadings: (doc.extraHeadings ?? []).filter((h) => h.id !== id),
    };
  }
  if (target === 'bodyContent' || target.startsWith('bodyPage:')) {
    return { ...doc, salutation: '', bodyContent: '' };
  }
  if (target === 'signature') {
    return { ...doc, signature: { ...doc.signature, blockVisible: false } };
  }
  if (target === 'seal') {
    return { ...doc, seal: { ...doc.seal, enabled: false } };
  }
  return doc;
}

