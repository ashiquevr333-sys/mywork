import { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDownAZ,
  ArrowUpZA,
  ChevronDown,
  Grid2x2,
  IndentDecrease,
  IndentIncrease,
  List,
  ListOrdered,
  ListTree,
  PaintBucket,
  Pilcrow,
} from 'lucide-react';
import type {
  BlockBoxStyle,
  BorderPreset,
  BulletMarkerStyle,
  NumberingMarkerStyle,
  TextAlignment,
  TextDirection,
} from '../types/letter';

type ActivePopover =
  | 'bullets'
  | 'numbering'
  | 'multilevel'
  | 'sort'
  | 'spacing'
  | 'shading'
  | 'borders'
  | null;

interface ParagraphToolbarProps {
  sectionLabel: string;
  hasRichText?: boolean;
  align: TextAlignment;
  onChangeAlign: (align: TextAlignment) => void;
  lineHeight?: number;
  onChangeLineHeight?: (lh: number) => void;
  boxStyle?: BlockBoxStyle;
  onChangeBoxStyle: (next: BlockBoxStyle) => void;
  showFormattingMarks?: boolean;
  onToggleFormattingMarks?: () => void;
  onToggleBullet?: (symbol: BulletMarkerStyle) => void;
  onToggleNumbered?: (style: NumberingMarkerStyle) => void;
  onApplyMultilevel?: (preset: 'numbered' | 'bullet') => void;
  onAdjustIndent?: (delta: 1 | -1) => void;
  onSortLines?: (order: 'asc' | 'desc') => void;
  compact?: boolean;
}

const BULLET_OPTIONS: Array<{ symbol: BulletMarkerStyle; label: string; glyph: string }> = [
  { symbol: '-', label: 'Solid Dot', glyph: '•' },
  { symbol: '◦', label: 'Hollow Circle', glyph: '◦' },
  { symbol: '▪', label: 'Square', glyph: '▪' },
  { symbol: '➢', label: 'Arrow', glyph: '➢' },
  { symbol: '✓', label: 'Check', glyph: '✓' },
  { symbol: '◆', label: 'Diamond', glyph: '◆' },
];

const NUMBER_OPTIONS: Array<{ style: NumberingMarkerStyle; label: string; sample: string }> = [
  { style: 'decimal', label: '1. 2. 3.', sample: '1. 2. 3.' },
  { style: 'decimal-paren', label: '1) 2) 3)', sample: '1) 2) 3)' },
  { style: 'upper-alpha', label: 'A) B) C)', sample: 'A) B) C)' },
  { style: 'lower-alpha', label: 'a) b) c)', sample: 'a) b) c)' },
  { style: 'upper-roman', label: 'I) II) III)', sample: 'I) II) III)' },
  { style: 'lower-roman', label: 'i) ii) iii)', sample: 'i) ii) iii)' },
];

const LINE_SPACING_OPTIONS = [1.0, 1.15, 1.25, 1.4, 1.5, 1.6, 1.8, 2.0, 2.5];

const SHADING_SWATCHES = [
  { hex: '', label: 'No Fill' },
  { hex: '#F8FAFC', label: 'Ice Gray' },
  { hex: '#F1F5F9', label: 'Cool Slate' },
  { hex: '#EFF6FF', label: 'Soft Sky' },
  { hex: '#E0F2FE', label: 'Light Cyan' },
  { hex: '#FEF9C3', label: 'Soft Cream' },
  { hex: '#FEF3C7', label: 'Warm Amber' },
  { hex: '#ECFDF5', label: 'Mint Tint' },
  { hex: '#FDF2F8', label: 'Rose Tint' },
  { hex: '#F5F3FF', label: 'Lavender' },
];

