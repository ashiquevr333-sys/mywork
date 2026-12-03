import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  FilePlus2,
  Move,
  PenTool,
  Printer,
  RotateCcw,
  Ruler,
  Stamp,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BlockBoxStyle,
  BlockPosition,
  FormatTarget,
  LetterBlocksLayout,
  LetterDocument,
  TextDirection,
  TextEffectPreset,
} from '../types/letter';
import { ensureGoogleFontLoaded } from '../utils/googleFonts';
import {
  clampPercentage,
  clearAllLetterBlocks,
  clearSingleLetterBlock,
  computeDefaultBlockLayout,
  formatLetterDate,
  getEffectiveColors,
  getEffectiveLayout,
  getLetterFontCss,
  parseInlineSpans,
  parseRichLines,
  resizeBoxHorizontal,
  type ParsedLine,
  type TextSpan,
} from '../utils/letterLayout';
import {
  A4_HEIGHT_MM,
  createCanvasTextMeasurer,
  PAGE_BREAK_MARKER,
  paginateBodyContent,
  type PaginatedVisualLine,
} from '../utils/letterPagination';
import {
  A4_WIDTH_MM,
  getActiveBlockHorizontalBounds,
  mmToPercentX,
  mmToPercentY,
  percentToMmX,
  percentToMmY,
  snapHorizontalPosition,
  snapVerticalPosition,
} from '../utils/rulerLayout';
import { generateSealSvg, svgToDataUrl } from '../utils/sealGenerator';
import {
  type ActiveRulerGuide,
  HorizontalRuler,
  RulerAlignmentQuickBar,
  VerticalRuler,
} from './PageRuler';

// Logical A4 sheet size at 96 DPI: 210mm x 297mm = 794px x 1123px
const LOGICAL_WIDTH_PX = 794;
const LOGICAL_HEIGHT_PX = 1123;
const PX_PER_MM = LOGICAL_WIDTH_PX / 210;
const PT_TO_PX = 96 / 72;

export type LetterPreviewBlockTarget =
  | 'refNumber'
  | 'date'
  | 'recipient'
  | 'subjectHeading'
  | 'bodyContent'
  | `bodyPage:${number}`
  | 'signature'
  | 'seal'
  | `extra:${string}`;

interface LetterPreviewProps {
  doc: LetterDocument;
  onChange: (updater: (prev: LetterDocument) => LetterDocument) => void;
  activeTarget?: FormatTarget;
  onSelectBlock?: (target: LetterPreviewBlockTarget) => void;
  onEditField?: (target: LetterPreviewBlockTarget) => void;
  onNotify?: (text: string) => void;
  selectAllSignal?: number;
  showFormattingMarks?: boolean;
}

type DragTarget =
  | 'refNumber'
  | 'date'
  | 'recipient'
  | 'subjectHeading'
  | 'bodyContent'
  | `bodyPage:${number}`
  | 'signature'
  | 'seal'
  | `extra:${string}`
  | null;

type ResizableBlockTarget =
  | 'recipient'
  | 'subjectHeading'
  | 'bodyContent'
  | `bodyPage:${number}`
  | `extra:${string}`;

function getBoxInlineStyles(boxStyle?: BlockBoxStyle): React.CSSProperties {
  if (!boxStyle) return {};
  const dir: TextDirection = boxStyle.direction ?? 'ltr';
  const preset = boxStyle.borderPreset ?? 'none';
  const bColor = boxStyle.borderColor || '#94A3B8';
  const bWidth = preset === 'left' ? '3px solid ' : '1.25px solid ';
  const borderCss = `1.25px solid ${bColor}`;
  const hasBorder = preset !== 'none';
  const hasShading = Boolean(boxStyle.shadingColor);
  const indentPx = (boxStyle.indentLevel ?? 0) * 5 * PX_PER_MM;

  const style: React.CSSProperties = {
    direction: dir,
  };

  if (hasShading) {
    style.backgroundColor = boxStyle.shadingColor;
  }
  if (hasBorder || hasShading) {
    const padX = `${2 * PX_PER_MM}px`;
    const padY = `${1.2 * PX_PER_MM}px`;
    style.paddingTop = padY;
    style.paddingBottom = padY;
    style.paddingLeft =
      dir === 'ltr' && indentPx > 0 ? `${2 * PX_PER_MM + indentPx}px` : padX;
    style.paddingRight =
      dir === 'rtl' && indentPx > 0 ? `${2 * PX_PER_MM + indentPx}px` : padX;
  } else if (indentPx > 0) {
    if (dir === 'rtl') style.paddingRight = `${indentPx}px`;
    else style.paddingLeft = `${indentPx}px`;
  }

  if (preset === 'all') style.border = borderCss;
  else if (preset === 'top') style.borderTop = borderCss;
  else if (preset === 'bottom') style.borderBottom = borderCss;
  else if (preset === 'left') style.borderLeft = `${bWidth}${bColor}`;
  else if (preset === 'right') style.borderRight = borderCss;
  else if (preset === 'top-bottom') {
    style.borderTop = borderCss;
    style.borderBottom = borderCss;
  }

  return style;
}

function getTextEffectCss(effect?: TextEffectPreset): React.CSSProperties {
  if (!effect || effect === 'none') return {};
  if (effect === 'shadow') {
    return { textShadow: '1.5px 1.5px 2.5px rgba(15, 23, 42, 0.35)' };
  }
  if (effect === 'glow') {
    return { textShadow: '0 0 6px rgba(14, 165, 233, 0.65)' };
  }
  if (effect === 'outline') {
    return {
      WebkitTextStroke: '0.65px #0A5C94',
      paintOrder: 'stroke fill',
    } as React.CSSProperties;
  }
  if (effect === 'emboss') {
    return {
      textShadow: '0 1px 0 rgba(255,255,255,0.9), 0 1.5px 2px rgba(15,23,42,0.32)',
    };
  }
  return {};
}

interface SpanStyleDefaults {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  subscript?: boolean;
  superscript?: boolean;
  highlightColor?: string;
}

function buildSpanStyle(
  span: Pick<
    TextSpan,
    'bold' | 'italic' | 'underline' | 'strikethrough' | 'subscript' | 'superscript' | 'highlightColor' | 'href'
  >,
  defaults: SpanStyleDefaults,
  linkColor?: string,
  forceLinkStyle = false
): React.CSSProperties {
  const isUnderline = Boolean(span.underline || defaults.underline || forceLinkStyle);
  const isStrike = Boolean(span.strikethrough || defaults.strikethrough);
  const isSub = Boolean(span.subscript || (defaults.subscript && !span.superscript));
  const isSup = Boolean(span.superscript || (defaults.superscript && !span.subscript && !isSub));
  const hl = span.highlightColor || defaults.highlightColor;

  const decorParts: string[] = [];
  if (isUnderline) decorParts.push('underline');
  if (isStrike) decorParts.push('line-through');

  const style: React.CSSProperties = {
    fontWeight: span.bold || defaults.bold ? 700 : 400,
    fontStyle: span.italic || defaults.italic ? 'italic' : 'normal',
    ...(decorParts.length > 0
      ? {
          textDecorationLine: decorParts.join(' '),
          textUnderlineOffset: isUnderline ? '3px' : undefined,
        }
      : {}),
    ...(isSub
      ? { fontSize: '0.74em', verticalAlign: 'sub', lineHeight: 0 }
      : isSup
      ? { fontSize: '0.74em', verticalAlign: 'super', lineHeight: 0 }
      : {}),
    ...(hl ? { backgroundColor: hl, borderRadius: '2px', padding: '0 1px' } : {}),
    ...(forceLinkStyle && linkColor ? { color: linkColor } : {}),
  };

  return style;
}

function InlineTextRuns({
  text,
  defaults,
}: {
  text: string;
  defaults: SpanStyleDefaults;
}) {
  const spans = parseInlineSpans(text);
  return (
    <>
      {spans.map((span, idx) => (
        <span key={idx} style={buildSpanStyle(span, defaults)}>
          {span.text}
        </span>
      ))}
    </>
  );
}

