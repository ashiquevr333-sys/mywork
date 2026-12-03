import { jsPDF } from 'jspdf';
import type {
  BlockBoxStyle,
  LetterDocument,
  TextAlignment,
  TextDirection,
  TextEffectPreset,
} from '../types/letter';
import { ensureGoogleFontLoaded } from './googleFonts';
import { loadImageElement } from './imageProcessing';
import {
  buildExportFileName,
  formatLetterDate,
  getEffectiveColors,
  getEffectiveLayout,
  getLetterFontCss,
  parseInlineSpans,
  parseRichLines,
  type TextSpan,
} from './letterLayout';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  paginateBodyContent,
  PT_TO_MM,
  type MeasureTextWidthFn,
  type StyledToken,
} from './letterPagination';
import { generateSealSvg, svgToDataUrl } from './sealGenerator';

// 250 DPI export gives sharp print/PDF fidelity without multi-megabyte bloat
const EXPORT_SCALE_PX_PER_MM = 250 / 25.4;

export interface PdfLinkRect {
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  url: string;
}

function drawBoxDecoration(
  ctx: CanvasRenderingContext2D,
  opts: {
    xPx: number;
    yTopPx: number;
    widthPx: number;
    heightPx: number;
    boxStyle?: BlockBoxStyle;
  }
) {
  const { boxStyle, xPx, yTopPx, widthPx, heightPx } = opts;
  if (!boxStyle) return;
  const preset = boxStyle.borderPreset ?? 'none';
  const hasShading = Boolean(boxStyle.shadingColor);
  const hasBorder = preset !== 'none';
  if (!hasShading && !hasBorder) return;

  if (hasShading && boxStyle.shadingColor) {
    ctx.fillStyle = boxStyle.shadingColor;
    ctx.fillRect(xPx, yTopPx, widthPx, heightPx);
  }

  if (hasBorder) {
    const bColor = boxStyle.borderColor || '#94A3B8';
    const thinPx = Math.max(1.2, 0.35 * EXPORT_SCALE_PX_PER_MM);
    const accentPx = Math.max(2.5, 0.85 * EXPORT_SCALE_PX_PER_MM);
    ctx.strokeStyle = bColor;

    if (preset === 'all') {
      ctx.lineWidth = thinPx;
      ctx.strokeRect(xPx, yTopPx, widthPx, heightPx);
    } else {
      ctx.beginPath();
      if (preset === 'top' || preset === 'top-bottom') {
        ctx.lineWidth = thinPx;
        ctx.moveTo(xPx, yTopPx);
        ctx.lineTo(xPx + widthPx, yTopPx);
        ctx.stroke();
      }
      if (preset === 'bottom' || preset === 'top-bottom') {
        ctx.beginPath();
        ctx.lineWidth = thinPx;
        ctx.moveTo(xPx, yTopPx + heightPx);
        ctx.lineTo(xPx + widthPx, yTopPx + heightPx);
        ctx.stroke();
      }
      if (preset === 'left') {
        ctx.beginPath();
        ctx.lineWidth = accentPx;
        ctx.moveTo(xPx, yTopPx);
        ctx.lineTo(xPx, yTopPx + heightPx);
        ctx.stroke();
      }
      if (preset === 'right') {
        ctx.beginPath();
        ctx.lineWidth = thinPx;
        ctx.moveTo(xPx + widthPx, yTopPx);
        ctx.lineTo(xPx + widthPx, yTopPx + heightPx);
        ctx.stroke();
      }
    }
  }
}

function tokenizeSpans(
  spans: TextSpan[],
  defaultBold = false,
  defaultItalic = false,
  defaults?: {
    underline?: boolean;
    strikethrough?: boolean;
    subscript?: boolean;
    superscript?: boolean;
    highlightColor?: string;
  }
): StyledToken[] {
  const tokens: StyledToken[] = [];
  for (const span of spans) {
    const parts = span.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      const isSub = Boolean(span.subscript || (defaults?.subscript && !span.superscript));
      const isSup = Boolean(span.superscript || (defaults?.superscript && !span.subscript && !isSub));
      tokens.push({
        text: part,
        bold: span.bold || defaultBold,
        italic: span.italic || defaultItalic,
        ...(span.underline || defaults?.underline ? { underline: true } : {}),
        ...(span.strikethrough || defaults?.strikethrough ? { strikethrough: true } : {}),
        ...(isSub ? { subscript: true } : {}),
        ...(isSup ? { superscript: true } : {}),
        ...(span.highlightColor || defaults?.highlightColor
          ? { highlightColor: span.highlightColor || defaults?.highlightColor }
          : {}),
        href: span.href,
        isSpace: /^\s+$/.test(part),
      });
    }
  }
  return tokens;
}

function buildFontString(
  fontCss: string,
  sizePx: number,
  bold: boolean,
  italic: boolean
): string {
  const style = italic ? 'italic ' : '';
  const weight = bold ? '700 ' : '400 ';
  return `${style}${weight}${sizePx}px ${fontCss}`;
}

