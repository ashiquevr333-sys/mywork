import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Bold,
  ChevronDown,
  Eraser,
  Highlighter,
  Italic,
  Strikethrough,
  Subscript,
  Superscript,
  Underline,
} from 'lucide-react';
import type { TextCaseMode, TextEffectPreset } from '../types/letter';
import { FONT_SIZE_STEPS, stepFontSizePt } from '../utils/letterLayout';
import { ColorPickerControl } from './ColorPickerControl';
import { GoogleFontPicker } from './GoogleFontPicker';

type FontPopover = 'case' | 'effects' | 'highlight' | null;

interface FontToolbarProps {
  sectionLabel: string;
  fontFamily: string;
  onChangeFontFamily: (fontName: string) => void;
  onApplyFontToAll?: (fontName: string) => void;
  fontSizePt: number;
  onChangeFontSizePt: (pt: number) => void;
  bold: boolean;
  onToggleBold: () => void;
  italic: boolean;
  onToggleItalic: () => void;
  underline: boolean;
  onToggleUnderline: () => void;
  strikethrough: boolean;
  onToggleStrikethrough: () => void;
  subscript: boolean;
  onToggleSubscript: () => void;
  superscript: boolean;
  onToggleSuperscript: () => void;
  textEffect: TextEffectPreset;
  onChangeTextEffect: (effect: TextEffectPreset) => void;
  highlightColor: string;
  onChangeHighlightColor: (hex: string) => void;
  color: string;
  colorLabel?: string;
  onChangeColor: (hex: string) => void;
  onChangeCase: (mode: TextCaseMode) => void;
  onClearFormatting: () => void;
  trailingActions?: ReactNode;
}

const CASE_OPTIONS: Array<{ mode: TextCaseMode; label: string }> = [
  { mode: 'sentence', label: 'Sentence case.' },
  { mode: 'lower', label: 'lowercase' },
  { mode: 'upper', label: 'UPPERCASE' },
  { mode: 'title', label: 'Capitalize Each Word' },
  { mode: 'toggle', label: 'tOGGLE cASE' },
];

const TEXT_EFFECT_OPTIONS: Array<{
  effect: TextEffectPreset;
  label: string;
  previewStyle: React.CSSProperties;
}> = [
  { effect: 'none', label: 'None (Normal)', previewStyle: {} },
  {
    effect: 'shadow',
    label: 'Soft Shadow',
    previewStyle: { textShadow: '1.5px 1.5px 2.5px rgba(15, 23, 42, 0.35)' },
  },
  {
    effect: 'glow',
    label: 'Blue Glow',
    previewStyle: { color: '#0A5C94', textShadow: '0 0 6px rgba(14, 165, 233, 0.65)' },
  },
  {
    effect: 'outline',
    label: 'Outline Accent',
    previewStyle: {
      color: '#FFFFFF',
      WebkitTextStroke: '1px #0A5C94',
      textShadow: '0 0 1px #0A5C94',
    },
  },
  {
    effect: 'emboss',
    label: 'Crisp 3D',
    previewStyle: {
      textShadow: '0 1px 0 rgba(255,255,255,0.9), 0 2px 2px rgba(15,23,42,0.32)',
    },
  },
];

const HIGHLIGHT_SWATCHES = [
  { hex: '#FEF08A', label: 'Yellow' },
  { hex: '#BBF7D0', label: 'Bright Green' },
  { hex: '#A5F3FC', label: 'Turquoise' },
  { hex: '#FBCFE8', label: 'Pink' },
  { hex: '#DBEAFE', label: 'Soft Blue' },
  { hex: '#FED7AA', label: 'Peach' },
  { hex: '', label: 'No Color' },
];

function IncreaseFontIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.5 12.5L5.5 4.5L8.5 12.5M3.5 10H7.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 6.5L12.5 4L14.5 6.5"
        stroke="#0A5C94"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DecreaseFontIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.5 12.5L5.5 4.5L8.5 12.5M3.5 10H7.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 5.5L12.5 8L14.5 5.5"
        stroke="#0A5C94"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TextEffectIcon() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-3.5 w-3.5 items-center justify-center text-[13px] font-extrabold leading-none text-white"
      style={{
        WebkitTextStroke: '1px #0A5C94',
        textShadow: '0 0 3px rgba(14, 165, 233, 0.55)',
      }}
    >
      A
    </span>
  );
}