const BORDER_OPTIONS: Array<{ preset: BorderPreset; label: string }> = [
  { preset: 'none', label: 'No Border' },
  { preset: 'all', label: 'Outside Borders' },
  { preset: 'bottom', label: 'Bottom Border' },
  { preset: 'top', label: 'Top Border' },
  { preset: 'left', label: 'Left Accent Border' },
  { preset: 'right', label: 'Right Border' },
  { preset: 'top-bottom', label: 'Top & Bottom' },
];

const BORDER_COLORS = ['#94A3B8', '#0A5C94', '#1E293B', '#059669', '#B45309', '#DC2626'];

function LtrIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2 5L5.5 8L2 11V5Z" fill="#0A5C94" />
      <path d="M9.5 4V13M12 4V13M9.5 4C7.8 4 6.8 5 6.8 6.3C6.8 7.6 7.8 8.5 9.5 8.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function RtlIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M14 5L10.5 8L14 11V5Z" fill="#0A5C94" />
      <path d="M7.5 4V13M10 4V13M7.5 4C5.8 4 4.8 5 4.8 6.3C4.8 7.6 5.8 8.5 7.5 8.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function LineSpacingIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.5 3V13M3.5 3L2 4.5M3.5 3L5 4.5M3.5 13L2 11.5M3.5 13L5 11.5" stroke="#0A5C94" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7.5 4.5H14M7.5 8H14M7.5 11.5H14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function ParagraphToolbar({
  sectionLabel,
  hasRichText = true,
  align,
  onChangeAlign,
  lineHeight,
  onChangeLineHeight,
  boxStyle,
  onChangeBoxStyle,
  showFormattingMarks = false,
  onToggleFormattingMarks,
  onToggleBullet,
  onToggleNumbered,
  onApplyMultilevel,
  onAdjustIndent,
  onSortLines,
  compact = false,
}: ParagraphToolbarProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [openPopover, setOpenPopover] = useState<ActivePopover>(null);
  const [bulletStyle, setBulletStyle] = useState<BulletMarkerStyle>('-');
  const [numberingStyle, setNumberingStyle] = useState<NumberingMarkerStyle>('decimal');

  useEffect(() => {
    if (!openPopover) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenPopover(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openPopover]);

  const direction: TextDirection = boxStyle?.direction ?? 'ltr';
  const shadingColor = boxStyle?.shadingColor ?? '';
  const borderPreset: BorderPreset = boxStyle?.borderPreset ?? 'none';
  const borderColor = boxStyle?.borderColor ?? '#94A3B8';
  const indentLevel = boxStyle?.indentLevel ?? 0;

  const updateBox = (patch: Partial<BlockBoxStyle>) => {
    onChangeBoxStyle({
      ...(boxStyle ?? {}),
      ...patch,
    });
  };

  const handleIndentClick = (delta: 1 | -1) => {
    if (hasRichText && onAdjustIndent) {
      onAdjustIndent(delta);
    } else {
      const next = Math.max(0, Math.min(6, indentLevel + delta));
      updateBox({ indentLevel: next });
    }
  };

  const btnBase =
    'inline-flex items-center justify-center rounded p-1 text-slate-700 transition-colors hover:bg-white hover:text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94]';
  const activeBtn = 'bg-white text-[#0A5C94] shadow-xs ring-1 ring-slate-200/80';

  return (
    <div
      ref={rootRef}
      data-testid={`paragraph-toolbar-${sectionLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
      className="relative space-y-1 rounded-lg border border-slate-200 bg-slate-50/90 p-1.5"
    >
      {/* Row 1: Lists, Multilevel, Indent, Text Direction, Sort, Show/Hide Formatting Marks */}
      {!compact && (
        <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200/80 pb-1">
          {hasRichText && onToggleBullet && (
            <div className="relative inline-flex items-center rounded border border-transparent hover:border-slate-200 hover:bg-white/70">
              <button
                type="button"
                aria-label={`${sectionLabel} bullet list`}
                title={`Bullets (${bulletStyle === '-' ? '•' : bulletStyle})`}
                onClick={() => {
                  onToggleBullet(bulletStyle);
                  setOpenPopover(null);
                }}
                className={btnBase}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`${sectionLabel} bullet styles`}
                aria-expanded={openPopover === 'bullets'}
                title="Choose bullet style"
                onClick={() =>
                  setOpenPopover((p) => (p === 'bullets' ? null : 'bullets'))
                }
                className="rounded p-0.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <ChevronDown className="h-3 w-3" aria-hidden="true" />
              </button>

              {openPopover === 'bullets' && (
                <div
                  role="menu"
                  aria-label={`${sectionLabel} bullet style library`}
                  className="absolute left-0 top-full z-40 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg"
                >
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Bullet Library
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {BULLET_OPTIONS.map((opt) => (
                      <button
                        key={opt.symbol}
                        type="button"
                        role="menuitem"
                        title={opt.label}
                        onClick={() => {
                          setBulletStyle(opt.symbol);
                          onToggleBullet(opt.symbol);
                          setOpenPopover(null);
                        }}
                        className={`flex flex-col items-center justify-center rounded border px-1.5 py-1.5 text-xs cursor-pointer ${
                          bulletStyle === opt.symbol
                            ? 'border-[#0A5C94] bg-blue-50 text-[#0A5C94]'
                            : 'border-slate-100 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="text-sm font-bold leading-none">{opt.glyph}</span>
                        <span className="mt-1 text-[9px] text-slate-500 truncate max-w-full">
                          {opt.label.split(' ')[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {hasRichText && onToggleNumbered && (
            <div className="relative inline-flex items-center rounded border border-transparent hover:border-slate-200 hover:bg-white/70">
              <button
                type="button"
                aria-label={`${sectionLabel} numbered list`}
                title={`Numbering (${numberingStyle})`}
                onClick={() => {
                  onToggleNumbered(numberingStyle);
                  setOpenPopover(null);
                }}
                className={btnBase}
              >
                <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`${sectionLabel} numbering styles`}
                aria-expanded={openPopover === 'numbering'}
                title="Choose numbering format"
                onClick={() =>
                  setOpenPopover((p) => (p === 'numbering' ? null : 'numbering'))
                }
                className="rounded p-0.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <ChevronDown className="h-3 w-3" aria-hidden="true" />
              </button>

              {openPopover === 'numbering' && (
                <div
                  role="menu"
                  aria-label={`${sectionLabel} numbering style library`}
                  className="absolute left-0 top-full z-40 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg"
                >
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Numbering Library
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {NUMBER_OPTIONS.map((opt) => (
                      <button
                        key={opt.style}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setNumberingStyle(opt.style);
                          onToggleNumbered(opt.style);
                          setOpenPopover(null);
                        }}
                        className={`rounded border px-2 py-1.5 text-left text-[11px] font-mono-tabular cursor-pointer ${
                          numberingStyle === opt.style
                            ? 'border-[#0A5C94] bg-blue-50 text-[#0A5C94] font-semibold'
                            : 'border-slate-100 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        {opt.sample}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {hasRichText && onApplyMultilevel && (
            <div className="relative inline-flex items-center">
              <button
                type="button"
                aria-label={`${sectionLabel} multilevel list`}
                aria-expanded={openPopover === 'multilevel'}
                title="Multilevel sub-list"
                onClick={() =>
                  setOpenPopover((p) => (p === 'multilevel' ? null : 'multilevel'))
                }
                className={`${btnBase} gap-0.5`}
              >
                <ListTree className="h-3.5 w-3.5" aria-hidden="true" />
                <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
              </button>

              {openPopover === 'multilevel' && (
                <div
                  role="menu"
                  aria-label={`${sectionLabel} multilevel list presets`}
                  className="absolute left-0 top-full z-40 mt-1 w-48 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg space-y-1"
                >
                  <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Multilevel List
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onApplyMultilevel('numbered');
                      setOpenPopover(null);
                    }}
                    className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <span>Outline Numbered</span>
                    <span className="font-mono-tabular text-[10px] text-slate-500">1. → a) → i)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onApplyMultilevel('bullet');
                      setOpenPopover(null);
                    }}
                    className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <span>Nested Bullets</span>
                    <span className="text-[10px] text-slate-500">• → ◦ → ▪</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {hasRichText && (
            <span className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden="true" />
          )}

          {/* Decrease / Increase Indent */}
          <button
            type="button"
            aria-label={`${sectionLabel} decrease indent`}
            title="Decrease Indent"
            onClick={() => handleIndentClick(-1)}
            className={btnBase}
          >
            <IndentDecrease className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`${sectionLabel} increase indent`}
            title="Increase Indent"
            onClick={() => handleIndentClick(1)}
            className={btnBase}
          >
            <IndentIncrease className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <span className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden="true" />

          {/* Left-to-Right / Right-to-Left Direction */}
          <button
            type="button"
            aria-label={`${sectionLabel} left-to-right`}
            aria-pressed={direction === 'ltr'}
            title="Left-to-Right Text Direction"
            onClick={() => updateBox({ direction: 'ltr' })}
            className={`${btnBase} ${direction === 'ltr' ? activeBtn : ''}`}
          >
            <LtrIcon />
          </button>
          <button
            type="button"
            aria-label={`${sectionLabel} right-to-left`}
            aria-pressed={direction === 'rtl'}
            title="Right-to-Left Text Direction"
            onClick={() => updateBox({ direction: 'rtl' })}
            className={`${btnBase} ${direction === 'rtl' ? activeBtn : ''}`}
          >
            <RtlIcon />
          </button>

          {/* Sort Lines A-Z / Z-A */}
          {hasRichText && onSortLines && (
            <>
              <span className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden="true" />
              <div className="relative inline-flex items-center">
                <button
                  type="button"
                  aria-label={`${sectionLabel} sort lines`}
                  aria-expanded={openPopover === 'sort'}
                  title="Sort lines A-Z / Z-A"
                  onClick={() =>
                    setOpenPopover((p) => (p === 'sort' ? null : 'sort'))
                  }
                  className={btnBase}
                >
                  <ArrowDownAZ className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                {openPopover === 'sort' && (
                  <div
                    role="menu"
                    aria-label={`${sectionLabel} sort options`}
                    className="absolute right-0 top-full z-40 mt-1 w-36 rounded-lg border border-slate-200 bg-white p-1 shadow-lg space-y-0.5"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSortLines('asc');
                        setOpenPopover(null);
                      }}
                      className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <ArrowDownAZ className="h-3.5 w-3.5 text-[#0A5C94]" aria-hidden="true" />
                      Sort A → Z
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSortLines('desc');
                        setOpenPopover(null);
                      }}
                      className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <ArrowUpZA className="h-3.5 w-3.5 text-[#0A5C94]" aria-hidden="true" />
                      Sort Z → A
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Show/Hide Paragraph Formatting Marks (¶) */}
          {onToggleFormattingMarks && (
            <button
              type="button"
              aria-label={`${sectionLabel} toggle formatting marks`}
              aria-pressed={showFormattingMarks}
              title="Show/Hide Paragraph Marks (¶)"
              onClick={onToggleFormattingMarks}
              className={`${btnBase} ml-auto ${showFormattingMarks ? activeBtn : ''}`}
            >
              <Pilcrow className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Row 2: Alignments (L/C/R/J), Line Spacing, Shading (Bucket), Borders (+ compact direction/indent) */}
      <div className="flex flex-wrap items-center gap-0.5">
        {(['left', 'center', 'right', 'justify'] as TextAlignment[]).map((al) => {
          const Icon =
            al === 'left'
              ? AlignLeft
              : al === 'center'
              ? AlignCenter
              : al === 'right'
              ? AlignRight
              : AlignJustify;
          const active = align === al;
          return (
            <button
              key={al}
              type="button"
              aria-label={`Align ${sectionLabel.toLowerCase()} ${al}`}
              aria-pressed={active}
              title={`Align ${al.charAt(0).toUpperCase() + al.slice(1)}`}
              onClick={() => onChangeAlign(al)}
              className={`${btnBase} ${active ? activeBtn : ''}`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          );
        })}

        {compact && (
          <>
            <span className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden="true" />
            <button
              type="button"
              aria-label={`${sectionLabel} decrease indent`}
              title="Decrease Indent"
              onClick={() => handleIndentClick(-1)}
              className={btnBase}
            >
              <IndentDecrease className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={`${sectionLabel} increase indent`}
              title="Increase Indent"
              onClick={() => handleIndentClick(1)}
              className={btnBase}
            >
              <IndentIncrease className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={`${sectionLabel} left-to-right`}
              aria-pressed={direction === 'ltr'}
              title="Left-to-Right"
              onClick={() => updateBox({ direction: 'ltr' })}
              className={`${btnBase} ${direction === 'ltr' ? activeBtn : ''}`}
            >
              <LtrIcon />
            </button>
            <button
              type="button"
              aria-label={`${sectionLabel} right-to-left`}
              aria-pressed={direction === 'rtl'}
              title="Right-to-Left"
              onClick={() => updateBox({ direction: 'rtl' })}
              className={`${btnBase} ${direction === 'rtl' ? activeBtn : ''}`}
            >
              <RtlIcon />
            </button>
          </>
        )}

        {/* Line & Paragraph Spacing */}
        {onChangeLineHeight && (
          <>
            <span className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden="true" />
            <div className="relative inline-flex items-center">
              <button
                type="button"
                aria-label={`${sectionLabel} line spacing`}
                aria-expanded={openPopover === 'spacing'}
                title={`Line spacing (${(lineHeight ?? 1.5).toFixed(2)})`}
                onClick={() =>
                  setOpenPopover((p) => (p === 'spacing' ? null : 'spacing'))
                }
                className={`${btnBase} gap-0.5`}
              >
                <LineSpacingIcon />
                <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
              </button>
              {openPopover === 'spacing' && (
                <div
                  role="menu"
                  aria-label={`${sectionLabel} line spacing options`}
                  className="absolute left-0 top-full z-40 mt-1 w-28 rounded-lg border border-slate-200 bg-white p-1 shadow-lg space-y-0.5"
                >
                  <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Spacing
                  </div>
                  {LINE_SPACING_OPTIONS.map((lh) => (
                    <button
                      key={lh}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onChangeLineHeight(lh);
                        setOpenPopover(null);
                      }}
                      className={`flex w-full items-center justify-between rounded px-2 py-1 text-xs font-mono-tabular cursor-pointer ${
                        Math.abs((lineHeight ?? 1.5) - lh) < 0.03
                          ? 'bg-blue-50 font-semibold text-[#0A5C94]'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{lh.toFixed(2).replace(/\.00$/, '.0')}</span>
                      {Math.abs((lineHeight ?? 1.5) - lh) < 0.03 && (
                        <span className="text-[#0A5C94]">✓</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        <span className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden="true" />

        {/* Shading (Background Fill) */}
        <div className="relative inline-flex items-center">
          <button
            type="button"
            aria-label={`${sectionLabel} shading color`}
            aria-expanded={openPopover === 'shading'}
            title="Block Shading / Background Fill"
            onClick={() =>
              setOpenPopover((p) => (p === 'shading' ? null : 'shading'))
            }
            className={`${btnBase} gap-0.5 ${shadingColor ? activeBtn : ''}`}
          >
            <span className="relative flex flex-col items-center">
              <PaintBucket className="h-3.5 w-3.5" aria-hidden="true" />
              <span
                className="mt-0.5 h-0.5 w-3.5 rounded-full border border-slate-300"
                style={{ backgroundColor: shadingColor || 'transparent' }}
              />
            </span>
            <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
          </button>

          {openPopover === 'shading' && (
            <div
              role="dialog"
              aria-label={`${sectionLabel} shading palette`}
              className={`absolute ${compact ? 'right-0' : 'left-0'} top-full z-40 mt-1 w-48 rounded-lg border border-slate-200 bg-white p-2 shadow-lg space-y-2`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Shading Color
                </span>
                {shadingColor && (
                  <button
                    type="button"
                    onClick={() => {
                      updateBox({ shadingColor: '' });
                      setOpenPopover(null);
                    }}
                    className="text-[10px] font-medium text-[#0A5C94] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {SHADING_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex || 'none'}
                    type="button"
                    title={sw.label}
                    aria-label={sw.label}
                    onClick={() => {
                      updateBox({ shadingColor: sw.hex });
                      setOpenPopover(null);
                    }}
                    className={`h-6 w-6 rounded border cursor-pointer flex items-center justify-center text-[10px] ${
                      shadingColor === sw.hex
                        ? 'border-[#0A5C94] ring-2 ring-[#0A5C94]/30'
                        : 'border-slate-300 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.hex || '#FFFFFF' }}
                  >
                    {!sw.hex && <span className="text-slate-400">×</span>}
                  </button>
                ))}
              </div>
              <label className="flex items-center justify-between border-t border-slate-100 pt-1.5 text-[11px] text-slate-600 cursor-pointer">
                <span>Custom Fill</span>
                <input
                  type="color"
                  value={shadingColor || '#EFF6FF'}
                  onChange={(e) => updateBox({ shadingColor: e.target.value })}
                  className="h-5 w-8 cursor-pointer rounded border border-slate-200 bg-white p-0"
                />
              </label>
            </div>
          )}
        </div>

        {/* Borders */}
        <div className="relative inline-flex items-center">
          <button
            type="button"
            aria-label={`${sectionLabel} borders`}
            aria-expanded={openPopover === 'borders'}
            title="Block Borders"
            onClick={() =>
              setOpenPopover((p) => (p === 'borders' ? null : 'borders'))
            }
            className={`${btnBase} gap-0.5 ${borderPreset !== 'none' ? activeBtn : ''}`}
          >
            <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
            <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
          </button>

          {openPopover === 'borders' && (
            <div
              role="menu"
              aria-label={`${sectionLabel} border options`}
              className={`absolute ${compact ? 'right-0' : 'left-0'} top-full z-40 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg space-y-1.5`}
            >
              <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Borders
              </div>
              <div className="space-y-0.5">
                {BORDER_OPTIONS.map((opt) => (
                  <button
                    key={opt.preset}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      updateBox({ borderPreset: opt.preset });
                      setOpenPopover(null);
                    }}
                    className={`flex w-full items-center justify-between rounded px-2 py-1 text-xs cursor-pointer ${
                      borderPreset === opt.preset
                        ? 'bg-blue-50 font-semibold text-[#0A5C94]'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {borderPreset === opt.preset && (
                      <span className="text-[#0A5C94]">✓</span>
                    )}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 px-1 pt-1.5">
                <span className="text-[10px] text-slate-500">Color</span>
                <div className="flex items-center gap-1">
                  {BORDER_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Border color ${hex}`}
                      onClick={() => updateBox({ borderColor: hex })}
                      className={`h-3.5 w-3.5 rounded-full border cursor-pointer ${
                        borderColor === hex
                          ? 'ring-2 ring-[#0A5C94] ring-offset-1'
                          : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {compact && onToggleFormattingMarks && (
          <button
            type="button"
            aria-label={`${sectionLabel} toggle formatting marks`}
            aria-pressed={showFormattingMarks}
            title="Show/Hide Paragraph Marks (¶)"
            onClick={onToggleFormattingMarks}
            className={`${btnBase} ml-auto ${showFormattingMarks ? activeBtn : ''}`}
          >
            <Pilcrow className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