function wrapStyledLine(
  ctx: CanvasRenderingContext2D,
  spans: TextSpan[],
  maxWidthPx: number,
  fontCss: string,
  sizePx: number,
  defaultBold = false,
  defaultItalic = false,
  defaults?: {
    underline?: boolean;
    strikethrough?: boolean;
    subscript?: boolean;
    superscript?: boolean;
    highlightColor?: string;
  }
): StyledToken[][] {
  const tokens = tokenizeSpans(spans, defaultBold, defaultItalic, defaults);
  const lines: StyledToken[][] = [];
  let currentLine: StyledToken[] = [];
  let currentWidth = 0;

  for (const token of tokens) {
    const effSize = token.subscript || token.superscript ? sizePx * 0.74 : sizePx;
    ctx.font = buildFontString(fontCss, effSize, token.bold, token.italic);
    const tokenWidth = ctx.measureText(token.text).width;

    if (currentLine.length === 0 && token.isSpace) {
      continue;
    }

    if (currentWidth + tokenWidth > maxWidthPx && currentLine.length > 0 && !token.isSpace) {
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

function drawTokenWithEffects(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  sizePx: number,
  color: string,
  effect: TextEffectPreset = 'none'
) {
  ctx.save();
  if (effect === 'shadow') {
    ctx.shadowColor = 'rgba(15, 23, 42, 0.35)';
    ctx.shadowBlur = Math.max(2, sizePx * 0.14);
    ctx.shadowOffsetX = Math.max(1, sizePx * 0.08);
    ctx.shadowOffsetY = Math.max(1, sizePx * 0.08);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  } else if (effect === 'glow') {
    ctx.shadowColor = 'rgba(14, 165, 233, 0.65)';
    ctx.shadowBlur = Math.max(4, sizePx * 0.35);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  } else if (effect === 'outline') {
    ctx.lineWidth = Math.max(1.2, sizePx * 0.08);
    ctx.strokeStyle = '#0A5C94';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  } else if (effect === 'emboss') {
    ctx.shadowColor = 'rgba(15, 23, 42, 0.32)';
    ctx.shadowBlur = Math.max(1.5, sizePx * 0.08);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(1, sizePx * 0.07);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  } else {
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }
  ctx.restore();
}

function drawAlignedTokens(
  ctx: CanvasRenderingContext2D,
  tokens: StyledToken[],
  xStart: number,
  yBaseline: number,
  maxWidth: number,
  align: TextAlignment,
  isLastLineInParagraph: boolean,
  fontCss: string,
  sizePx: number,
  color: string,
  collectedLinks: PdfLinkRect[],
  underlineAll = false,
  direction: TextDirection = 'ltr',
  blockDefaults?: {
    underline?: boolean;
    strikethrough?: boolean;
    subscript?: boolean;
    superscript?: boolean;
    highlightColor?: string;
    textEffect?: TextEffectPreset;
  }
) {
  let totalWidth = 0;
  let spaceCount = 0;

  for (const t of tokens) {
    const isSub = Boolean(t.subscript || (blockDefaults?.subscript && !t.superscript));
    const isSup = Boolean(t.superscript || (blockDefaults?.superscript && !t.subscript && !isSub));
    const effSize = isSub || isSup ? sizePx * 0.74 : sizePx;
    ctx.font = buildFontString(fontCss, effSize, t.bold, t.italic);
    totalWidth += ctx.measureText(t.text).width;
    if (t.isSpace) spaceCount += 1;
  }

  const effectiveAlign: TextAlignment =
    direction === 'rtl' && align === 'left' ? 'right' : align;

  let cursorX = xStart;
  let extraSpacePerGap = 0;

  if (effectiveAlign === 'center') {
    cursorX = xStart + Math.max(0, (maxWidth - totalWidth) / 2);
  } else if (effectiveAlign === 'right') {
    cursorX = xStart + Math.max(0, maxWidth - totalWidth);
  } else if (effectiveAlign === 'justify' && !isLastLineInParagraph && spaceCount > 0 && totalWidth < maxWidth) {
    extraSpacePerGap = (maxWidth - totalWidth) / spaceCount;
  }

  const lineStartX = cursorX;
  let activeLink: { url: string; startX: number; endX: number } | null = null;
  const effect = blockDefaults?.textEffect ?? 'none';

  const flushActiveLink = () => {
    if (!activeLink) return;
    const wPx = activeLink.endX - activeLink.startX;
    if (wPx > 0) {
      ctx.strokeStyle = '#0A5C94';
      ctx.lineWidth = Math.max(1.2, sizePx * 0.055);
      const underlineY = yBaseline + sizePx * 0.14;
      ctx.beginPath();
      ctx.moveTo(activeLink.startX, underlineY);
      ctx.lineTo(activeLink.endX, underlineY);
      ctx.stroke();

      collectedLinks.push({
        xMm: activeLink.startX / EXPORT_SCALE_PX_PER_MM,
        yMm: (yBaseline - sizePx * 0.92) / EXPORT_SCALE_PX_PER_MM,
        wMm: wPx / EXPORT_SCALE_PX_PER_MM,
        hMm: (sizePx * 1.25) / EXPORT_SCALE_PX_PER_MM,
        url: activeLink.url,
      });
    }
    activeLink = null;
  };

  for (const t of tokens) {
    const isSub = Boolean(t.subscript || (blockDefaults?.subscript && !t.superscript));
    const isSup = Boolean(t.superscript || (blockDefaults?.superscript && !t.subscript && !isSub));
    const effSize = isSub || isSup ? sizePx * 0.74 : sizePx;
    const drawY = isSub
      ? yBaseline + sizePx * 0.22
      : isSup
      ? yBaseline - sizePx * 0.34
      : yBaseline;

    ctx.font = buildFontString(fontCss, effSize, t.bold, t.italic);
    const w = ctx.measureText(t.text).width;
    const advance = w + (t.isSpace ? extraSpacePerGap : 0);

    const hlColor = t.highlightColor || blockDefaults?.highlightColor;
    if (hlColor && w > 0 && !(t.isSpace && !t.highlightColor)) {
      ctx.fillStyle = hlColor;
      ctx.fillRect(cursorX, yBaseline - sizePx * 0.88, advance, sizePx * 1.12);
    }

    const tokenColor = t.href ? '#0A5C94' : color;
    drawTokenWithEffects(ctx, t.text, cursorX, drawY, effSize, tokenColor, effect);

    const isUnderline = Boolean(t.underline || blockDefaults?.underline);
    if (isUnderline && !t.href && w > 0) {
      ctx.strokeStyle = tokenColor;
      ctx.lineWidth = Math.max(1.1, effSize * 0.06);
      const uY = drawY + effSize * 0.14;
      ctx.beginPath();
      ctx.moveTo(cursorX, uY);
      ctx.lineTo(cursorX + w, uY);
      ctx.stroke();
    }

    const isStrike = Boolean(t.strikethrough || blockDefaults?.strikethrough);
    if (isStrike && w > 0) {
      ctx.strokeStyle = tokenColor;
      ctx.lineWidth = Math.max(1.1, effSize * 0.06);
      const sY = drawY - effSize * 0.3;
      ctx.beginPath();
      ctx.moveTo(cursorX, sY);
      ctx.lineTo(cursorX + w, sY);
      ctx.stroke();
    }

    if (t.href) {
      if (activeLink && activeLink.url === t.href) {
        activeLink.endX = cursorX + w;
      } else {
        flushActiveLink();
        activeLink = { url: t.href, startX: cursorX, endX: cursorX + w };
      }
    } else {
      flushActiveLink();
    }

    cursorX += advance;
  }

  flushActiveLink();

  if (underlineAll && totalWidth > 0) {
    const renderedWidth = Math.max(totalWidth, cursorX - lineStartX);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.4, sizePx * 0.065);
    const underlineY = yBaseline + sizePx * 0.16;
    ctx.beginPath();
    ctx.moveTo(lineStartX, underlineY);
    ctx.lineTo(lineStartX + renderedWidth, underlineY);
    ctx.stroke();
  }
}

function drawRichBlock(
  ctx: CanvasRenderingContext2D,
  opts: {
    text: string;
    xPx: number;
    yTopPx: number;
    widthPx: number;
    maxBottomPx: number;
    fontCss: string;
    fontSizePx: number;
    lineHeightPx: number;
    emptyHeightPx: number;
    align: TextAlignment;
    color: string;
    defaultBold?: boolean;
    defaultItalic?: boolean;
    underline?: boolean;
    bulletIndentPx: number;
    bulletOffsetPx: number;
    collectedLinks: PdfLinkRect[];
    boxStyle?: BlockBoxStyle;
  }
) {
  const dir: TextDirection = opts.boxStyle?.direction ?? 'ltr';
  const hasBoxPad =
    Boolean(opts.boxStyle?.shadingColor) ||
    (Boolean(opts.boxStyle?.borderPreset) && opts.boxStyle?.borderPreset !== 'none');
  const padXPx = hasBoxPad ? 2 * EXPORT_SCALE_PX_PER_MM : 0;
  const padYPx = hasBoxPad ? 1.2 * EXPORT_SCALE_PX_PER_MM : 0;
  const blockIndentPx = (opts.boxStyle?.indentLevel ?? 0) * 5 * EXPORT_SCALE_PX_PER_MM;

  const contentXStart = opts.xPx + padXPx + (dir === 'ltr' ? blockIndentPx : 0);
  const contentWidth = Math.max(opts.bulletIndentPx * 2, opts.widthPx - padXPx * 2 - blockIndentPx);

  const parsedLines = parseRichLines(opts.text);
  const itemsToDraw: Array<
    | { kind: 'empty'; yTop: number; height: number }
    | {
        kind: 'line';
        yTop: number;
        tokens: StyledToken[];
        prefix?: string;
        lineIndentPx: number;
        listIndentPx: number;
        availWidth: number;
        isLast: boolean;
      }
  > = [];

  let cursorY = opts.yTopPx + padYPx;
  for (const line of parsedLines) {
    if (cursorY > opts.maxBottomPx) break;
    if (line.kind === 'empty') {
      itemsToDraw.push({ kind: 'empty', yTop: cursorY, height: opts.emptyHeightPx });
      cursorY += opts.emptyHeightPx;
      continue;
    }

    const lineIndentPx = (line.indentLevel ?? 0) * 5.5 * EXPORT_SCALE_PX_PER_MM;
    const listIndentPx = line.kind === 'bullet' || line.kind === 'numbered' ? opts.bulletIndentPx : 0;
    const availWidth = Math.max(opts.bulletIndentPx * 2, contentWidth - lineIndentPx - listIndentPx);
    const wrappedLines = wrapStyledLine(
      ctx,
      line.spans,
      availWidth,
      opts.fontCss,
      opts.fontSizePx,
      Boolean(opts.defaultBold),
      Boolean(opts.defaultItalic),
      {
        underline: opts.boxStyle?.underline,
        strikethrough: opts.boxStyle?.strikethrough,
        subscript: opts.boxStyle?.subscript,
        superscript: opts.boxStyle?.superscript,
        highlightColor: opts.boxStyle?.highlightColor,
      }
    );

    wrappedLines.forEach((tokens, idx) => {
      if (cursorY > opts.maxBottomPx) return;
      itemsToDraw.push({
        kind: 'line',
        yTop: cursorY,
        tokens,
        prefix: idx === 0 ? line.prefix : undefined,
        lineIndentPx,
        listIndentPx,
        availWidth,
        isLast: idx === wrappedLines.length - 1,
      });
      cursorY += opts.lineHeightPx;
    });
  }

  const totalHeightPx = Math.max(opts.lineHeightPx, cursorY - opts.yTopPx + padYPx);
  drawBoxDecoration(ctx, {
    xPx: opts.xPx,
    yTopPx: opts.yTopPx,
    widthPx: opts.widthPx,
    heightPx: totalHeightPx,
    boxStyle: opts.boxStyle,
  });

  for (const item of itemsToDraw) {
    if (item.kind === 'empty') continue;
    const baselineY = item.yTop + opts.fontSizePx;
    const totalLeftIndent = dir === 'ltr' ? item.lineIndentPx + item.listIndentPx : 0;

    if (item.prefix) {
      ctx.font = buildFontString(opts.fontCss, opts.fontSizePx, true, false);
      ctx.fillStyle = opts.color;
      if (dir === 'rtl') {
        const markerX = contentXStart + contentWidth - item.lineIndentPx - opts.bulletOffsetPx;
        ctx.textAlign = 'right';
        ctx.fillText(item.prefix, markerX, baselineY);
        ctx.textAlign = 'left';
      } else {
        ctx.fillText(item.prefix, contentXStart + item.lineIndentPx + opts.bulletOffsetPx, baselineY);
      }
    }

    drawAlignedTokens(
      ctx,
      item.tokens,
      contentXStart + totalLeftIndent,
      baselineY,
      item.availWidth,
      opts.align,
      item.isLast,
      opts.fontCss,
      opts.fontSizePx,
      opts.color,
      opts.collectedLinks,
      Boolean(opts.underline),
      dir,
      {
        underline: opts.boxStyle?.underline,
        strikethrough: opts.boxStyle?.strikethrough,
        subscript: opts.boxStyle?.subscript,
        superscript: opts.boxStyle?.superscript,
        highlightColor: opts.boxStyle?.highlightColor,
        textEffect: opts.boxStyle?.textEffect,
      }
    );
  }
}

function wrapPlainText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const rawLines = text.replace(/\r\n/g, '\n').split('\n');
  const wrapped: string[] = [];

  for (const raw of rawLines) {
    if (!raw.trim()) {
      wrapped.push('');
      continue;
    }
    const words = raw.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width > maxWidth && current) {
        wrapped.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) wrapped.push(current);
  }

  return wrapped;
}

