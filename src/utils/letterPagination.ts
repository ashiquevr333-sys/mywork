import type { LetterBlocksLayout, LetterDocument } from '../types/letter';
import { getLetterFontCss, parseRichLines, type TextSpan } from './letterLayout';

export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
export const PT_TO_MM = 25.4 / 72;
export const PAGE_BREAK_MARKER = '--- PAGE BREAK ---';
const PAGE_BREAK_LINE_REGEX = /^\s*(?:---|===)\s*page(?:\s*break)?\s*(?:---|===)?\s*$/i;

export interface StyledToken {
  text: string;
  bold: boolean;
  italic: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  subscript?: boolean;
  superscript?: boolean;
  highlightColor?: string;
  href?: string;
  isSpace: boolean;
}

export interface PaginatedVisualLine {
  kind: 'empty' | 'line';
  tokens: StyledToken[];
  prefix?: string;
  indentLevel?: number;
  isLastLineInParagraph: boolean;
  heightMm: number;
}

export interface PaginatedBodyPage {
  pageIndex: number;
  startYMm: number;
  xPercent: number;
  widthPercent: number;
  includeSalutation: boolean;
  lines: PaginatedVisualLine[];
}

export type MeasureTextWidthFn = (
  fontCss: string,
  sizePx: number,
  bold: boolean,
  italic: boolean,
  text: string
) => number;

export function createCanvasTextMeasurer(): MeasureTextWidthFn {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx) {
      return (fontCss, sizePx, bold, italic, text) => {
        const style = italic ? 'italic ' : '';
        const weight = bold ? '700 ' : '400 ';
        ctx.font = `${style}${weight}${sizePx}px ${fontCss}`;
        return ctx.measureText(text).width;
      };
    }
  }
  return (_fontCss, sizePx, bold, _italic, text) =>
    text.length * sizePx * (bold ? 0.54 : 0.5);
}

export function tokenizeSpans(
  spans: TextSpan[],
  defaultBold = false,
  defaultItalic = false
): StyledToken[] {
  const tokens: StyledToken[] = [];
  for (const span of spans) {
    const parts = span.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      tokens.push({
        text: part,
        bold: span.bold || defaultBold,
        italic: span.italic || defaultItalic,
        ...(span.underline ? { underline: true } : {}),
        ...(span.strikethrough ? { strikethrough: true } : {}),
        ...(span.subscript ? { subscript: true } : {}),
        ...(span.superscript ? { superscript: true } : {}),
        ...(span.highlightColor ? { highlightColor: span.highlightColor } : {}),
        href: span.href,
        isSpace: /^\s+$/.test(part),
      });
    }
  }
  return tokens;
}

export function wrapTokensWithMeasurer(
  measureWidth: MeasureTextWidthFn,
  tokens: StyledToken[],
  maxWidth: number,
  fontCss: string,
  size: number
): StyledToken[][] {
  const lines: StyledToken[][] = [];
  let currentLine: StyledToken[] = [];
  let currentWidth = 0;

  for (const token of tokens) {
    const effSize = token.subscript || token.superscript ? size * 0.74 : size;
    const tokenWidth = measureWidth(fontCss, effSize, token.bold, token.italic, token.text);

    if (currentLine.length === 0 && token.isSpace) {
      continue;
    }

    if (currentWidth + tokenWidth > maxWidth && currentLine.length > 0 && !token.isSpace) {
      while (currentLine.length > 0 && currentLine[currentLine.length - 1].isSpace) {
        currentLine.pop();
      }
      lines.push(currentLine);
      currentLine = [token];
      currentWidth = tokenWidth;
    } else {
      currentLine.push(token);
      currentWidth += tokenWidth;
    }
  }

  while (currentLine.length > 0 && currentLine[currentLine.length - 1].isSpace) {
    currentLine.pop();
  }
  if (currentLine.length > 0) {
    lines.push(currentLine);
  }
  if (lines.length === 0) {
    lines.push([]);
  }
  return lines;
}