function RichBlockLines({
  lines,
  lineHeight,
  emptyHeightPx,
  defaultBold = false,
  defaultItalic = false,
  underline = false,
  strikethrough = false,
  subscript = false,
  superscript = false,
  highlightColor,
  textEffect = 'none',
  linkColor = '#0A5C94',
  onLinkClick,
  direction = 'ltr',
  showFormattingMarks = false,
  textAlign = 'left',
}: {
  lines: ParsedLine[];
  lineHeight?: number;
  emptyHeightPx: number;
  defaultBold?: boolean;
  defaultItalic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  subscript?: boolean;
  superscript?: boolean;
  highlightColor?: string;
  textEffect?: TextEffectPreset;
  linkColor?: string;
  onLinkClick?: boolean;
  direction?: TextDirection;
  showFormattingMarks?: boolean;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
}) {
  const effectCss = getTextEffectCss(textEffect);
  return (
    <>
      {lines.map((line, index) => {
        if (line.kind === 'empty') {
          return (
            <div
              key={index}
              style={{ height: `${emptyHeightPx}px` }}
              className="relative"
            >
              {showFormattingMarks && (
                <span
                  aria-hidden="true"
                  className="no-print pointer-events-none select-none text-[10px] text-[#0A5C94]/45"
                >
                  ¶
                </span>
              )}
            </div>
          );
        }

        const isList = line.kind === 'bullet' || line.kind === 'numbered';
        const lineIndentPx = (line.indentLevel ?? 0) * 5.5 * PX_PER_MM;
        const listOffsetPx = isList ? 6.5 * PX_PER_MM : 0;
        const totalPadPx = lineIndentPx + listOffsetPx;
        const markerInsetPx = lineIndentPx + 1.2 * PX_PER_MM;

        return (
          <div
            key={index}
            style={{
              paddingLeft: direction === 'ltr' && totalPadPx > 0 ? `${totalPadPx}px` : undefined,
              paddingRight: direction === 'rtl' && totalPadPx > 0 ? `${totalPadPx}px` : undefined,
              lineHeight,
              textAlign,
              textAlignLast: textAlign === 'justify' ? 'left' : undefined,
              ...effectCss,
            }}
            className="relative"
          >
            {isList && line.prefix && (
              <span
                style={
                  direction === 'rtl'
                    ? { right: `${markerInsetPx}px` }
                    : { left: `${markerInsetPx}px` }
                }
                className="absolute font-bold"
              >
                {line.prefix}
              </span>
            )}
            <span>
              {line.spans.map((span, sIdx) =>
                span.href && onLinkClick ? (
                  <a
                    key={sIdx}
                    href={span.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={buildSpanStyle(
                      span,
                      {
                        bold: defaultBold,
                        italic: defaultItalic,
                        underline,
                        strikethrough,
                        subscript,
                        superscript,
                        highlightColor,
                      },
                      linkColor,
                      true
                    )}
                  >
                    {span.text}
                  </a>
                ) : (
                  <span
                    key={sIdx}
                    style={buildSpanStyle(span, {
                      bold: defaultBold,
                      italic: defaultItalic,
                      underline,
                      strikethrough,
                      subscript,
                      superscript,
                      highlightColor,
                    })}
                  >
                    {span.text}
                  </span>
                )
              )}
            </span>
            {showFormattingMarks && (
              <span
                aria-hidden="true"
                className="no-print pointer-events-none ml-0.5 select-none text-[10px] font-normal text-[#0A5C94]/45"
              >
                ¶
              </span>
            )}
          </div>
        );
      })}
    </>
  );
}

function PaginatedBodyLines({
  lines,
  bodyAlign,
  linkColor = '#0A5C94',
  direction = 'ltr',
  showFormattingMarks = false,
  defaultUnderline = false,
  defaultStrikethrough = false,
  defaultSubscript = false,
  defaultSuperscript = false,
  defaultHighlightColor,
  textEffect = 'none',
}: {
  lines: PaginatedVisualLine[];
  bodyAlign: 'left' | 'center' | 'right' | 'justify';
  linkColor?: string;
  direction?: TextDirection;
  showFormattingMarks?: boolean;
  defaultUnderline?: boolean;
  defaultStrikethrough?: boolean;
  defaultSubscript?: boolean;
  defaultSuperscript?: boolean;
  defaultHighlightColor?: string;
  textEffect?: TextEffectPreset;
}) {
  const effectCss = getTextEffectCss(textEffect);
  return (
    <>
      {lines.map((line, index) => {
        const heightPx = line.heightMm * PX_PER_MM;
        if (line.kind === 'empty') {
          return (
            <div key={index} style={{ height: `${heightPx}px` }} className="relative">
              {showFormattingMarks && (
                <span
                  aria-hidden="true"
                  className="no-print pointer-events-none select-none text-[10px] text-[#0A5C94]/45"
                >
                  ¶
                </span>
              )}
            </div>
          );
        }

        const hasPrefix = Boolean(line.prefix);
        const lineIndentPx = (line.indentLevel ?? 0) * 5.5 * PX_PER_MM;
        const listOffsetPx = hasPrefix ? 6.5 * PX_PER_MM : 0;
        const totalPadPx = lineIndentPx + listOffsetPx;
        const markerInsetPx = lineIndentPx + 1.2 * PX_PER_MM;

        return (
          <div
            key={index}
            style={{
              height: `${heightPx}px`,
              paddingLeft: direction === 'ltr' && totalPadPx > 0 ? `${totalPadPx}px` : undefined,
              paddingRight: direction === 'rtl' && totalPadPx > 0 ? `${totalPadPx}px` : undefined,
              textAlign: bodyAlign,
              textAlignLast:
                bodyAlign === 'justify' && !line.isLastLineInParagraph ? 'justify' : undefined,
              ...effectCss,
            }}
            className="relative whitespace-pre"
          >
            {line.prefix && (
              <span
                style={
                  direction === 'rtl'
                    ? { right: `${markerInsetPx}px` }
                    : { left: `${markerInsetPx}px` }
                }
                className="absolute font-bold"
              >
                {line.prefix}
              </span>
            )}
            <span>
              {line.tokens.map((tok, tIdx) =>
                tok.href ? (
                  <a
                    key={tIdx}
                    href={tok.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={buildSpanStyle(
                      tok,
                      {
                        underline: defaultUnderline,
                        strikethrough: defaultStrikethrough,
                        subscript: defaultSubscript,
                        superscript: defaultSuperscript,
                        highlightColor: defaultHighlightColor,
                      },
                      linkColor,
                      true
                    )}
                  >
                    {tok.text}
                  </a>
                ) : (
                  <span
                    key={tIdx}
                    style={buildSpanStyle(tok, {
                      underline: defaultUnderline,
                      strikethrough: defaultStrikethrough,
                      subscript: defaultSubscript,
                      superscript: defaultSuperscript,
                      highlightColor: defaultHighlightColor,
                    })}
                  >
                    {tok.text}
                  </span>
                )
              )}
            </span>
            {showFormattingMarks && line.isLastLineInParagraph && (
              <span
                aria-hidden="true"
                className="no-print pointer-events-none ml-0.5 select-none text-[10px] font-normal text-[#0A5C94]/45"
              >
                ¶
              </span>
            )}
          </div>
        );
      })}
    </>
  );
}

function HorizontalResizeHandles({
  testIdPrefix,
  visible,
  onResizeDown,
  onResizeMove,
  onResizeUp,
  onKeyboardResize,
}: {
  testIdPrefix: string;
  visible: boolean;
  onResizeDown: (edge: 'left' | 'right', e: React.PointerEvent<HTMLDivElement>) => void;
  onResizeMove: (edge: 'left' | 'right', e: React.PointerEvent<HTMLDivElement>) => void;
  onResizeUp: () => void;
  onKeyboardResize: (edge: 'left' | 'right', deltaPct: number) => void;
}) {
  const handleEdgeKey = (edge: 'left' | 'right', e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 3 : 1;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      onKeyboardResize(edge, -step);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      onKeyboardResize(edge, step);
    }
  };

  return (
    <>
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Resize box left edge (Left or Right arrows)"
        data-testid={`resize-left-${testIdPrefix}`}
        onPointerDown={(e) => onResizeDown('left', e)}
        onPointerMove={(e) => onResizeMove('left', e)}
        onPointerUp={onResizeUp}
        onPointerCancel={onResizeUp}
        onKeyDown={(e) => handleEdgeKey('left', e)}
        className={`no-print absolute -left-1.5 top-0 bottom-0 z-30 flex w-3 cursor-ew-resize items-center justify-center focus:opacity-100 focus-visible:outline-none ${
          visible ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        <span className="h-4 w-1.5 rounded-full bg-[#0A5C94] shadow-xs ring-1 ring-white" />
      </div>

      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Resize box right edge (Left or Right arrows)"
        data-testid={`resize-right-${testIdPrefix}`}
        onPointerDown={(e) => onResizeDown('right', e)}
        onPointerMove={(e) => onResizeMove('right', e)}
        onPointerUp={onResizeUp}
        onPointerCancel={onResizeUp}
        onKeyDown={(e) => handleEdgeKey('right', e)}
        className={`no-print absolute -right-1.5 top-0 bottom-0 z-30 flex w-3 cursor-ew-resize items-center justify-center focus:opacity-100 focus-visible:outline-none ${
          visible ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        <span className="h-4 w-1.5 rounded-full bg-[#0A5C94] shadow-xs ring-1 ring-white" />
      </div>
    </>
  );
}

export function LetterPreview({
  doc,
  onChange,
  activeTarget,
  onSelectBlock,
  onEditField,
  onNotify,
  selectAllSignal = 0,
  showFormattingMarks = false,
}: LetterPreviewProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const paperRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const dragOffsetRef = useRef<{ dxPct: number; dyPct: number }>({ dxPct: 0, dyPct: 0 });
  const activePaperIndexRef = useRef<number>(0);

  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [fitScale, setFitScale] = useState(0.66);
  const [showMarginGuides, setShowMarginGuides] = useState(false);
  const [showRuler, setShowRuler] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [activeGuide, setActiveGuide] = useState<ActiveRulerGuide | null>(null);
  const [dragTarget, setDragTarget] = useState<DragTarget>(null);
  const [selectedTarget, setSelectedTarget] = useState<DragTarget>(null);
  const activeRulerTarget = selectedTarget ?? activeTarget ?? 'bodyContent';
  const [allBlocksSelected, setAllBlocksSelected] = useState(false);
  const [resizeState, setResizeState] = useState<{
    target: ResizableBlockTarget;
    edge: 'left' | 'right';
    paperIndex: number;
  } | null>(null);
  const [letterheadFailed, setLetterheadFailed] = useState(false);
  const [fontReadyTick, setFontReadyTick] = useState(0);

  useEffect(() => {
    if (selectAllSignal > 0) {
      setAllBlocksSelected(true);
      setSelectedTarget(null);
      paperRefs.current[0]?.focus({ preventScroll: true });
    }
  }, [selectAllSignal]);

  useEffect(() => {
    setLetterheadFailed(false);
  }, [doc.letterhead.imageUrl]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    let rafId = 0;
    const updateFit = () => {
      const rulerPadW = showRuler ? 80 : 48;
      const rulerPadH = showRuler ? 76 : 40;
      const availW = Math.max(260, el.clientWidth - rulerPadW);
      const availH = Math.max(320, el.clientHeight - rulerPadH);
      const scaleW = availW / LOGICAL_WIDTH_PX;
      const scaleH = availH / LOGICAL_HEIGHT_PX;
      const rawNext = Math.min(1, Math.max(0.32, Math.min(scaleW, scaleH)));
      const next = Math.round(rawNext * 100) / 100;
      setFitScale((prev) => (Math.abs(prev - next) < 0.015 ? prev : next));
    };

    updateFit();
    const observer = new ResizeObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateFit);
    });
    observer.observe(el);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [showRuler]);

  const activeScale = zoomMode === 'fit' ? fitScale : zoomMode;

  const extraHeadings = useMemo(() => doc.extraHeadings ?? [], [doc.extraHeadings]);
  const effectiveLayout = useMemo(() => getEffectiveLayout(doc), [doc]);
  const colors = useMemo(() => getEffectiveColors(doc), [doc]);

  const parsedRecipientLines = useMemo(
    () => parseRichLines(doc.recipientBlock),
    [doc.recipientBlock]
  );
  const parsedHeadingLines = useMemo(
    () => parseRichLines(doc.subjectHeading.trim()),
    [doc.subjectHeading]
  );
  const parsedExtraHeadings = useMemo(
    () => extraHeadings.map((h) => ({ block: h, lines: parseRichLines(h.text.trim()) })),
    [extraHeadings]
  );

  const measureTextWidth = useMemo(() => createCanvasTextMeasurer(), []);

  const paginatedPages = useMemo(
    () =>
      paginateBodyContent({
        doc,
        layout: effectiveLayout,
        measureWidth: measureTextWidth,
      }),
    [doc, effectiveLayout, measureTextWidth, fontReadyTick]
  );

  const activeSignatureUrl = doc.signature.removeWhiteBg
    ? doc.signature.processedDataUrl || doc.signature.rawDataUrl
    : doc.signature.rawDataUrl;

  const activeSealUrl = useMemo(() => {
    if (!doc.seal.enabled) return null;
    if (doc.seal.mode === 'generated') {
      return svgToDataUrl(generateSealSvg(doc.seal.custom));
    }
    return doc.seal.removeWhiteBg
      ? doc.seal.uploadedProcessedUrl || doc.seal.uploadedRawUrl
      : doc.seal.uploadedRawUrl;
  }, [doc.seal]);

  const fontLoadKey = [
    doc.typography.fontFamily,
    doc.typography.recipientFontFamily,
    doc.typography.headingFontFamily,
    doc.typography.dateFontFamily || '',
    doc.typography.refFontFamily || '',
    doc.typography.salutationFontFamily || '',
    doc.typography.signatoryFontFamily || '',
    ...extraHeadings.map((extra) => extra.fontFamily),
  ].join('|');

  useEffect(() => {
    let active = true;
    const uniqueFonts = Array.from(new Set(fontLoadKey.split('|').filter(Boolean)));
    const loads = uniqueFonts.map((fontName) => ensureGoogleFontLoaded(fontName));
    void Promise.all(loads)
      .then(() => {
        if (typeof document !== 'undefined' && document.fonts?.ready) {
          return document.fonts.ready;
        }
        return undefined;
      })
      .then(() => {
        if (active) setFontReadyTick((t) => t + 1);
      });
    return () => {
      active = false;
    };
  }, [fontLoadKey]);

  const getTargetCurrentCoords = (target: NonNullable<DragTarget>): { x: number; y: number } => {
    if (target === 'signature') return { x: doc.signature.xPercent, y: doc.signature.yPercent };
    if (target === 'seal') return { x: doc.seal.xPercent, y: doc.seal.yPercent };
    if (target.startsWith('extra:')) {
      const id = target.slice(6);
      const found = extraHeadings.find((h) => h.id === id);
      if (found) return { x: found.position.xPercent, y: found.position.yPercent };
    }
    if (target.startsWith('bodyPage:')) {
      const pageIdx = Number(target.slice(9));
      const custom = effectiveLayout.bodyPages?.[pageIdx];
      const rendered = paginatedPages[pageIdx];
      const defaultY = (Math.max(8, doc.margins.topMm) / A4_HEIGHT_MM) * 100;
      return {
        x: custom?.xPercent ?? rendered?.xPercent ?? effectiveLayout.bodyContent.xPercent,
        y: custom?.yPercent ?? (rendered ? (rendered.startYMm / A4_HEIGHT_MM) * 100 : defaultY),
      };
    }
    if (
      target === 'refNumber' ||
      target === 'date' ||
      target === 'recipient' ||
      target === 'subjectHeading' ||
      target === 'bodyContent'
    ) {
      const pos = effectiveLayout[target];
      return { x: pos.xPercent, y: pos.yPercent };
    }
    return { x: 10, y: 10 };
  };

  const applyDraggedCoords = (target: NonNullable<DragTarget>, xPct: number, yPct: number) => {
    onChange((prev) => {
      if (target === 'signature') {
        return {
          ...prev,
          signature: { ...prev.signature, xPercent: xPct, yPercent: yPct },
        };
      }
      if (target === 'seal') {
        return {
          ...prev,
          seal: { ...prev.seal, xPercent: xPct, yPercent: yPct },
        };
      }
      if (target.startsWith('extra:')) {
        const id = target.slice(6);
        return {
          ...prev,
          extraHeadings: (prev.extraHeadings ?? []).map((h) =>
            h.id === id ? { ...h, position: { ...h.position, xPercent: xPct, yPercent: yPct } } : h
          ),
        };
      }
      if (target.startsWith('bodyPage:')) {
        const pageIdx = Number(target.slice(9));
        const currLayout = getEffectiveLayout(prev);
        const existingPage = currLayout.bodyPages?.[pageIdx];
        return {
          ...prev,
          layout: {
            ...currLayout,
            bodyPages: {
              ...(currLayout.bodyPages ?? {}),
              [pageIdx]: {
                xPercent: xPct,
                yPercent: yPct,
                widthPercent: existingPage?.widthPercent ?? currLayout.bodyContent.widthPercent,
              },
            },
          },
        };
      }

      const layoutKey = target as 'refNumber' | 'date' | 'recipient' | 'subjectHeading' | 'bodyContent';
      const currLayout = getEffectiveLayout(prev);
      const existingBlock: BlockPosition = currLayout[layoutKey];
      return {
        ...prev,
        layout: {
          ...currLayout,
          [layoutKey]: {
            ...existingBlock,
            xPercent: xPct,
            yPercent: yPct,
          },
        },
      };
    });
  };

  const handleDragPointerDown = (
    target: NonNullable<DragTarget>,
    paperIndex: number,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if ((e.target as HTMLElement).closest('a, button')) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
    setAllBlocksSelected(false);
    setSelectedTarget(target);
    onSelectBlock?.(target);
    activePaperIndexRef.current = paperIndex;

    const paper = paperRefs.current[paperIndex];
    if (paper) {
      const rect = paper.getBoundingClientRect();
      const pointerXPct = ((e.clientX - rect.left) / rect.width) * 100;
      const pointerYPct = ((e.clientY - rect.top) / rect.height) * 100;
      const current = getTargetCurrentCoords(target);
      dragOffsetRef.current = {
        dxPct: pointerXPct - current.x,
        dyPct: pointerYPct - current.y,
      };
    } else {
      dragOffsetRef.current = { dxPct: 0, dyPct: 0 };
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setDragTarget(target);
  };

  const handleDragPointerMove = (
    target: NonNullable<DragTarget>,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (dragTarget !== target) return;
    const paper = paperRefs.current[activePaperIndexRef.current];
    if (!paper) return;
    const rect = paper.getBoundingClientRect();
    const rawXPct = ((e.clientX - rect.left) / rect.width) * 100 - dragOffsetRef.current.dxPct;
    const rawYPct = ((e.clientY - rect.top) / rect.height) * 100 - dragOffsetRef.current.dyPct;

    const isCenteredAsset = target === 'signature' || target === 'seal';
    let xPct = clampPercentage(rawXPct, isCenteredAsset ? 8 : 2, isCenteredAsset ? 92 : 90);
    let yPct = clampPercentage(rawYPct, isCenteredAsset ? 12 : 2, isCenteredAsset ? 90 : 94);

    if (snapEnabled) {
      const bounds = getActiveBlockHorizontalBounds(doc, target);
      const xCandidates = [
        doc.margins.leftMm,
        A4_WIDTH_MM / 2,
        A4_WIDTH_MM - doc.margins.rightMm,
        percentToMmX(effectiveLayout.refNumber.xPercent),
        percentToMmX(effectiveLayout.recipient.xPercent),
        percentToMmX(effectiveLayout.subjectHeading.xPercent),
        percentToMmX(effectiveLayout.bodyContent.xPercent),
      ];
      const yCandidates = [
        doc.margins.topMm,
        A4_HEIGHT_MM / 2,
        A4_HEIGHT_MM - doc.margins.bottomMm,
      ];

      const snappedX = snapHorizontalPosition(
        percentToMmX(xPct),
        isCenteredAsset ? 0 : percentToMmX(bounds.widthPercent),
        xCandidates,
        2.2,
        isCenteredAsset
      );
      const snappedY = snapVerticalPosition(percentToMmY(yPct), yCandidates, 2.2);

      if (snappedX.guideXMm !== null) {
        xPct = clampPercentage(
          mmToPercentX(snappedX.xMm),
          isCenteredAsset ? 8 : 2,
          isCenteredAsset ? 92 : 90
        );
      }
      if (snappedY.guideYMm !== null) {
        yPct = clampPercentage(
          mmToPercentY(snappedY.yMm),
          isCenteredAsset ? 12 : 2,
          isCenteredAsset ? 90 : 94
        );
      }

      if (snappedX.guideXMm !== null || snappedY.guideYMm !== null) {
        const parts: string[] = [];
        if (snappedX.guideXMm !== null) parts.push(`X ${snappedX.guideXMm} mm`);
        if (snappedY.guideYMm !== null) parts.push(`Y ${snappedY.guideYMm} mm`);
        setActiveGuide({
          ...(snappedX.guideXMm !== null ? { xMm: snappedX.guideXMm } : {}),
          ...(snappedY.guideYMm !== null ? { yMm: snappedY.guideYMm } : {}),
          label: parts.join(' · '),
        });
      } else {
        setActiveGuide(null);
      }
    }

    applyDraggedCoords(target, xPct, yPct);
  };

  const handleDragPointerUp = () => {
    setDragTarget(null);
    setActiveGuide(null);
  };

  const handleResizePointerDown = (
    target: ResizableBlockTarget,
    edge: 'left' | 'right',
    paperIndex: number,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedTarget(target);
    setResizeState({ target, edge, paperIndex });
  };

  const handleResizePointerMove = (
    target: ResizableBlockTarget,
    edge: 'left' | 'right',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!resizeState || resizeState.target !== target || resizeState.edge !== edge) return;
    const paper = paperRefs.current[resizeState.paperIndex];
    if (!paper) return;
    const rect = paper.getBoundingClientRect();
    let pointerXPct = ((e.clientX - rect.left) / rect.width) * 100;

    if (snapEnabled) {
      const snapped = snapHorizontalPosition(
        percentToMmX(pointerXPct),
        0,
        [doc.margins.leftMm, A4_WIDTH_MM / 2, A4_WIDTH_MM - doc.margins.rightMm],
        2.2,
        true
      );
      if (snapped.guideXMm !== null) {
        pointerXPct = mmToPercentX(snapped.guideXMm);
        setActiveGuide({ xMm: snapped.guideXMm, label: `Edge · ${snapped.guideXMm} mm` });
      } else {
        setActiveGuide(null);
      }
    }

    onChange((prev) => {
      if (target.startsWith('extra:')) {
        const id = target.slice(6);
        return {
          ...prev,
          extraHeadings: (prev.extraHeadings ?? []).map((h) => {
            if (h.id !== id) return h;
            const resized = resizeBoxHorizontal(
              h.position.xPercent,
              h.position.widthPercent ?? 81,
              edge,
              pointerXPct
            );
            return {
              ...h,
              position: {
                ...h.position,
                xPercent: resized.xPercent,
                widthPercent: resized.widthPercent,
              },
            };
          }),
        };
      }

      if (target.startsWith('bodyPage:')) {
        const pageIdx = Number(target.slice(9));
        const currLayout = getEffectiveLayout(prev);
        const existingPage = currLayout.bodyPages?.[pageIdx];
        const currX = existingPage?.xPercent ?? currLayout.bodyContent.xPercent;
        const currY =
          existingPage?.yPercent ?? (Math.max(8, prev.margins.topMm) / A4_HEIGHT_MM) * 100;
        const currW = existingPage?.widthPercent ?? currLayout.bodyContent.widthPercent ?? 81;
        const resized = resizeBoxHorizontal(currX, currW, edge, pointerXPct);
        return {
          ...prev,
          layout: {
            ...currLayout,
            bodyPages: {
              ...(currLayout.bodyPages ?? {}),
              [pageIdx]: {
                xPercent: resized.xPercent,
                yPercent: currY,
                widthPercent: resized.widthPercent,
              },
            },
          },
        };
      }

      const layoutKey = target as 'recipient' | 'subjectHeading' | 'bodyContent';
      const currLayout = getEffectiveLayout(prev);
      const currBox = currLayout[layoutKey];
      const resized = resizeBoxHorizontal(
        currBox.xPercent,
        currBox.widthPercent ?? 81,
        edge,
        pointerXPct
      );
      return {
        ...prev,
        layout: {
          ...currLayout,
          [layoutKey]: {
            ...currBox,
            xPercent: resized.xPercent,
            widthPercent: resized.widthPercent,
          },
        },
      };
    });
  };

  const handleResizePointerUp = () => {
    setResizeState(null);
    setActiveGuide(null);
  };

  const applyKeyboardResize = (
    target: ResizableBlockTarget,
    edge: 'left' | 'right',
    deltaPct: number
  ) => {
    onChange((prev) => {
      if (target.startsWith('extra:')) {
        const id = target.slice(6);
        return {
          ...prev,
          extraHeadings: (prev.extraHeadings ?? []).map((h) => {
            if (h.id !== id) return h;
            const currW = h.position.widthPercent ?? 81;
            const edgeXPct = edge === 'left' ? h.position.xPercent : h.position.xPercent + currW;
            const resized = resizeBoxHorizontal(
              h.position.xPercent,
              currW,
              edge,
              edgeXPct + deltaPct
            );
            return {
              ...h,
              position: {
                ...h.position,
                xPercent: resized.xPercent,
                widthPercent: resized.widthPercent,
              },
            };
          }),
        };
      }

      if (target.startsWith('bodyPage:')) {
        const pageIdx = Number(target.slice(9));
        const currLayout = getEffectiveLayout(prev);
        const existingPage = currLayout.bodyPages?.[pageIdx];
        const currX = existingPage?.xPercent ?? currLayout.bodyContent.xPercent;
        const currY =
          existingPage?.yPercent ?? (Math.max(8, prev.margins.topMm) / A4_HEIGHT_MM) * 100;
        const currW = existingPage?.widthPercent ?? currLayout.bodyContent.widthPercent ?? 81;
        const edgeXPct = edge === 'left' ? currX : currX + currW;
        const resized = resizeBoxHorizontal(currX, currW, edge, edgeXPct + deltaPct);
        return {
          ...prev,
          layout: {
            ...currLayout,
            bodyPages: {
              ...(currLayout.bodyPages ?? {}),
              [pageIdx]: {
                xPercent: resized.xPercent,
                yPercent: currY,
                widthPercent: resized.widthPercent,
              },
            },
          },
        };
      }

      const layoutKey = target as 'recipient' | 'subjectHeading' | 'bodyContent';
      const currLayout = getEffectiveLayout(prev);
      const currBox = currLayout[layoutKey];
      const currW = currBox.widthPercent ?? 81;
      const edgeXPct = edge === 'left' ? currBox.xPercent : currBox.xPercent + currW;
      const resized = resizeBoxHorizontal(currBox.xPercent, currW, edge, edgeXPct + deltaPct);
      return {
        ...prev,
        layout: {
          ...currLayout,
          [layoutKey]: {
            ...currBox,
            xPercent: resized.xPercent,
            widthPercent: resized.widthPercent,
          },
        },
      };
    });
  };

  const handleClearSelection = (target: DragTarget) => {
    if (allBlocksSelected) {
      onChange((prev) => clearAllLetterBlocks(prev));
      setAllBlocksSelected(false);
      setSelectedTarget(null);
      onNotify?.('Removed all letter content (Ctrl+Z to undo).');
      requestAnimationFrame(() => paperRefs.current[0]?.focus({ preventScroll: true }));
      return;
    }
    if (!target) return;
    onChange((prev) => clearSingleLetterBlock(prev, target));
    setSelectedTarget(null);
    onNotify?.('Removed selected block (Ctrl+Z to undo).');
    requestAnimationFrame(() => paperRefs.current[0]?.focus({ preventScroll: true }));
  };

  const handleNudge = (target: NonNullable<DragTarget>, e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      e.stopPropagation();
      setAllBlocksSelected(true);
      setSelectedTarget(null);
      paperRefs.current[0]?.focus({ preventScroll: true });
      return;
    }

    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      setAllBlocksSelected(false);
      onEditField?.(target);
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setAllBlocksSelected(false);
      setSelectedTarget(null);
      (e.currentTarget as HTMLElement).blur();
      return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      handleClearSelection(target);
      return;
    }

    const isResizable =
      target === 'recipient' ||
      target === 'subjectHeading' ||
      target === 'bodyContent' ||
      target.startsWith('bodyPage:') ||
      target.startsWith('extra:');

    if (isResizable && (e.key === '[' || e.key === ']' || (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')))) {
      e.preventDefault();
      const delta = e.key === '[' || e.key === 'ArrowLeft' ? (e.shiftKey ? -4 : -2) : (e.shiftKey ? 4 : 2);
      applyKeyboardResize(target as ResizableBlockTarget, 'right', delta);
      return;
    }

    const step = e.shiftKey ? 2 : 0.6;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;

    e.preventDefault();
    const current = getTargetCurrentCoords(target);
    const isCenteredAsset = target === 'signature' || target === 'seal';
    const xPct = clampPercentage(current.x + dx, isCenteredAsset ? 8 : 2, isCenteredAsset ? 92 : 90);
    const yPct = clampPercentage(current.y + dy, isCenteredAsset ? 12 : 2, isCenteredAsset ? 90 : 94);
    applyDraggedCoords(target, xPct, yPct);
  };

  const handleResetLayout = () => {
    onChange((prev) => {
      const defaults = computeDefaultBlockLayout(prev);
      const resetExtras = (prev.extraHeadings ?? []).map((h, idx) => ({
        ...h,
        position: {
          xPercent: defaults.subjectHeading.xPercent,
          yPercent: Math.min(82, Math.round((defaults.subjectHeading.yPercent + (idx + 1) * 4.8) * 10) / 10),
          widthPercent: defaults.subjectHeading.widthPercent ?? 81,
        },
      }));
      return {
        ...prev,
        layout: undefined,
        extraHeadings: resetExtras,
      };
    });
  };

  const handleAddNextPage = () => {
    onChange((prev) => {
      const trimmedEnd = prev.bodyContent.replace(/\s+$/, '');
      const sep = trimmedEnd ? `\n${PAGE_BREAK_MARKER}\n` : `${PAGE_BREAK_MARKER}\n`;
      return {
        ...prev,
        bodyContent: trimmedEnd + sep,
      };
    });
    window.setTimeout(() => {
      if (stageRef.current) {
        stageRef.current.scrollTo({
          top: stageRef.current.scrollHeight,
          behavior: 'smooth',
        });
      }
    }, 60);
  };

  const baseFontPx = doc.typography.fontSizePt * PT_TO_PX;
  const refFontPx = (doc.typography.refFontSizePt ?? doc.typography.fontSizePt * 0.95) * PT_TO_PX;
  const dateFontPx = (doc.typography.dateFontSizePt ?? doc.typography.fontSizePt * 0.95) * PT_TO_PX;
  const salutationFontPx =
    (doc.typography.salutationFontSizePt ?? doc.typography.fontSizePt) * PT_TO_PX;
  const signatoryFontPx =
    (doc.typography.signatoryFontSizePt ?? doc.typography.fontSizePt) * PT_TO_PX;
  const recipientFontPx = (doc.typography.recipientFontSizePt ?? doc.typography.fontSizePt) * PT_TO_PX;
  const headingFontPx =
    (doc.typography.headingFontSizePt || doc.typography.fontSizePt * 1.08) * PT_TO_PX;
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
  const formattedDate = formatLetterDate(doc.dateIso, doc.dateFormat);
  const showRefPrefix = doc.showRefPrefix ?? true;
  const showDatePrefix = doc.showDatePrefix ?? true;
  const refDisplayText = doc.refNumber.trim()
    ? showRefPrefix
      ? `Ref: ${doc.refNumber.trim()}`
      : doc.refNumber.trim()
    : '';
  const dateDisplayText = formattedDate
    ? showDatePrefix
      ? `Date: ${formattedDate}`
      : formattedDate
    : '';
  const sigWidthPx = doc.signature.widthMm * PX_PER_MM;
  const sealSizePx = doc.seal.sizeMm * PX_PER_MM;

  const hasCustomLayout = Boolean(doc.layout);
  const isSignatureBlockVisible =
    doc.signature.blockVisible !== false &&
    (doc.signature.enabled ||
      Boolean(doc.signature.closingPhrase.trim()) ||
      Boolean(doc.signature.signatoryName.trim()));

  const blockHoverClasses = (target: NonNullable<DragTarget>) => {
    const isActive = allBlocksSelected || dragTarget === target || selectedTarget === target;
    return `group absolute z-10 cursor-grab active:cursor-grabbing rounded px-1.5 py-0.5 -mx-1.5 -my-0.5 transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] ${
      isActive
        ? 'ring-2 ring-[#0A5C94] bg-blue-50/20 z-20'
        : 'hover:ring-1 hover:ring-dashed hover:ring-[#0A5C94]/65'
    }`;
  };

  const refBold = doc.typography.refBold ?? true;
  const refItalic = doc.typography.refItalic ?? false;
  const refAlign = doc.typography.refAlign ?? 'left';
  const dateBold = doc.typography.dateBold ?? true;
  const dateItalic = doc.typography.dateItalic ?? false;
  const dateAlign = doc.typography.dateAlign ?? 'left';
  const recipientBold = doc.typography.recipientBold ?? false;
  const recipientItalic = doc.typography.recipientItalic ?? false;
  const recipientAlign = doc.typography.recipientAlign ?? 'left';
  const recipientLineHeight =
    doc.typography.recipientLineHeight ?? doc.typography.lineHeight * 0.95;
  const headingBold = doc.typography.headingBold ?? true;
  const headingItalic = doc.typography.headingItalic ?? false;
  const headingLineHeight = doc.typography.headingLineHeight ?? 1.45;
  const salutationBold = doc.typography.salutationBold ?? true;
  const salutationItalic = doc.typography.salutationItalic ?? doc.typography.bodyItalic ?? false;
  const salutationAlign = doc.typography.salutationAlign ?? doc.typography.bodyAlign;
  const salutationColor = colors.salutation ?? colors.bodyContent;
  const signatoryAlign = doc.typography.signatoryAlign ?? 'center';
  const signatoryLineHeight =
    doc.typography.signatoryLineHeight ?? doc.typography.lineHeight;
  const signatoryBold = doc.typography.signatoryBold ?? false;
  const signatoryItalic = doc.typography.signatoryItalic ?? false;
  const signatoryColor = colors.signatory ?? '#0F172A';

  const totalPages = paginatedPages.length;

  return (
    <div className="flex h-full flex-col bg-[#EEF2F6]">
      {/* Preview Toolbar */}
      <div className="no-print flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 border-b border-slate-200 bg-white/90 px-3 py-1.5 overflow-x-auto">
        <div className="flex items-center gap-1.5 text-xs text-slate-600 whitespace-nowrap shrink-0">
          <span className="font-medium text-slate-900">A4</span>
          <span aria-hidden="true">·</span>
          <span data-testid="page-count-badge" className="font-mono-tabular font-semibold text-[#0A5C94]">
            {totalPages} {totalPages === 1 ? 'Page' : 'Pages'}
          </span>
          <span aria-hidden="true" className="hidden 2xl:inline">·</span>
          <span className="hidden 2xl:inline text-[11px] text-slate-500">
            {allBlocksSelected
              ? 'All selected · Press Backspace/Delete to clear'
              : 'Drag to move · Enter to edit · Del to remove'}
          </span>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="add-next-page-btn"
            onClick={handleAddNextPage}
            className="inline-flex items-center gap-1 rounded-md border border-[#0A5C94]/30 bg-blue-50/70 px-2 py-1 text-xs font-semibold text-[#0A5C94] hover:bg-blue-100/70 cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            Next Page
          </button>

          <button
            type="button"
            data-testid="toggle-signature-btn"
            aria-pressed={doc.signature.blockVisible !== false}
            onClick={() =>
              onChange((prev) => {
                const nextVisible = prev.signature.blockVisible === false;
                return {
                  ...prev,
                  signature: {
                    ...prev.signature,
                    blockVisible: nextVisible,
                    enabled: nextVisible ? Boolean(prev.signature.rawDataUrl) || prev.signature.enabled : prev.signature.enabled,
                  },
                };
              })
            }
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
              doc.signature.blockVisible !== false
                ? 'border-[#0A5C94] bg-blue-50 text-[#0A5C94]'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
            {doc.signature.blockVisible !== false ? 'Signature' : '+ Signature'}
          </button>

          <button
            type="button"
            data-testid="toggle-seal-btn"
            aria-pressed={doc.seal.enabled}
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                seal: { ...prev.seal, enabled: !prev.seal.enabled },
              }))
            }
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
              doc.seal.enabled
                ? 'border-[#0A5C94] bg-blue-50 text-[#0A5C94]'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Stamp className="h-3.5 w-3.5" aria-hidden="true" />
            {doc.seal.enabled ? 'Seal' : '+ Seal'}
          </button>

          {hasCustomLayout && (
            <button
              type="button"
              data-testid="reset-layout-btn"
              onClick={handleResetLayout}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Layout
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print
          </button>

          <button
            type="button"
            onClick={() => setShowMarginGuides((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
              showMarginGuides
                ? 'border-[#0A5C94] bg-blue-50 text-[#0A5C94]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {showMarginGuides ? (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Guides
          </button>

          <button
            type="button"
            data-testid="toggle-ruler-btn"
            aria-pressed={showRuler}
            onClick={() => setShowRuler((v) => !v)}
            title="Show or hide interactive A4 alignment scale"
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
              showRuler
                ? 'border-[#0A5C94] bg-blue-50 text-[#0A5C94]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
            Scale
          </button>

          <div className="flex items-center rounded-md border border-slate-200 bg-white p-0.5 shrink-0">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() =>
                setZoomMode(Math.max(0.4, Math.round((activeScale - 0.1) * 100) / 100))
              }
              className="rounded p-0.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setZoomMode('fit')}
              className="px-1.5 py-0.5 text-xs font-medium text-slate-800 font-mono-tabular hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              {zoomMode === 'fit'
                ? `Fit (${Math.round(activeScale * 100)}%)`
                : `${Math.round(activeScale * 100)}%`}
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() =>
                setZoomMode(Math.min(1.4, Math.round((activeScale + 0.1) * 100) / 100))
              }
              className="rounded p-0.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Interactive A4 Scale Alignment Quick-Bar */}
      {showRuler && (
        <RulerAlignmentQuickBar
          doc={doc}
          selectedTarget={activeRulerTarget}
          snapEnabled={snapEnabled}
          onToggleSnap={() => setSnapEnabled((s) => !s)}
          onChange={onChange}
        />
      )}

      {/* Scrollable Multi-Page Stage */}
      <div
        ref={stageRef}
        onPointerDown={(e) => {
          if (e.target === stageRef.current) {
            setSelectedTarget(null);
            setAllBlocksSelected(false);
          }
        }}
        className="print-stage flex-1 overflow-auto p-4 sm:p-5 flex flex-col items-center gap-6"
      >
        {paginatedPages.map((page) => {
          const isFirstPage = page.pageIndex === 0;
          const isLastPage = page.pageIndex === totalPages - 1;
          const showLetterheadBg =
            !letterheadFailed &&
            Boolean(doc.letterhead.imageUrl) &&
            (isFirstPage || (doc.repeatLetterheadOnAllPages ?? true));

          const bodyStartYPct = (page.startYMm / A4_HEIGHT_MM) * 100;
          const scaledWidthPx = LOGICAL_WIDTH_PX * activeScale;
          const scaledHeightPx = LOGICAL_HEIGHT_PX * activeScale;

          return (
            <div key={page.pageIndex} className="flex flex-col items-center gap-1.5 shrink-0">
              {totalPages > 1 && (
                <div className="no-print flex items-center gap-2 text-[11px] font-medium text-slate-500">
                  <span>
                    Page {page.pageIndex + 1} of {totalPages}
                  </span>
                  {isLastPage && (isSignatureBlockVisible || (doc.seal.enabled && activeSealUrl)) && (
                    <span className="text-slate-400">· Signature &amp; Seal</span>
                  )}
                </div>
              )}

              <div className="flex flex-col items-start shrink-0">
                {showRuler && (
                  <div className="no-print mb-1 flex items-end gap-1">
                    <div
                      aria-hidden="true"
                      className="flex h-[26px] w-[24px] shrink-0 items-center justify-center rounded-tl border border-slate-300 bg-slate-100 font-mono-tabular text-[9px] font-semibold text-slate-500"
                    >
                      cm
                    </div>
                    <HorizontalRuler
                      doc={doc}
                      widthPx={scaledWidthPx}
                      selectedTarget={activeRulerTarget}
                      snapEnabled={snapEnabled}
                      onChange={onChange}
                      onGuideChange={setActiveGuide}
                    />
                  </div>
                )}

                <div className="flex items-start shrink-0">
                  {showRuler && (
                    <div className="no-print mr-1 shrink-0">
                      <VerticalRuler
                        doc={doc}
                        heightPx={scaledHeightPx}
                        onChange={onChange}
                        onGuideChange={setActiveGuide}
                      />
                    </div>
                  )}

                  <div
                    style={{
                      width: scaledWidthPx,
                      height: scaledHeightPx,
                    }}
                    className="print-page-wrapper relative shrink-0"
                  >
                    {/* Logical 1:1 A4 Sheet */}
                <div
                  ref={(el) => {
                    paperRefs.current[page.pageIndex] = el;
                  }}
                  tabIndex={isFirstPage ? 0 : undefined}
                  aria-label={
                    isFirstPage
                      ? 'A4 letter sheet. Press Ctrl+A to select all blocks, Tab to navigate blocks, Delete or Backspace to remove selected data.'
                      : undefined
                  }
                  data-testid={
                    isFirstPage ? 'a4-letter-sheet' : `a4-letter-sheet-${page.pageIndex + 1}`
                  }
                  data-all-selected={isFirstPage && allBlocksSelected ? 'true' : undefined}
                  onPointerDown={(e) => {
                    if (e.target === paperRefs.current[page.pageIndex]) {
                      setSelectedTarget(null);
                      setAllBlocksSelected(false);
                    }
                  }}
                  onKeyDown={
                    isFirstPage
                      ? (e) => {
                          if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'a') {
                            e.preventDefault();
                            e.stopPropagation();
                            setAllBlocksSelected(true);
                            setSelectedTarget(null);
                            return;
                          }
                          if (e.key === 'Escape') {
                            if (allBlocksSelected || selectedTarget) {
                              e.preventDefault();
                              setAllBlocksSelected(false);
                              setSelectedTarget(null);
                            }
                            return;
                          }
                          if (
                            (e.key === 'Delete' || e.key === 'Backspace') &&
                            (allBlocksSelected || selectedTarget)
                          ) {
                            e.preventDefault();
                            e.stopPropagation();
                            handleClearSelection(selectedTarget);
                          }
                        }
                      : undefined
                  }
                  style={{
                    width: LOGICAL_WIDTH_PX,
                    height: LOGICAL_HEIGHT_PX,
                    transform: `scale(${activeScale})`,
                    transformOrigin: 'top left',
                    fontFamily: fontCss,
                    fontSize: `${baseFontPx}px`,
                    lineHeight: doc.typography.lineHeight,
                    wordSpacing: '0.04em',
                    textRendering: 'geometricPrecision',
                    color: colors.bodyContent,
                    backgroundColor: '#FFFFFF',
                  }}
                  className={`print-only-sheet relative overflow-hidden shadow-[0_12px_36px_rgba(15,23,42,0.12)] ring-1 select-none focus-visible:outline-none ${
                    isFirstPage && allBlocksSelected
                      ? 'ring-2 ring-[#0A5C94]'
                      : 'ring-slate-900/10 focus-visible:ring-2 focus-visible:ring-[#0A5C94]'
                  }`}
                >
                  {/* Letterhead Background Layer */}
                  {showLetterheadBg && (
                    <img
                      src={doc.letterhead.imageUrl}
                      alt="School letterhead background"
                      referrerPolicy="no-referrer"
                      onError={() => setLetterheadFailed(true)}
                      className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                    />
                  )}

                  {/* Optional Safe Margin Guides */}
                  {showMarginGuides && (
                    <div
                      aria-hidden="true"
                      style={{
                        top: `${doc.margins.topMm * PX_PER_MM}px`,
                        bottom: `${doc.margins.bottomMm * PX_PER_MM}px`,
                        left: `${doc.margins.leftMm * PX_PER_MM}px`,
                        right: `${doc.margins.rightMm * PX_PER_MM}px`,
                      }}
                      className="no-print pointer-events-none absolute border border-dashed border-[#0A5C94]/45"
                    />
                  )}

                  {/* Live Ruler / Magnetic Snap Alignment Guide Lines */}
                  {activeGuide?.xMm !== undefined && (
                    <div
                      aria-hidden="true"
                      style={{ left: `${activeGuide.xMm * PX_PER_MM}px` }}
                      className="no-print pointer-events-none absolute inset-y-0 z-40 border-l border-dashed border-[#0A5C94]"
                    >
                      <span className="absolute left-1.5 top-2 rounded bg-[#0A5C94] px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-white shadow-sm whitespace-nowrap">
                        {activeGuide.label}
                      </span>
                    </div>
                  )}
                  {activeGuide?.yMm !== undefined && (
                    <div
                      aria-hidden="true"
                      style={{ top: `${activeGuide.yMm * PX_PER_MM}px` }}
                      className="no-print pointer-events-none absolute inset-x-0 z-40 border-t border-dashed border-[#0A5C94]"
                    >
                      <span className="absolute left-2 -top-5 rounded bg-[#0A5C94] px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-white shadow-sm whitespace-nowrap">
                        {activeGuide.label}
                      </span>
                    </div>
                  )}

                  {/* Page 1 Header Blocks: Ref, Date, Recipient, Primary & Extra Headings */}
                  {isFirstPage && (
                    <>
                      {/* 1. Draggable Reference Number */}
                      {doc.showRefNumber && refDisplayText && (
                        <div
                          role="button"
                          tabIndex={0}
                          data-testid="block-ref"
                          dir={doc.blockStyles?.refNumber?.direction ?? 'ltr'}
                          aria-label="Reference number. Drag or use arrow keys to move."
                          onPointerDown={(e) => handleDragPointerDown('refNumber', page.pageIndex, e)}
                          onPointerMove={(e) => handleDragPointerMove('refNumber', e)}
                          onPointerUp={handleDragPointerUp}
                          onPointerCancel={handleDragPointerUp}
                          onKeyDown={(e) => handleNudge('refNumber', e)}
                          style={{
                            left: `${effectiveLayout.refNumber.xPercent}%`,
                            top: `${effectiveLayout.refNumber.yPercent}%`,
                            fontFamily: refFontCss,
                            fontSize: `${refFontPx}px`,
                            textAlign: refAlign,
                            color: colors.refNumber,
                            ...getTextEffectCss(doc.blockStyles?.refNumber?.textEffect),
                            ...getBoxInlineStyles(doc.blockStyles?.refNumber),
                          }}
                          className={`${blockHoverClasses('refNumber')} whitespace-nowrap`}
                        >
                          <span className="no-print pointer-events-none absolute -top-4 left-0 hidden items-center gap-0.5 rounded bg-[#0A5C94] px-1.5 py-0.5 text-[10px] font-medium text-white group-hover:inline-flex">
                            <Move className="h-2.5 w-2.5" aria-hidden="true" />
                            Ref
                          </span>
                          <InlineTextRuns
                            text={refDisplayText}
                            defaults={{
                              bold: refBold,
                              italic: refItalic,
                              underline: doc.blockStyles?.refNumber?.underline,
                              strikethrough: doc.blockStyles?.refNumber?.strikethrough,
                              subscript: doc.blockStyles?.refNumber?.subscript,
                              superscript: doc.blockStyles?.refNumber?.superscript,
                              highlightColor: doc.blockStyles?.refNumber?.highlightColor,
                            }}
                          />
                          {showFormattingMarks && (
                            <span
                              aria-hidden="true"
                              className="no-print pointer-events-none ml-0.5 select-none text-[10px] font-normal text-[#0A5C94]/45"
                            >
                              ¶
                            </span>
                          )}
                        </div>
                      )}

                      {/* 2. Draggable Letter Date */}
                      {doc.showDate && dateDisplayText && (
                        <div
                          role="button"
                          tabIndex={0}
                          data-testid="block-date"
                          dir={doc.blockStyles?.date?.direction ?? 'ltr'}
                          aria-label="Letter date. Drag or use arrow keys to move."
                          onPointerDown={(e) => handleDragPointerDown('date', page.pageIndex, e)}
                          onPointerMove={(e) => handleDragPointerMove('date', e)}
                          onPointerUp={handleDragPointerUp}
                          onPointerCancel={handleDragPointerUp}
                          onKeyDown={(e) => handleNudge('date', e)}
                          style={{
                            left: `${effectiveLayout.date.xPercent}%`,
                            top: `${effectiveLayout.date.yPercent}%`,
                            fontFamily: dateFontCss,
                            fontSize: `${dateFontPx}px`,
                            textAlign: dateAlign,
                            color: colors.date,
                            ...getTextEffectCss(doc.blockStyles?.date?.textEffect),
                            ...getBoxInlineStyles(doc.blockStyles?.date),
                          }}
                          className={`${blockHoverClasses('date')} whitespace-nowrap`}
                        >
                          <span className="no-print pointer-events-none absolute -top-4 right-0 hidden items-center gap-0.5 rounded bg-[#0A5C94] px-1.5 py-0.5 text-[10px] font-medium text-white group-hover:inline-flex">
                            <Move className="h-2.5 w-2.5" aria-hidden="true" />
                            Date
                          </span>
                          <span
                            style={buildSpanStyle(
                              { bold: dateBold, italic: dateItalic },
                              {
                                bold: dateBold,
                                italic: dateItalic,
                                underline: doc.blockStyles?.date?.underline,
                                strikethrough: doc.blockStyles?.date?.strikethrough,
                                subscript: doc.blockStyles?.date?.subscript,
                                superscript: doc.blockStyles?.date?.superscript,
                                highlightColor: doc.blockStyles?.date?.highlightColor,
                              }
                            )}
                          >
                            {dateDisplayText}
                          </span>
                          {showFormattingMarks && (
                            <span
                              aria-hidden="true"
                              className="no-print pointer-events-none ml-0.5 select-none text-[10px] font-normal text-[#0A5C94]/45"
                            >
                              ¶
                            </span>
                          )}
                        </div>
                      )}

                      {/* 3. Draggable & Resizable Recipient Block */}
                      {doc.recipientBlock.trim() && (
                        <div
                          role="button"
                          tabIndex={0}
                          data-testid="block-recipient"
                          dir={doc.blockStyles?.recipient?.direction ?? 'ltr'}
                          aria-label="Recipient block. Drag to move or drag edges to resize width."
                          onPointerDown={(e) => handleDragPointerDown('recipient', page.pageIndex, e)}
                          onPointerMove={(e) => handleDragPointerMove('recipient', e)}
                          onPointerUp={handleDragPointerUp}
                          onPointerCancel={handleDragPointerUp}
                          onKeyDown={(e) => handleNudge('recipient', e)}
                          style={{
                            left: `${effectiveLayout.recipient.xPercent}%`,
                            top: `${effectiveLayout.recipient.yPercent}%`,
                            width: `${effectiveLayout.recipient.widthPercent ?? 81}%`,
                            fontFamily: recipientFontCss,
                            fontSize: `${recipientFontPx}px`,
                            textAlign: recipientAlign,
                            lineHeight: recipientLineHeight,
                            color: colors.recipient,
                            ...getBoxInlineStyles(doc.blockStyles?.recipient),
                          }}
                          className={blockHoverClasses('recipient')}
                        >
                          <span className="no-print pointer-events-none absolute -top-4 left-0 hidden items-center gap-0.5 rounded bg-[#0A5C94] px-1.5 py-0.5 text-[10px] font-medium text-white group-hover:inline-flex">
                            <Move className="h-2.5 w-2.5" aria-hidden="true" />
                            Recipient
                          </span>
                          <HorizontalResizeHandles
                            testIdPrefix="recipient"
                            visible={selectedTarget === 'recipient' || resizeState?.target === 'recipient'}
                            onResizeDown={(edge, e) =>
                              handleResizePointerDown('recipient', edge, page.pageIndex, e)
                            }
                            onResizeMove={(edge, e) => handleResizePointerMove('recipient', edge, e)}
                            onResizeUp={handleResizePointerUp}
                            onKeyboardResize={(edge, delta) =>
                              applyKeyboardResize('recipient', edge, delta)
                            }
                          />
                          <RichBlockLines
                            lines={parsedRecipientLines}
                            lineHeight={recipientLineHeight}
                            emptyHeightPx={recipientFontPx * recipientLineHeight * 0.55}
                            defaultBold={recipientBold}
                            defaultItalic={recipientItalic}
                            underline={doc.blockStyles?.recipient?.underline}
                            strikethrough={doc.blockStyles?.recipient?.strikethrough}
                            subscript={doc.blockStyles?.recipient?.subscript}
                            superscript={doc.blockStyles?.recipient?.superscript}
                            highlightColor={doc.blockStyles?.recipient?.highlightColor}
                            textEffect={doc.blockStyles?.recipient?.textEffect}
                            direction={doc.blockStyles?.recipient?.direction ?? 'ltr'}
                            showFormattingMarks={showFormattingMarks}
                            textAlign={recipientAlign}
                          />
                        </div>
                      )}

                      {/* 4. Draggable & Resizable Primary Subject / Letter Heading */}
                      {doc.subjectHeading.trim() && (
                        <div
                          role="button"
                          tabIndex={0}
                          data-testid="block-heading-main"
                          dir={doc.blockStyles?.subjectHeading?.direction ?? 'ltr'}
                          aria-label="Primary subject heading. Drag to move or drag edges to resize width."
                          onPointerDown={(e) =>
                            handleDragPointerDown('subjectHeading', page.pageIndex, e)
                          }
                          onPointerMove={(e) => handleDragPointerMove('subjectHeading', e)}
                          onPointerUp={handleDragPointerUp}
                          onPointerCancel={handleDragPointerUp}
                          onKeyDown={(e) => handleNudge('subjectHeading', e)}
                          style={{
                            left: `${effectiveLayout.subjectHeading.xPercent}%`,
                            top: `${effectiveLayout.subjectHeading.yPercent}%`,
                            width: `${effectiveLayout.subjectHeading.widthPercent ?? 81}%`,
                            fontSize: `${headingFontPx}px`,
                            textAlign: doc.typography.headingAlign,
                            fontFamily: headingFontCss,
                            color: colors.subjectHeading,
                            lineHeight: headingLineHeight,
                            ...getBoxInlineStyles(doc.blockStyles?.subjectHeading),
                          }}
                          className={`${blockHoverClasses('subjectHeading')} tracking-tight`}
                        >
                          <span className="no-print pointer-events-none absolute -top-4 left-0 hidden items-center gap-0.5 rounded bg-[#0A5C94] px-1.5 py-0.5 text-[10px] font-medium text-white group-hover:inline-flex">
                            <Move className="h-2.5 w-2.5" aria-hidden="true" />
                            Heading {extraHeadings.length > 0 ? '1' : ''}
                          </span>
                          <HorizontalResizeHandles
                            testIdPrefix="heading-main"
                            visible={
                              selectedTarget === 'subjectHeading' ||
                              resizeState?.target === 'subjectHeading'
                            }
                            onResizeDown={(edge, e) =>
                              handleResizePointerDown('subjectHeading', edge, page.pageIndex, e)
                            }
                            onResizeMove={(edge, e) =>
                              handleResizePointerMove('subjectHeading', edge, e)
                            }
                            onResizeUp={handleResizePointerUp}
                            onKeyboardResize={(edge, delta) =>
                              applyKeyboardResize('subjectHeading', edge, delta)
                            }
                          />
                          <RichBlockLines
                            lines={parsedHeadingLines}
                            lineHeight={headingLineHeight}
                            emptyHeightPx={headingFontPx * 0.7}
                            defaultBold={headingBold}
                            defaultItalic={headingItalic}
                            underline={doc.typography.headingUnderline}
                            strikethrough={doc.blockStyles?.subjectHeading?.strikethrough}
                            subscript={doc.blockStyles?.subjectHeading?.subscript}
                            superscript={doc.blockStyles?.subjectHeading?.superscript}
                            highlightColor={doc.blockStyles?.subjectHeading?.highlightColor}
                            textEffect={doc.blockStyles?.subjectHeading?.textEffect}
                            direction={doc.blockStyles?.subjectHeading?.direction ?? 'ltr'}
                            showFormattingMarks={showFormattingMarks}
                            textAlign={doc.typography.headingAlign}
                          />
                        </div>
                      )}

                      {/* 4b. Draggable & Resizable Additional Subject / Letter Headings */}
                      {parsedExtraHeadings.map(({ block, lines }, index) => {
                        if (!block.text.trim()) return null;
                        const extraPx =
                          (block.fontSizePt || doc.typography.headingFontSizePt || 12) * PT_TO_PX;
                        const extraLineHeight = block.lineHeight ?? 1.45;
                        const targetKey = `extra:${block.id}` as const;
                        return (
                          <div
                            key={block.id}
                            role="button"
                            tabIndex={0}
                            data-testid={`block-heading-extra-${index + 2}`}
                            data-block-id={block.id}
                            dir={block.boxStyle?.direction ?? 'ltr'}
                            aria-label={`Subject heading ${index + 2}. Drag to move or drag edges to resize width.`}
                            onPointerDown={(e) =>
                              handleDragPointerDown(targetKey, page.pageIndex, e)
                            }
                            onPointerMove={(e) => handleDragPointerMove(targetKey, e)}
                            onPointerUp={handleDragPointerUp}
                            onPointerCancel={handleDragPointerUp}
                            onKeyDown={(e) => handleNudge(targetKey, e)}
                            style={{
                              left: `${block.position.xPercent}%`,
                              top: `${block.position.yPercent}%`,
                              width: `${block.position.widthPercent ?? 81}%`,
                              fontSize: `${extraPx}px`,
                              textAlign: block.align,
                              fontFamily: getLetterFontCss(block.fontFamily),
                              color: block.color || colors.subjectHeading,
                              lineHeight: extraLineHeight,
                              ...getBoxInlineStyles(block.boxStyle),
                            }}
                            className={`${blockHoverClasses(targetKey)} tracking-tight`}
                          >
                            <span className="no-print pointer-events-none absolute -top-4 left-0 hidden items-center gap-0.5 rounded bg-[#0A5C94] px-1.5 py-0.5 text-[10px] font-medium text-white group-hover:inline-flex">
                              <Move className="h-2.5 w-2.5" aria-hidden="true" />
                              Heading {index + 2}
                            </span>
                            <HorizontalResizeHandles
                              testIdPrefix={`heading-extra-${index + 2}`}
                              visible={
                                selectedTarget === targetKey || resizeState?.target === targetKey
                              }
                              onResizeDown={(edge, e) =>
                                handleResizePointerDown(targetKey, edge, page.pageIndex, e)
                              }
                              onResizeMove={(edge, e) =>
                                handleResizePointerMove(targetKey, edge, e)
                              }
                              onResizeUp={handleResizePointerUp}
                              onKeyboardResize={(edge, delta) =>
                                applyKeyboardResize(targetKey, edge, delta)
                              }
                            />
                            <RichBlockLines
                              lines={lines}
                              lineHeight={extraLineHeight}
                              emptyHeightPx={extraPx * 0.7}
                              defaultBold={block.bold ?? true}
                              defaultItalic={block.italic ?? false}
                              underline={block.underline}
                              strikethrough={block.boxStyle?.strikethrough}
                              subscript={block.boxStyle?.subscript}
                              superscript={block.boxStyle?.superscript}
                              highlightColor={block.boxStyle?.highlightColor}
                              textEffect={block.boxStyle?.textEffect}
                              direction={block.boxStyle?.direction ?? 'ltr'}
                              showFormattingMarks={showFormattingMarks}
                              textAlign={block.align}
                            />
                          </div>
                        );
                      })}
                    </>
                  )}

                  {/* 5. Paginated Salutation + Letter Content */}
                  {(page.includeSalutation || page.lines.length > 0) && (() => {
                    const bodyTarget: NonNullable<DragTarget> = isFirstPage
                      ? 'bodyContent'
                      : `bodyPage:${page.pageIndex}`;
                    const resizePrefix = isFirstPage
                      ? 'body'
                      : `body-page-${page.pageIndex + 1}`;
                    return (
                      <div
                        role="button"
                        tabIndex={0}
                        data-testid={isFirstPage ? 'block-body' : `block-body-page-${page.pageIndex + 1}`}
                        dir={doc.blockStyles?.bodyContent?.direction ?? 'ltr'}
                        aria-label={
                          isFirstPage
                            ? 'Letter content block. Drag to move or drag edges to resize width.'
                            : `Letter content page ${page.pageIndex + 1}. Drag to move or drag edges to resize width.`
                        }
                        onPointerDown={(e) => handleDragPointerDown(bodyTarget, page.pageIndex, e)}
                        onPointerMove={(e) => handleDragPointerMove(bodyTarget, e)}
                        onPointerUp={handleDragPointerUp}
                        onPointerCancel={handleDragPointerUp}
                        onKeyDown={(e) => handleNudge(bodyTarget, e)}
                        style={{
                          left: `${page.xPercent}%`,
                          top: `${bodyStartYPct}%`,
                          width: `${page.widthPercent}%`,
                          color: colors.bodyContent,
                          ...getBoxInlineStyles(doc.blockStyles?.bodyContent),
                        }}
                        className={blockHoverClasses(bodyTarget)}
                      >
                        <span className="no-print pointer-events-none absolute -top-4 left-0 hidden items-center gap-0.5 rounded bg-[#0A5C94] px-1.5 py-0.5 text-[10px] font-medium text-white group-hover:inline-flex">
                          <Move className="h-2.5 w-2.5" aria-hidden="true" />
                          {isFirstPage ? 'Letter Content' : `Letter Content · Page ${page.pageIndex + 1}`}
                        </span>
                        <HorizontalResizeHandles
                          testIdPrefix={resizePrefix}
                          visible={
                            selectedTarget === bodyTarget ||
                            resizeState?.target === bodyTarget
                          }
                          onResizeDown={(edge, e) =>
                            handleResizePointerDown(bodyTarget, edge, page.pageIndex, e)
                          }
                          onResizeMove={(edge, e) =>
                            handleResizePointerMove(bodyTarget, edge, e)
                          }
                          onResizeUp={handleResizePointerUp}
                          onKeyboardResize={(edge, delta) =>
                            applyKeyboardResize(bodyTarget, edge, delta)
                          }
                        />

                      {page.includeSalutation && doc.salutation.trim() && (
                        <div
                          data-testid="block-salutation"
                          dir={
                            doc.blockStyles?.salutation?.direction ??
                            doc.blockStyles?.bodyContent?.direction ??
                            'ltr'
                          }
                          style={{
                            marginBottom: `${baseFontPx * doc.typography.lineHeight * 0.5}px`,
                            fontFamily: salutationFontCss,
                            fontSize: `${salutationFontPx}px`,
                            textAlign: salutationAlign,
                            color: salutationColor,
                            ...getTextEffectCss(doc.blockStyles?.salutation?.textEffect),
                            ...getBoxInlineStyles(doc.blockStyles?.salutation),
                          }}
                        >
                          <InlineTextRuns
                            text={doc.salutation.trim()}
                            defaults={{
                              bold: salutationBold,
                              italic: salutationItalic,
                              underline: doc.blockStyles?.salutation?.underline,
                              strikethrough: doc.blockStyles?.salutation?.strikethrough,
                              subscript: doc.blockStyles?.salutation?.subscript,
                              superscript: doc.blockStyles?.salutation?.superscript,
                              highlightColor: doc.blockStyles?.salutation?.highlightColor,
                            }}
                          />
                          {showFormattingMarks && (
                            <span
                              aria-hidden="true"
                              className="no-print pointer-events-none ml-0.5 select-none text-[10px] font-normal text-[#0A5C94]/45"
                            >
                              ¶
                            </span>
                          )}
                        </div>
                      )}

                      <PaginatedBodyLines
                        lines={page.lines}
                        bodyAlign={doc.typography.bodyAlign}
                        direction={doc.blockStyles?.bodyContent?.direction ?? 'ltr'}
                        showFormattingMarks={showFormattingMarks}
                        defaultUnderline={doc.blockStyles?.bodyContent?.underline}
                        defaultStrikethrough={doc.blockStyles?.bodyContent?.strikethrough}
                        defaultSubscript={doc.blockStyles?.bodyContent?.subscript}
                        defaultSuperscript={doc.blockStyles?.bodyContent?.superscript}
                        defaultHighlightColor={doc.blockStyles?.bodyContent?.highlightColor}
                        textEffect={doc.blockStyles?.bodyContent?.textEffect}
                      />
                    </div>
                    );
                  })()}

                  {/* Signature & Seal on Final Page */}
                  {isLastPage && isSignatureBlockVisible && (
                    <div
                      role="button"
                      tabIndex={0}
                      data-testid="block-signature"
                      dir={doc.blockStyles?.signature?.direction ?? 'ltr'}
                      aria-label="Signature block. Drag or use arrow keys to move."
                      onPointerDown={(e) => handleDragPointerDown('signature', page.pageIndex, e)}
                      onPointerMove={(e) => handleDragPointerMove('signature', e)}
                      onPointerUp={handleDragPointerUp}
                      onPointerCancel={handleDragPointerUp}
                      onKeyDown={(e) => handleNudge('signature', e)}
                      style={{
                        left: `${doc.signature.xPercent}%`,
                        top: `${doc.signature.yPercent}%`,
                        transform: 'translate(-50%, -50%)',
                        minWidth: `${Math.max(sigWidthPx, 96)}px`,
                        fontFamily: signatoryFontCss,
                        lineHeight: signatoryLineHeight,
                        textAlign: signatoryAlign,
                        ...getBoxInlineStyles(doc.blockStyles?.signature),
                      }}
                      className={`group absolute z-20 flex flex-col cursor-grab active:cursor-grabbing rounded-md p-2 transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] ${
                        signatoryAlign === 'left'
                          ? 'items-start text-left'
                          : signatoryAlign === 'right'
                          ? 'items-end text-right'
                          : signatoryAlign === 'justify'
                          ? 'items-stretch text-justify'
                          : 'items-center text-center'
                      } ${
                        allBlocksSelected || dragTarget === 'signature' || selectedTarget === 'signature'
                          ? 'ring-2 ring-[#0A5C94] bg-blue-50/30'
                          : 'hover:ring-1 hover:ring-dashed hover:ring-[#0A5C94]/60'
                      }`}
                    >
                      <div className="no-print absolute -top-3.5 right-0 hidden items-center gap-1 group-hover:inline-flex">
                        <span className="pointer-events-none inline-flex items-center gap-1 rounded bg-[#0A5C94] px-1.5 py-0.5 text-[10px] font-medium text-white">
                          <Move className="h-2.5 w-2.5" aria-hidden="true" />
                          Move
                        </span>
                        <button
                          type="button"
                          data-testid="remove-signature-btn"
                          aria-label="Remove signature"
                          title="Remove signature from letter"
                          onClick={(e) => {
                            e.stopPropagation();
                            onChange((prev) => ({
                              ...prev,
                              signature: { ...prev.signature, blockVisible: false },
                            }));
                          }}
                          className="inline-flex h-4 w-4 items-center justify-center rounded bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                        >
                          <X className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                      </div>

                      {doc.signature.closingPhrase.trim() && (
                        <p
                          style={{
                            fontSize: `${signatoryFontPx}px`,
                            color: signatoryColor,
                            ...getTextEffectCss(doc.blockStyles?.signature?.textEffect),
                          }}
                          className="mb-1"
                        >
                          <InlineTextRuns
                            text={doc.signature.closingPhrase.trim()}
                            defaults={{
                              bold: signatoryBold,
                              italic: signatoryItalic,
                              underline: doc.blockStyles?.signature?.underline,
                              strikethrough: doc.blockStyles?.signature?.strikethrough,
                              subscript: doc.blockStyles?.signature?.subscript,
                              superscript: doc.blockStyles?.signature?.superscript,
                              highlightColor: doc.blockStyles?.signature?.highlightColor,
                            }}
                          />
                        </p>
                      )}

                      {doc.signature.enabled && activeSignatureUrl ? (
                        <img
                          src={activeSignatureUrl}
                          alt="Authorized signature"
                          style={{ width: `${sigWidthPx}px` }}
                          className="pointer-events-none my-1 h-auto max-h-24 object-contain"
                        />
                      ) : (
                        <div style={{ height: `${Math.max(18, sigWidthPx * 0.35)}px` }} />
                      )}

                      {doc.signature.signatoryName.trim() && (
                        <p
                          style={{
                            fontSize: `${signatoryFontPx}px`,
                            color: signatoryColor,
                            ...getTextEffectCss(doc.blockStyles?.signature?.textEffect),
                          }}
                        >
                          <InlineTextRuns
                            text={doc.signature.signatoryName.trim()}
                            defaults={{
                              bold: true,
                              italic: signatoryItalic,
                              underline: doc.blockStyles?.signature?.underline,
                              strikethrough: doc.blockStyles?.signature?.strikethrough,
                              subscript: doc.blockStyles?.signature?.subscript,
                              superscript: doc.blockStyles?.signature?.superscript,
                              highlightColor: doc.blockStyles?.signature?.highlightColor,
                            }}
                          />
                        </p>
                      )}

                      {doc.signature.signatoryRole.trim() && (
                        <p
                          style={{
                            fontSize: `${signatoryFontPx * 0.88}px`,
                            maxWidth: `${82 * PX_PER_MM}px`,
                            color: colors.signatory ? signatoryColor : '#334155',
                            ...getTextEffectCss(doc.blockStyles?.signature?.textEffect),
                          }}
                          className="leading-snug"
                        >
                          <InlineTextRuns
                            text={doc.signature.signatoryRole.trim()}
                            defaults={{
                              bold: signatoryBold,
                              italic: signatoryItalic,
                              underline: doc.blockStyles?.signature?.underline,
                              strikethrough: doc.blockStyles?.signature?.strikethrough,
                              subscript: doc.blockStyles?.signature?.subscript,
                              superscript: doc.blockStyles?.signature?.superscript,
                              highlightColor: doc.blockStyles?.signature?.highlightColor,
                            }}
                          />
                        </p>
                      )}
                    </div>
                  )}

                  {isLastPage && doc.seal.enabled && activeSealUrl && (
                    <div
                      role="button"
                      tabIndex={0}
                      data-testid="block-seal"
                      aria-label="Official school seal. Drag or use arrow keys to move."
                      onPointerDown={(e) => handleDragPointerDown('seal', page.pageIndex, e)}
                      onPointerMove={(e) => handleDragPointerMove('seal', e)}
                      onPointerUp={handleDragPointerUp}
                      onPointerCancel={handleDragPointerUp}
                      onKeyDown={(e) => handleNudge('seal', e)}
                      style={{
                        left: `${doc.seal.xPercent}%`,
                        top: `${doc.seal.yPercent}%`,
                        width: `${sealSizePx}px`,
                        transform: `translate(-50%, -50%) rotate(${doc.seal.rotationDeg}deg)`,
                        opacity: doc.seal.opacity,
                      }}
                      className={`group absolute z-20 cursor-grab active:cursor-grabbing rounded-full p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] ${
                        allBlocksSelected || dragTarget === 'seal' || selectedTarget === 'seal'
                          ? 'ring-2 ring-[#0A5C94] bg-blue-50/20'
                          : 'hover:ring-1 hover:ring-dashed hover:ring-[#0A5C94]/70'
                      }`}
                    >
                      <button
                        type="button"
                        data-testid="remove-seal-btn"
                        aria-label="Remove official seal"
                        title="Remove seal from letter"
                        onClick={(e) => {
                          e.stopPropagation();
                          onChange((prev) => ({
                            ...prev,
                            seal: { ...prev.seal, enabled: false },
                          }));
                        }}
                        className="no-print absolute -top-2 -right-2 hidden h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white shadow-sm hover:bg-red-700 group-hover:inline-flex cursor-pointer"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <img
                        src={activeSealUrl}
                        alt="Official school seal"
                        className="pointer-events-none h-auto w-full object-contain"
                      />
                    </div>
                  )}
                </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