export interface RenderedDocumentResult {
  canvas: HTMLCanvasElement;
  links: PdfLinkRect[];
}

export async function renderDocumentPages(doc: LetterDocument): Promise<RenderedDocumentResult[]> {
  const extraHeadings = doc.extraHeadings ?? [];
  await Promise.all([
    ensureGoogleFontLoaded(doc.typography.fontFamily),
    ensureGoogleFontLoaded(doc.typography.recipientFontFamily || doc.typography.fontFamily),
    ensureGoogleFontLoaded(doc.typography.headingFontFamily || doc.typography.fontFamily),
    ensureGoogleFontLoaded(doc.typography.dateFontFamily || doc.typography.fontFamily),
    ensureGoogleFontLoaded(doc.typography.refFontFamily || doc.typography.fontFamily),
    ensureGoogleFontLoaded(doc.typography.salutationFontFamily || doc.typography.fontFamily),
    ensureGoogleFontLoaded(doc.typography.signatoryFontFamily || doc.typography.fontFamily),
    ...extraHeadings.map((h) => ensureGoogleFontLoaded(h.fontFamily)),
  ]);
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const mm = (val: number) => val * EXPORT_SCALE_PX_PER_MM;
  const pt = (val: number) => mm(val * PT_TO_MM);

  const canvasWidthPx = Math.round(mm(A4_WIDTH_MM));
  const canvasHeightPx = Math.round(mm(A4_HEIGHT_MM));

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  if (!measureCtx) {
    throw new Error('Could not acquire 2D canvas context for export.');
  }

  const canvasMeasurer: MeasureTextWidthFn = (fontCssArg, sizeMm, bold, italic, text) => {
    measureCtx.font = buildFontString(fontCssArg, mm(sizeMm), bold, italic);
    return measureCtx.measureText(text).width / EXPORT_SCALE_PX_PER_MM;
  };

  const layout = getEffectiveLayout(doc);
  const colors = getEffectiveColors(doc);
  const paginatedPages = paginateBodyContent({
    doc,
    layout,
    measureWidth: canvasMeasurer,
  });

  // Preload images once for fast multi-page rendering
  let bgImg: HTMLImageElement | null = null;
  if (doc.letterhead.imageUrl) {
    try {
      bgImg = await loadImageElement(doc.letterhead.imageUrl);
    } catch {
      bgImg = null;
    }
  }

  const activeSigUrl = doc.signature.removeWhiteBg
    ? doc.signature.processedDataUrl || doc.signature.rawDataUrl
    : doc.signature.rawDataUrl;

  let sigImg: HTMLImageElement | null = null;
  if (doc.signature.blockVisible !== false && doc.signature.enabled && activeSigUrl) {
    try {
      sigImg = await loadImageElement(activeSigUrl);
    } catch {
      sigImg = null;
    }
  }

  let activeSealUrl: string | null = null;
  if (doc.seal.enabled) {
    if (doc.seal.mode === 'generated') {
      activeSealUrl = svgToDataUrl(generateSealSvg(doc.seal.custom));
    } else {
      activeSealUrl = doc.seal.removeWhiteBg
        ? doc.seal.uploadedProcessedUrl || doc.seal.uploadedRawUrl
        : doc.seal.uploadedRawUrl;
    }
  }

  let sealImg: HTMLImageElement | null = null;
  if (doc.seal.enabled && activeSealUrl) {
    try {
      sealImg = await loadImageElement(activeSealUrl);
    } catch {
      sealImg = null;
    }
  }

  const fontCss = getLetterFontCss(doc.typography.fontFamily);
  const refFontCss = getLetterFontCss(
    doc.typography.refFontFamily || doc.typography.fontFamily
  );
  const dateFontCss = getLetterFontCss(
    doc.typography.dateFontFamily || doc.typography.fontFamily
  );
  const salutationFontCss = getLetterFontCss(
    doc.typography.salutationFontFamily || doc.typography.fontFamily
  );
  const signatoryFontCss = getLetterFontCss(
    doc.typography.signatoryFontFamily || doc.typography.fontFamily
  );
  const recipientFontCss = getLetterFontCss(
    doc.typography.recipientFontFamily || doc.typography.fontFamily
  );
  const headingFontCss = getLetterFontCss(
    doc.typography.headingFontFamily || doc.typography.fontFamily
  );
  const baseFontPx = pt(doc.typography.fontSizePt);
  const lineHeightPx = baseFontPx * doc.typography.lineHeight;
  const defaultWidthPx = canvasWidthPx - mm(doc.margins.leftMm) - mm(doc.margins.rightMm);
  const bottomClipY = canvasHeightPx - mm(6);
  const showRefPrefix = doc.showRefPrefix ?? true;
  const showDatePrefix = doc.showDatePrefix ?? true;
  const repeatBg = doc.repeatLetterheadOnAllPages ?? true;
  const totalPages = paginatedPages.length;

  const renderedPages: RenderedDocumentResult[] = [];

  for (const page of paginatedPages) {
    const isFirstPage = page.pageIndex === 0;
    const isLastPage = page.pageIndex === totalPages - 1;

    const canvas = document.createElement('canvas');
    canvas.width = canvasWidthPx;
    canvas.height = canvasHeightPx;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas context for export.');
    }

    // White paper base
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 1. Letterhead background
    if (bgImg && (isFirstPage || repeatBg)) {
      ctx.drawImage(bgImg, 0, 0, canvas.width, canvas.height);
    }

    const collectedLinks: PdfLinkRect[] = [];

    if (isFirstPage) {
      // 2a. Draggable Reference No.
      if (doc.showRefNumber && doc.refNumber.trim()) {
        const refText = showRefPrefix ? `Ref: ${doc.refNumber.trim()}` : doc.refNumber.trim();
        const metaSizePx = pt(
          doc.typography.refFontSizePt ?? doc.typography.fontSizePt * 0.95
        );
        const refBox = doc.blockStyles?.refNumber;
        const refDir: TextDirection = refBox?.direction ?? 'ltr';
        const refPadX =
          Boolean(refBox?.shadingColor) ||
          (Boolean(refBox?.borderPreset) && refBox?.borderPreset !== 'none')
            ? mm(2)
            : 0;
        const refPadY = refPadX > 0 ? mm(1.2) : 0;
        const refIndentPx = mm((refBox?.indentLevel ?? 0) * 5);

        const refTokens = tokenizeSpans(
          parseInlineSpans(refText),
          doc.typography.refBold ?? true,
          doc.typography.refItalic ?? false,
          refBox
        );
        let measuredW = 0;
        for (const t of refTokens) {
          const effS = t.subscript || t.superscript ? metaSizePx * 0.74 : metaSizePx;
          ctx.font = buildFontString(refFontCss, effS, t.bold, t.italic);
          measuredW += ctx.measureText(t.text).width;
        }
        const refX = (layout.refNumber.xPercent / 100) * canvas.width;
        const refYTop = (layout.refNumber.yPercent / 100) * canvas.height;
        drawBoxDecoration(ctx, {
          xPx: refX,
          yTopPx: refYTop,
          widthPx: measuredW + refPadX * 2 + refIndentPx,
          heightPx: metaSizePx * 1.25 + refPadY * 2,
          boxStyle: refBox,
        });
        drawAlignedTokens(
          ctx,
          refTokens,
          refX + refPadX + (refDir === 'ltr' ? refIndentPx : 0),
          refYTop + refPadY + metaSizePx,
          measuredW + 2,
          'left',
          true,
          refFontCss,
          metaSizePx,
          colors.refNumber,
          collectedLinks,
          false,
          refDir,
          refBox
        );
      }

      // 2b. Draggable Letter Date
      if (doc.showDate && doc.dateIso) {
        const formattedDate = formatLetterDate(doc.dateIso, doc.dateFormat);
        if (formattedDate) {
          const dateText = showDatePrefix ? `Date: ${formattedDate}` : formattedDate;
          const metaSizePx = pt(
            doc.typography.dateFontSizePt ?? doc.typography.fontSizePt * 0.95
          );
          const dateBox = doc.blockStyles?.date;
          const dateDir: TextDirection = dateBox?.direction ?? 'ltr';
          const datePadX =
            Boolean(dateBox?.shadingColor) ||
            (Boolean(dateBox?.borderPreset) && dateBox?.borderPreset !== 'none')
              ? mm(2)
              : 0;
          const datePadY = datePadX > 0 ? mm(1.2) : 0;
          const dateIndentPx = mm((dateBox?.indentLevel ?? 0) * 5);

          const dateTokens = tokenizeSpans(
            [{ text: dateText, bold: doc.typography.dateBold ?? true, italic: doc.typography.dateItalic ?? false }],
            doc.typography.dateBold ?? true,
            doc.typography.dateItalic ?? false,
            dateBox
          );
          let measuredW = 0;
          for (const t of dateTokens) {
            const effS = t.subscript || t.superscript ? metaSizePx * 0.74 : metaSizePx;
            ctx.font = buildFontString(dateFontCss, effS, t.bold, t.italic);
            measuredW += ctx.measureText(t.text).width;
          }
          const dateX = (layout.date.xPercent / 100) * canvas.width;
          const dateYTop = (layout.date.yPercent / 100) * canvas.height;
          drawBoxDecoration(ctx, {
            xPx: dateX,
            yTopPx: dateYTop,
            widthPx: measuredW + datePadX * 2 + dateIndentPx,
            heightPx: metaSizePx * 1.25 + datePadY * 2,
            boxStyle: dateBox,
          });
          drawAlignedTokens(
            ctx,
            dateTokens,
            dateX + datePadX + (dateDir === 'ltr' ? dateIndentPx : 0),
            dateYTop + datePadY + metaSizePx,
            measuredW + 2,
            'left',
            true,
            dateFontCss,
            metaSizePx,
            colors.date,
            collectedLinks,
            false,
            dateDir,
            dateBox
          );
        }
      }

      // 3. Draggable Recipient ("To") Block
      if (doc.recipientBlock.trim()) {
        const recipientFontPx = pt(doc.typography.recipientFontSizePt ?? doc.typography.fontSizePt);
        const recLineRatio =
          doc.typography.recipientLineHeight ?? doc.typography.lineHeight * 0.95;
        const recipientLineHeightPx = recipientFontPx * recLineRatio;
        const recWidthPx = layout.recipient.widthPercent
          ? (layout.recipient.widthPercent / 100) * canvas.width
          : defaultWidthPx;
        drawRichBlock(ctx, {
          text: doc.recipientBlock,
          xPx: (layout.recipient.xPercent / 100) * canvas.width,
          yTopPx: (layout.recipient.yPercent / 100) * canvas.height,
          widthPx: recWidthPx,
          maxBottomPx: bottomClipY,
          fontCss: recipientFontCss,
          fontSizePx: recipientFontPx,
          lineHeightPx: recipientLineHeightPx,
          emptyHeightPx: recipientLineHeightPx * 0.55,
          align: doc.typography.recipientAlign ?? 'left',
          color: colors.recipient,
          defaultBold: doc.typography.recipientBold ?? false,
          defaultItalic: doc.typography.recipientItalic ?? false,
          bulletIndentPx: mm(6.5),
          bulletOffsetPx: mm(1.2),
          collectedLinks,
          boxStyle: doc.blockStyles?.recipient,
        });
      }

      // 4. Draggable Primary Subject / Letter Heading
      if (doc.subjectHeading.trim()) {
        const headingFontPx = pt(
          doc.typography.headingFontSizePt || doc.typography.fontSizePt * 1.08
        );
        const headingLineRatio = doc.typography.headingLineHeight ?? 1.45;
        const hWidthPx = layout.subjectHeading.widthPercent
          ? (layout.subjectHeading.widthPercent / 100) * canvas.width
          : defaultWidthPx;
        drawRichBlock(ctx, {
          text: doc.subjectHeading.trim(),
          xPx: (layout.subjectHeading.xPercent / 100) * canvas.width,
          yTopPx: (layout.subjectHeading.yPercent / 100) * canvas.height,
          widthPx: hWidthPx,
          maxBottomPx: bottomClipY,
          fontCss: headingFontCss,
          fontSizePx: headingFontPx,
          lineHeightPx: headingFontPx * headingLineRatio,
          emptyHeightPx: headingFontPx * 0.7,
          align: doc.typography.headingAlign,
          color: colors.subjectHeading,
          defaultBold: doc.typography.headingBold ?? true,
          defaultItalic: doc.typography.headingItalic ?? false,
          underline: doc.typography.headingUnderline,
          bulletIndentPx: mm(6.5),
          bulletOffsetPx: mm(1.2),
          collectedLinks,
          boxStyle: doc.blockStyles?.subjectHeading,
        });
      }

      // 4b. Draggable Additional Subject / Letter Headings
      for (const extra of extraHeadings) {
        if (!extra.text.trim()) continue;
        const extraFontPx = pt(extra.fontSizePt || doc.typography.headingFontSizePt || 12);
        const extraLineRatio = extra.lineHeight ?? 1.45;
        const extraFontCss = getLetterFontCss(extra.fontFamily);
        const eWidthPx = extra.position.widthPercent
          ? (extra.position.widthPercent / 100) * canvas.width
          : defaultWidthPx;

        drawRichBlock(ctx, {
          text: extra.text.trim(),
          xPx: (extra.position.xPercent / 100) * canvas.width,
          yTopPx: (extra.position.yPercent / 100) * canvas.height,
          widthPx: eWidthPx,
          maxBottomPx: bottomClipY,
          fontCss: extraFontCss,
          fontSizePx: extraFontPx,
          lineHeightPx: extraFontPx * extraLineRatio,
          emptyHeightPx: extraFontPx * 0.7,
          align: extra.align,
          color: extra.color || colors.subjectHeading,
          defaultBold: extra.bold ?? true,
          defaultItalic: extra.italic ?? false,
          underline: extra.underline,
          bulletIndentPx: mm(6.5),
          bulletOffsetPx: mm(1.2),
          collectedLinks,
          boxStyle: extra.boxStyle,
        });
      }
    }

    // 5. Paginated Salutation + Body Content
    if (page.includeSalutation || page.lines.length > 0) {
      const bodyX = (page.xPercent / 100) * canvas.width;
      const bodyWidthPx = (page.widthPercent / 100) * canvas.width;
      const bodyBox = doc.blockStyles?.bodyContent;
      const bodyDir: TextDirection = bodyBox?.direction ?? 'ltr';
      const hasBodyBoxPad =
        Boolean(bodyBox?.shadingColor) ||
        (Boolean(bodyBox?.borderPreset) && bodyBox?.borderPreset !== 'none');
      const bodyPadX = hasBodyBoxPad ? mm(2) : 0;
      const bodyPadY = hasBodyBoxPad ? mm(1.2) : 0;
      const bodyBlockIndentPx = mm((bodyBox?.indentLevel ?? 0) * 5);

      const contentStartX = bodyX + bodyPadX + (bodyDir === 'ltr' ? bodyBlockIndentPx : 0);
      const innerWidthPx = Math.max(mm(13), bodyWidthPx - bodyPadX * 2 - bodyBlockIndentPx);

      const salutationFontPx = pt(
        doc.typography.salutationFontSizePt ?? doc.typography.fontSizePt
      );
      const salutationHeightPx =
        page.includeSalutation && doc.salutation.trim()
          ? Math.max(lineHeightPx, salutationFontPx * doc.typography.lineHeight) * 1.15
          : 0;
      const linesHeightPx = page.lines.reduce((acc, l) => acc + mm(l.heightMm), 0);
      const totalBodyHeightPx = Math.max(
        lineHeightPx,
        salutationHeightPx + linesHeightPx + bodyPadY * 2
      );

      drawBoxDecoration(ctx, {
        xPx: bodyX,
        yTopPx: mm(page.startYMm),
        widthPx: bodyWidthPx,
        heightPx: totalBodyHeightPx,
        boxStyle: bodyBox,
      });

      let bodyCursorY = mm(page.startYMm) + bodyPadY;

      if (page.includeSalutation && doc.salutation.trim()) {
        const salBox = doc.blockStyles?.salutation;
        const salDir: TextDirection = salBox?.direction ?? bodyDir;
        const salPadX =
          Boolean(salBox?.shadingColor) ||
          (Boolean(salBox?.borderPreset) && salBox?.borderPreset !== 'none')
            ? mm(2)
            : 0;
        const salPadY = salPadX > 0 ? mm(1.2) : 0;
        const salIndentPx = mm((salBox?.indentLevel ?? 0) * 5);
        const salColor = colors.salutation ?? colors.bodyContent;
        const salAlign = doc.typography.salutationAlign ?? doc.typography.bodyAlign;
        const salBold = doc.typography.salutationBold ?? true;
        const salItalic = doc.typography.salutationItalic ?? doc.typography.bodyItalic ?? false;

        drawBoxDecoration(ctx, {
          xPx: contentStartX,
          yTopPx: bodyCursorY,
          widthPx: innerWidthPx,
          heightPx: salutationFontPx * 1.25 + salPadY * 2,
          boxStyle: salBox,
        });

        const salTokens = tokenizeSpans(
          parseInlineSpans(doc.salutation.trim()),
          salBold,
          salItalic,
          salBox
        );
        drawAlignedTokens(
          ctx,
          salTokens,
          contentStartX + salPadX + (salDir === 'ltr' ? salIndentPx : 0),
          bodyCursorY + salPadY + salutationFontPx,
          Math.max(mm(13), innerWidthPx - salPadX * 2 - salIndentPx),
          salAlign,
          true,
          salutationFontCss,
          salutationFontPx,
          salColor,
          collectedLinks,
          false,
          salDir,
          salBox
        );
        bodyCursorY += salutationHeightPx;
      }

      for (const line of page.lines) {
        if (line.kind === 'empty') {
          bodyCursorY += mm(line.heightMm);
          continue;
        }

        const lineIndentPx = mm((line.indentLevel ?? 0) * 5.5);
        const listOffsetPx = line.prefix ? mm(6.5) : 0;
        const availWidth = Math.max(mm(13), innerWidthPx - lineIndentPx - listOffsetPx);
        const baselineY = bodyCursorY + baseFontPx;
        const leftShift = bodyDir === 'ltr' ? lineIndentPx + listOffsetPx : 0;

        if (line.prefix) {
          ctx.font = buildFontString(fontCss, baseFontPx, true, false);
          ctx.fillStyle = colors.bodyContent;
          if (bodyDir === 'rtl') {
            ctx.textAlign = 'right';
            ctx.fillText(line.prefix, contentStartX + innerWidthPx - lineIndentPx - mm(1.2), baselineY);
            ctx.textAlign = 'left';
          } else {
            ctx.fillText(line.prefix, contentStartX + lineIndentPx + mm(1.2), baselineY);
          }
        }

        drawAlignedTokens(
          ctx,
          line.tokens,
          contentStartX + leftShift,
          baselineY,
          availWidth,
          doc.typography.bodyAlign,
          line.isLastLineInParagraph,
          fontCss,
          baseFontPx,
          colors.bodyContent,
          collectedLinks,
          false,
          bodyDir,
          bodyBox
        );

        bodyCursorY += mm(line.heightMm);
      }
    }

    // 7 & 8. Signature Block & Image on Final Page (only when visible)
    if (isLastPage && doc.signature.blockVisible !== false) {
      if (
        doc.signature.closingPhrase.trim() ||
        doc.signature.signatoryName.trim() ||
        doc.signature.signatoryRole.trim()
      ) {
        const sigCenterX = (doc.signature.xPercent / 100) * canvas.width;
        const sigCenterY = (doc.signature.yPercent / 100) * canvas.height;
        const sigHalfH = mm(doc.signature.widthMm * 0.24);
        const signatoryFontPx = pt(
          doc.typography.signatoryFontSizePt ?? doc.typography.fontSizePt
        );
        const sigLineRatio =
          doc.typography.signatoryLineHeight ?? doc.typography.lineHeight;
        const signatoryLineHeightPx = signatoryFontPx * sigLineRatio;
        const sigAlign = doc.typography.signatoryAlign ?? 'center';
        const sigBold = doc.typography.signatoryBold ?? false;
        const sigItalic = doc.typography.signatoryItalic ?? false;
        const sigColor = colors.signatory ?? '#0F172A';
        const sigBox = doc.blockStyles?.signature;
        const sigIndentPx = mm((sigBox?.indentLevel ?? 0) * 5);
        const sigWidthPxBox = Math.max(mm(doc.signature.widthMm), mm(45));
        const sigBoxLeft = sigCenterX - sigWidthPxBox / 2;

        const roleLines = doc.signature.signatoryRole.trim()
          ? (() => {
              ctx.font = buildFontString(signatoryFontCss, signatoryFontPx * 0.88, sigBold, sigItalic);
              return wrapPlainText(ctx, doc.signature.signatoryRole.trim(), mm(82));
            })()
          : [];

        const topTextY = sigCenterY - sigHalfH - mm(5);
        const bottomTextY =
          sigCenterY +
          sigHalfH +
          mm(5) +
          (doc.signature.signatoryName.trim() ? signatoryLineHeightPx * 0.9 : 0) +
          roleLines.length * signatoryLineHeightPx * 0.85;

        drawBoxDecoration(ctx, {
          xPx: sigBoxLeft - mm(2),
          yTopPx: topTextY,
          widthPx: sigWidthPxBox + mm(4),
          heightPx: Math.max(mm(20), bottomTextY - topTextY + mm(2)),
          boxStyle: sigBox,
        });

        const sigDir: TextDirection = sigBox?.direction ?? 'ltr';
        const sigTextXStart = sigBoxLeft + (sigDir === 'ltr' ? sigIndentPx : 0);
        const sigTextAvailW = Math.max(mm(20), sigWidthPxBox - sigIndentPx);

        if (doc.signature.closingPhrase.trim()) {
          const closingTokens = tokenizeSpans(
            parseInlineSpans(doc.signature.closingPhrase.trim()),
            sigBold,
            sigItalic,
            sigBox
          );
          drawAlignedTokens(
            ctx,
            closingTokens,
            sigTextXStart,
            sigCenterY - sigHalfH - mm(3),
            sigTextAvailW,
            sigAlign,
            true,
            signatoryFontCss,
            signatoryFontPx,
            sigColor,
            collectedLinks,
            false,
            sigDir,
            sigBox
          );
        }

        let labelY = sigCenterY + sigHalfH + mm(4.5);
        if (doc.signature.signatoryName.trim()) {
          const nameTokens = tokenizeSpans(
            parseInlineSpans(doc.signature.signatoryName.trim()),
            true,
            sigItalic,
            sigBox
          );
          drawAlignedTokens(
            ctx,
            nameTokens,
            sigTextXStart,
            labelY,
            sigTextAvailW,
            sigAlign,
            true,
            signatoryFontCss,
            signatoryFontPx,
            sigColor,
            collectedLinks,
            false,
            sigDir,
            sigBox
          );
          labelY += signatoryLineHeightPx * 0.9;
        }

        if (roleLines.length > 0) {
          const roleColor = colors.signatory ? sigColor : '#334155';
          for (const rl of roleLines) {
            const roleTokens = tokenizeSpans(
              parseInlineSpans(rl),
              sigBold,
              sigItalic,
              sigBox
            );
            drawAlignedTokens(
              ctx,
              roleTokens,
              sigTextXStart,
              labelY,
              sigTextAvailW,
              sigAlign,
              true,
              signatoryFontCss,
              signatoryFontPx * 0.88,
              roleColor,
              collectedLinks,
              false,
              sigDir,
              sigBox
            );
            labelY += signatoryLineHeightPx * 0.85;
          }
        }
        ctx.textAlign = 'left';
      }

      if (doc.signature.enabled && sigImg) {
        const drawW = mm(doc.signature.widthMm);
        const ratio = sigImg.height / Math.max(1, sigImg.width);
        const drawH = drawW * ratio;
        const centerX = (doc.signature.xPercent / 100) * canvas.width;
        const centerY = (doc.signature.yPercent / 100) * canvas.height;
        ctx.drawImage(sigImg, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH);
      }
    }

    // 9. Official School Seal Overlay on Final Page
    if (isLastPage && doc.seal.enabled && sealImg) {
      const drawW = mm(doc.seal.sizeMm);
      const ratio = sealImg.height / Math.max(1, sealImg.width);
      const drawH = drawW * ratio;
      const centerX = (doc.seal.xPercent / 100) * canvas.width;
      const centerY = (doc.seal.yPercent / 100) * canvas.height;

      ctx.save();
      ctx.globalAlpha = Math.max(0.15, Math.min(1, doc.seal.opacity));
      ctx.translate(centerX, centerY);
      ctx.rotate((doc.seal.rotationDeg * Math.PI) / 180);
      ctx.drawImage(sealImg, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }

    renderedPages.push({ canvas, links: collectedLinks });
  }

  return renderedPages;
}