export function wrapStyledLineWithMeasurer(
  measureWidth: MeasureTextWidthFn,
  spans: TextSpan[],
  maxWidth: number,
  fontCss: string,
  size: number,
  defaultBold = false,
  defaultItalic = false
): StyledToken[][] {
  const tokens = tokenizeSpans(spans, defaultBold, defaultItalic);
  return wrapTokensWithMeasurer(measureWidth, tokens, maxWidth, fontCss, size);
}

export function splitManualPageSections(bodyContent: string): string[] {
  const rawLines = bodyContent.replace(/\r\n/g, '\n').split('\n');
  const sections: string[] = [];
  let current: string[] = [];

  for (const line of rawLines) {
    if (PAGE_BREAK_LINE_REGEX.test(line)) {
      sections.push(current.join('\n'));
      current = [];
    } else {
      current.push(line);
    }
  }
  sections.push(current.join('\n'));
  return sections;
}

export function paginateBodyContent(params: {
  doc: LetterDocument;
  layout: LetterBlocksLayout;
  measureWidth: MeasureTextWidthFn;
}): PaginatedBodyPage[] {
  const { doc, layout, measureWidth } = params;

  const fontCss = getLetterFontCss(doc.typography.fontFamily);
  const baseFontMm = doc.typography.fontSizePt * PT_TO_MM;
  const lineHeightMm = baseFontMm * doc.typography.lineHeight;
  const paragraphSpacingMm = Math.max(0, doc.typography.paragraphSpacing ?? 0) * PT_TO_MM;
  const emptyHeightMm = lineHeightMm * 0.65;
  const bulletIndentMm = 6.5;

  const page1XPercent = layout.bodyContent.xPercent;
  const defaultWidthPct = Math.max(
    20,
    ((A4_WIDTH_MM - doc.margins.leftMm - doc.margins.rightMm) / A4_WIDTH_MM) * 100
  );
  const page1WidthPercent = layout.bodyContent.widthPercent ?? defaultWidthPct;
  const bodyBoxStyle = doc.blockStyles?.bodyContent;
  const hasBoxPadding =
    Boolean(bodyBoxStyle?.shadingColor) ||
    (Boolean(bodyBoxStyle?.borderPreset) && bodyBoxStyle?.borderPreset !== 'none');
  const boxHorizontalReserveMm =
    (hasBoxPadding ? 4 : 0) + (bodyBoxStyle?.indentLevel ?? 0) * 5;
  const getBodyWidthMm = (wPct: number) =>
    Math.max(20, (wPct / 100) * A4_WIDTH_MM - boxHorizontalReserveMm);

  const page1StartMm = (layout.bodyContent.yPercent / 100) * A4_HEIGHT_MM;
  const nextPageTopMm = Math.max(8, doc.margins.topMm);
  const bottomMarginMm = Math.max(8, doc.margins.bottomMm);

  const hasSalutation = Boolean(doc.salutation.trim());
  const salutationHeightMm = hasSalutation ? lineHeightMm * 1.15 : 0;

  const pages: PaginatedBodyPage[] = [];

  const createPage = (
    pageIndex: number,
    defaultStartYMm: number,
    includeSalutation: boolean
  ): PaginatedBodyPage => {
    const customPage = pageIndex > 0 ? layout.bodyPages?.[pageIndex] : undefined;
    const startYMm =
      customPage?.yPercent !== undefined
        ? (customPage.yPercent / 100) * A4_HEIGHT_MM
        : defaultStartYMm;
    return {
      pageIndex,
      startYMm,
      xPercent: customPage?.xPercent ?? page1XPercent,
      widthPercent: customPage?.widthPercent ?? page1WidthPercent,
      includeSalutation,
      lines: [],
    };
  };

  let currentPage = createPage(0, page1StartMm, hasSalutation);
  pages.push(currentPage);

  let cursorMm = currentPage.startYMm + salutationHeightMm;
  let pageLimitMm = Math.max(
    currentPage.startYMm + salutationHeightMm + lineHeightMm * 1.5,
    A4_HEIGHT_MM - bottomMarginMm
  );

  const advanceToNewPage = () => {
    currentPage = createPage(pages.length, nextPageTopMm, false);
    pages.push(currentPage);
    cursorMm = currentPage.startYMm;
    pageLimitMm = Math.max(
      currentPage.startYMm + lineHeightMm * 1.5,
      A4_HEIGHT_MM - bottomMarginMm
    );
  };

  const manualSections = splitManualPageSections(doc.bodyContent);
  const bodyBold = doc.typography.bodyBold ?? false;
  const bodyItalic = doc.typography.bodyItalic ?? false;

  manualSections.forEach((sectionText, sectionIdx) => {
    if (sectionIdx > 0) {
      advanceToNewPage();
    }

    if (!sectionText.trim() && sectionIdx === 0 && manualSections.length === 1) {
      return;
    }

    const parsedLines = parseRichLines(sectionText);
    for (const line of parsedLines) {
      if (line.kind === 'empty') {
        // Avoid blank gap at the very top of an overflow page
        if (currentPage.lines.length === 0 && !currentPage.includeSalutation) {
          continue;
        }
        if (cursorMm + emptyHeightMm > pageLimitMm) {
          advanceToNewPage();
          continue;
        }
        currentPage.lines.push({
          kind: 'empty',
          tokens: [],
          isLastLineInParagraph: true,
          heightMm: emptyHeightMm,
        });
        cursorMm += emptyHeightMm;
        continue;
      }

      const lineIndentMm = (line.indentLevel ?? 0) * 5.5;
      const listOffsetMm = line.kind === 'bullet' || line.kind === 'numbered' ? bulletIndentMm : 0;
      const calcAvailWidthMm = (wPct: number) =>
        Math.max(bulletIndentMm * 2, getBodyWidthMm(wPct) - lineIndentMm - listOffsetMm);

      const allTokens = tokenizeSpans(line.spans, bodyBold, bodyItalic);
      let wrapped = wrapTokensWithMeasurer(
        measureWidth,
        allTokens,
        calcAvailWidthMm(currentPage.widthPercent),
        fontCss,
        baseFontMm
      );

      let idx = 0;
      let isFirstRenderedSegment = true;
      while (idx < wrapped.length) {
        if (
          cursorMm + lineHeightMm > pageLimitMm &&
          (currentPage.lines.length > 0 || currentPage.includeSalutation)
        ) {
          const prevWidthPct = currentPage.widthPercent;
          advanceToNewPage();
          if (Math.abs(currentPage.widthPercent - prevWidthPct) > 0.05) {
            const remaining: StyledToken[] = [];
            for (let j = idx; j < wrapped.length; j++) {
              if (j > idx) {
                remaining.push({ text: ' ', bold: false, italic: false, isSpace: true });
              }
              remaining.push(...wrapped[j]);
            }
            wrapped = wrapTokensWithMeasurer(
              measureWidth,
              remaining,
              calcAvailWidthMm(currentPage.widthPercent),
              fontCss,
              baseFontMm
            );
            idx = 0;
          }
        }

        const tokens = wrapped[idx];
        const isLast = idx === wrapped.length - 1;
        const lineTotalHeightMm = lineHeightMm + (isLast ? paragraphSpacingMm : 0);
        currentPage.lines.push({
          kind: 'line',
          tokens,
          prefix: isFirstRenderedSegment ? line.prefix : undefined,
          ...(line.indentLevel ? { indentLevel: line.indentLevel } : {}),
          isLastLineInParagraph: isLast,
          heightMm: lineTotalHeightMm,
        });
        cursorMm += lineTotalHeightMm;
        isFirstRenderedSegment = false;
        idx += 1;
      }
    }
  });

  return pages;
}

export function countWords(text: string): number {
  const cleaned = text.replace(new RegExp(PAGE_BREAK_LINE_REGEX.source, 'gim'), ' ').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}