export function FontToolbar({
  sectionLabel,
  fontFamily,
  onChangeFontFamily,
  onApplyFontToAll,
  fontSizePt,
  onChangeFontSizePt,
  bold,
  onToggleBold,
  italic,
  onToggleItalic,
  underline,
  onToggleUnderline,
  strikethrough,
  onToggleStrikethrough,
  subscript,
  onToggleSubscript,
  superscript,
  onToggleSuperscript,
  textEffect,
  onChangeTextEffect,
  highlightColor,
  onChangeHighlightColor,
  color,
  colorLabel,
  onChangeColor,
  onChangeCase,
  onClearFormatting,
  trailingActions,
}: FontToolbarProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [openPopover, setOpenPopover] = useState<FontPopover>(null);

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

  const sizeOptions = FONT_SIZE_STEPS.includes(fontSizePt)
    ? FONT_SIZE_STEPS
    : [...FONT_SIZE_STEPS, fontSizePt].sort((a, b) => a - b);

  const btnBase =
    'inline-flex items-center justify-center rounded p-1 text-slate-700 transition-colors hover:bg-white hover:text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94]';
  const activeBtn = 'bg-white text-[#0A5C94] shadow-xs ring-1 ring-slate-200/80';

  const testSlug = sectionLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  return (
    <div
      ref={rootRef}
      data-testid={`font-toolbar-${testSlug}`}
      className="relative space-y-1 rounded-lg border border-slate-200 bg-slate-50/90 p-1.5"
    >
      {/* Row 1: Font, Font Size, Increase/Decrease Size, Change Case, Clear Formatting */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200/80 pb-1">
        <GoogleFontPicker
          label={`${sectionLabel} font family`}
          value={fontFamily}
          compact
          onChange={onChangeFontFamily}
          onApplyToAll={onApplyFontToAll}
        />

        <select
          aria-label={`${sectionLabel} font size`}
          value={fontSizePt}
          onChange={(e) => onChangeFontSizePt(Number(e.target.value))}
          className="rounded border border-slate-200 bg-white px-1.5 py-1 text-xs text-slate-800 font-mono-tabular focus:border-[#0A5C94] focus:outline-none"
        >
          {sizeOptions.map((pt) => (
            <option key={pt} value={pt}>
              {pt}pt
            </option>
          ))}
        </select>

        <button
          type="button"
          aria-label={`${sectionLabel} increase font size`}
          title="Increase Font Size"
          onClick={() => onChangeFontSizePt(stepFontSizePt(fontSizePt, 1))}
          className={btnBase}
        >
          <IncreaseFontIcon />
        </button>

        <button
          type="button"
          aria-label={`${sectionLabel} decrease font size`}
          title="Decrease Font Size"
          onClick={() => onChangeFontSizePt(stepFontSizePt(fontSizePt, -1))}
          className={btnBase}
        >
          <DecreaseFontIcon />
        </button>

        <span className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden="true" />

        {/* Change Case (Aa) */}
        <div className="relative inline-flex items-center">
          <button
            type="button"
            aria-label={`${sectionLabel} change case`}
            aria-expanded={openPopover === 'case'}
            title="Change Case (Aa)"
            onClick={() => setOpenPopover((p) => (p === 'case' ? null : 'case'))}
            className={`${btnBase} gap-0.5 px-1.5 text-[11px] font-semibold`}
          >
            <span>Aa</span>
            <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
          </button>

          {openPopover === 'case' && (
            <div
              role="menu"
              aria-label={`${sectionLabel} case options`}
              className="absolute right-0 top-full z-40 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-lg space-y-0.5"
            >
              <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Change Case
              </div>
              {CASE_OPTIONS.map((opt) => (
                <button
                  key={opt.mode}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onChangeCase(opt.mode);
                    setOpenPopover(null);
                  }}
                  className="flex w-full items-center rounded px-2 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Clear All Formatting */}
        <button
          type="button"
          aria-label={`${sectionLabel} clear formatting`}
          title="Clear All Formatting"
          onClick={() => {
            onClearFormatting();
            setOpenPopover(null);
          }}
          className={btnBase}
        >
          <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Row 2: B, I, U, abc (Strikethrough), x2 (Sub), x^2 (Sup), Text Effects, Highlight, Font Color */}
      <div className="flex flex-wrap items-center gap-0.5">
        <button
          type="button"
          aria-label={`${sectionLabel} bold`}
          aria-pressed={bold}
          title="Bold"
          onClick={onToggleBold}
          className={`${btnBase} ${bold ? activeBtn : ''}`}
        >
          <Bold className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label={`${sectionLabel} italic`}
          aria-pressed={italic}
          title="Italic"
          onClick={onToggleItalic}
          className={`${btnBase} ${italic ? activeBtn : ''}`}
        >
          <Italic className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label={`${sectionLabel} underline`}
          aria-pressed={underline}
          title="Underline"
          onClick={onToggleUnderline}
          className={`${btnBase} ${underline ? activeBtn : ''}`}
        >
          <Underline className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label={`${sectionLabel} strikethrough`}
          aria-pressed={strikethrough}
          title="Strikethrough"
          onClick={onToggleStrikethrough}
          className={`${btnBase} ${strikethrough ? activeBtn : ''}`}
        >
          <Strikethrough className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label={`${sectionLabel} subscript`}
          aria-pressed={subscript}
          title="Subscript (e.g., H₂O)"
          onClick={onToggleSubscript}
          className={`${btnBase} ${subscript ? activeBtn : ''}`}
        >
          <Subscript className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label={`${sectionLabel} superscript`}
          aria-pressed={superscript}
          title="Superscript (e.g., x²)"
          onClick={onToggleSuperscript}
          className={`${btnBase} ${superscript ? activeBtn : ''}`}
        >
          <Superscript className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <span className="mx-0.5 h-4 w-px bg-slate-200" aria-hidden="true" />

        {/* Text Effects & Typography */}
        <div className="relative inline-flex items-center">
          <button
            type="button"
            aria-label={`${sectionLabel} text effects`}
            aria-expanded={openPopover === 'effects'}
            title="Text Effects & Typography"
            onClick={() => setOpenPopover((p) => (p === 'effects' ? null : 'effects'))}
            className={`${btnBase} gap-0.5 ${textEffect !== 'none' ? activeBtn : ''}`}
          >
            <TextEffectIcon />
            <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
          </button>

          {openPopover === 'effects' && (
            <div
              role="menu"
              aria-label={`${sectionLabel} text effect presets`}
              className="absolute left-0 top-full z-40 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg space-y-1"
            >
              <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Text Effects
              </div>
              {TEXT_EFFECT_OPTIONS.map((opt) => (
                <button
                  key={opt.effect}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onChangeTextEffect(opt.effect);
                    setOpenPopover(null);
                  }}
                  className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs cursor-pointer ${
                    textEffect === opt.effect
                      ? 'bg-blue-50 font-semibold text-[#0A5C94]'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="inline-flex h-5 w-5 items-center justify-center rounded bg-slate-100 text-sm font-bold text-slate-900"
                    style={opt.previewStyle}
                  >
                    A
                  </span>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Text Highlight Color */}
        <div className="relative inline-flex items-center">
          <button
            type="button"
            aria-label={`${sectionLabel} highlight color`}
            aria-expanded={openPopover === 'highlight'}
            title="Text Highlight Color"
            onClick={() => setOpenPopover((p) => (p === 'highlight' ? null : 'highlight'))}
            className={`${btnBase} gap-0.5 ${highlightColor ? activeBtn : ''}`}
          >
            <span className="relative flex flex-col items-center">
              <Highlighter className="h-3.5 w-3.5" aria-hidden="true" />
              <span
                className="mt-0.5 h-0.5 w-3.5 rounded-full border border-slate-300"
                style={{ backgroundColor: highlightColor || '#FEF08A' }}
              />
            </span>
            <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
          </button>

          {openPopover === 'highlight' && (
            <div
              role="dialog"
              aria-label={`${sectionLabel} highlight palette`}
              className="absolute left-0 top-full z-40 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-2 shadow-lg space-y-2"
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Highlight Color
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {HIGHLIGHT_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex || 'none'}
                    type="button"
                    title={sw.label}
                    aria-label={`${sectionLabel} highlight ${sw.label}`}
                    onClick={() => {
                      onChangeHighlightColor(sw.hex);
                      setOpenPopover(null);
                    }}
                    className={`flex h-6 w-full items-center justify-center rounded border text-[10px] cursor-pointer ${
                      highlightColor === sw.hex
                        ? 'border-[#0A5C94] ring-2 ring-[#0A5C94]/30'
                        : 'border-slate-300 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.hex || '#FFFFFF' }}
                  >
                    {!sw.hex && <span className="text-slate-400">×</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Font Color */}
        <ColorPickerControl
          label={colorLabel || `${sectionLabel} color`}
          value={color}
          compact
          onChange={onChangeColor}
        />

        {trailingActions}
      </div>
    </div>
  );
}