export async function renderDocumentToCanvas(doc: LetterDocument): Promise<RenderedDocumentResult> {
  const pages = await renderDocumentPages(doc);
  return pages[0];
}

function triggerDownload(blobOrDataUrl: Blob | string, filename: string) {
  const link = document.createElement('a');
  if (typeof blobOrDataUrl === 'string') {
    link.href = blobOrDataUrl;
  } else {
    const url = URL.createObjectURL(blobOrDataUrl);
    link.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadLetterPdf(doc: LetterDocument): Promise<string> {
  const renderedPages = await renderDocumentPages(doc);

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  renderedPages.forEach((pageResult, idx) => {
    if (idx > 0) {
      pdf.addPage('a4', 'portrait');
    }
    const imgData = pageResult.canvas.toDataURL('image/jpeg', 0.94);
    pdf.addImage(imgData, 'JPEG', 0, 0, A4_WIDTH_MM, A4_HEIGHT_MM, undefined, 'FAST');

    for (const rect of pageResult.links) {
      pdf.link(rect.xMm, rect.yMm, rect.wMm, rect.hMm, { url: rect.url });
    }
  });

  const fileName = buildExportFileName(doc.subjectHeading, doc.dateIso, 'pdf');
  const pdfBlob = pdf.output('blob');
  triggerDownload(pdfBlob, fileName);
  return fileName;
}

export async function downloadLetterPng(doc: LetterDocument): Promise<string> {
  const renderedPages = await renderDocumentPages(doc);
  const baseFileName = buildExportFileName(doc.subjectHeading, doc.dateIso, 'png');

  if (renderedPages.length === 1) {
    const dataUrl = renderedPages[0].canvas.toDataURL('image/png');
    triggerDownload(dataUrl, baseFileName);
    return baseFileName;
  }

  renderedPages.forEach((pageResult, idx) => {
    const pageFileName = baseFileName.replace(/\.png$/i, `-page-${idx + 1}.png`);
    const dataUrl = pageResult.canvas.toDataURL('image/png');
    triggerDownload(dataUrl, pageFileName);
  });
  return baseFileName;
}

