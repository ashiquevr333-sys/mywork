import { type CSSProperties, useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDownAZ,
  ArrowUpZA,
  Bold,
  ChevronDown,
  ChevronRight,
  Eraser,
  Grid2x2,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTree,
  PaintBucket,
  Pilcrow,
  Strikethrough,
  Subscript,
  Superscript,
  Underline,
} from 'lucide-react';
import type {
  BlockBoxStyle,
  BorderPreset,
  BulletMarkerStyle,
  FormatTarget,
  LetterBlockStyles,
  LetterDocument,
  NumberingMarkerStyle,
  TextAlignment,
  TextCaseMode,
  TextDirection,
  TextEffectPreset,
} from '../types/letter';
import {
  adjustIndentOnLines,
  applyMultilevelListOnLines,
  clearListPrefixOnLines,
  DEFAULT_LETTER_COLORS,
  FONT_SIZE_STEPS,
  getEffectiveColors,
  insertSymbolAtSelection,
  setListLevelOnLines,
  sortLinesInText,
  stepFontSizePt,
  stripInlineFormatting,
  toggleExtendedInlineMarker,
  toggleInlineMarkerOnSelection,
  toggleListPrefixOnLines,
  transformTextCase,
} from '../utils/letterLayout';
import { ColorPickerControl } from './ColorPickerControl';
import { GoogleFontPicker } from './GoogleFontPicker';

type RibbonPopover =
  | 'case'
  | 'effects'
  | 'highlight'
  | 'bullets'
  | 'numbering'
  | 'multilevel'
  | 'sort'
  | 'spacing'
  | 'shading'
  | 'borders'
  | 'symbols'
  | null;

interface TopFormattingRibbonProps {
  doc: LetterDocument;
  onChange: (updater: (prev: LetterDocument) => LetterDocument) => void;
  activeTarget: FormatTarget;
  onSelectTarget: (target: FormatTarget) => void;
  activeSignatoryField?: 'closingPhrase' | 'signatoryName' | 'signatoryRole';
  showFormattingMarks?: boolean;
  onToggleFormattingMarks?: () => void;
  onOpenLinkEditor?: () => void;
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
  previewStyle: CSSProperties;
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

const BULLET_OPTIONS: Array<{ symbol: BulletMarkerStyle; label: string; glyph: string }> = [
  { symbol: '-', label: 'Solid Dot', glyph: '•' },
  { symbol: '◦', label: 'Hollow Circle', glyph: '◦' },
  { symbol: '▪', label: 'Square', glyph: '▪' },
  { symbol: '❖', label: 'Four Diamond', glyph: '❖' },
  { symbol: '◆', label: 'Diamond', glyph: '◆' },
  { symbol: '➢', label: 'Arrow', glyph: '➢' },
  { symbol: '✓', label: 'Check', glyph: '✓' },
  { symbol: '★', label: 'Star', glyph: '★' },
];

const CUSTOM_BULLET_PRESETS = [
  '•', '◦', '▪', '▫', '□', '■',
  '●', '○', '◆', '◇', '❖', '✦',
  '✧', '★', '☆', '✪', '➢', '➤',
  '➔', '➜', '▸', '▹', '✓', '✔',
  '✗', '✕', '♦', '※', '📌', '✅',
];

const LIST_LEVEL_OPTIONS: Array<{ level: number; label: string; marker: string }> = [
  { level: 0, label: 'Level 1', marker: '•' },
  { level: 1, label: 'Level 2', marker: '◦' },
  { level: 2, label: 'Level 3', marker: '▪' },
  { level: 3, label: 'Level 4', marker: '➢' },
  { level: 4, label: 'Level 5', marker: '✓' },
  { level: 5, label: 'Level 6', marker: '◆' },
];

const CUSTOM_BULLETS_STORAGE_KEY = 'zeeque_custom_bullets';

const SYMBOL_GROUPS: Array<{
  title: string;
  symbols: Array<{ char: string; name: string }>;
}> = [
  {
    title: 'Common & Marks',
    symbols: [
      { char: '✓', name: 'Check mark' },
      { char: '✔', name: 'Heavy check mark' },
      { char: '✕', name: 'Cross mark' },
      { char: '★', name: 'Solid star' },
      { char: '☆', name: 'Outline star' },
      { char: '•', name: 'Bullet' },
      { char: '◦', name: 'Hollow bullet' },
      { char: '▪', name: 'Square bullet' },
      { char: '◆', name: 'Diamond' },
      { char: '❖', name: 'Four diamond' },
      { char: '—', name: 'Em dash' },
      { char: '–', name: 'En dash' },
      { char: '…', name: 'Ellipsis' },
      { char: '«', name: 'Left guillemet' },
      { char: '»', name: 'Right guillemet' },
      { char: '☎', name: 'Telephone' },
      { char: '✉', name: 'Envelope' },
    ],
  },
  {
    title: 'Arrows',
    symbols: [
      { char: '→', name: 'Right arrow' },
      { char: '←', name: 'Left arrow' },
      { char: '↑', name: 'Up arrow' },
      { char: '↓', name: 'Down arrow' },
      { char: '↔', name: 'Left right arrow' },
      { char: '⇒', name: 'Double right arrow' },
      { char: '⇔', name: 'Double bidirectional arrow' },
      { char: '➢', name: 'Pointer arrow' },
    ],
  },
  {
    title: 'Currency & Legal',
    symbols: [
      { char: '₹', name: 'Indian Rupee' },
      { char: 'د.إ', name: 'UAE Dirham' },
      { char: '$', name: 'Dollar' },
      { char: '€', name: 'Euro' },
      { char: '£', name: 'Pound Sterling' },
      { char: '¥', name: 'Yen' },
      { char: '©', name: 'Copyright' },
      { char: '®', name: 'Registered trademark' },
      { char: '™', name: 'Trademark' },
      { char: '§', name: 'Section sign' },
      { char: '¶', name: 'Pilcrow sign' },
      { char: '№', name: 'Numero sign' },
    ],
  },
  {
    title: 'Math & Units',
    symbols: [
      { char: '°', name: 'Degree' },
      { char: '±', name: 'Plus-minus' },
      { char: '×', name: 'Multiplication' },
      { char: '÷', name: 'Division' },
      { char: '≠', name: 'Not equal' },
      { char: '≈', name: 'Approximately equal' },
      { char: '≤', name: 'Less than or equal' },
      { char: '≥', name: 'Greater than or equal' },
      { char: '∞', name: 'Infinity' },
      { char: '½', name: 'One half' },
      { char: '¼', name: 'One quarter' },
      { char: '¾', name: 'Three quarters' },
      { char: 'Ω', name: 'Omega' },
      { char: 'π', name: 'Pi' },
      { char: 'Δ', name: 'Delta' },
    ],
  },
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

function LtrIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2 5L5.5 8L2 11V5Z" fill="#0A5C94" />
      <path
        d="M9.5 4V13M12 4V13M9.5 4C7.8 4 6.8 5 6.8 6.3C6.8 7.6 7.8 8.5 9.5 8.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function RtlIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M14 5L10.5 8L14 11V5Z" fill="#0A5C94" />
      <path
        d="M7.5 4V13M10 4V13M7.5 4C5.8 4 4.8 5 4.8 6.3C4.8 7.6 5.8 8.5 7.5 8.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function LineSpacingIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.5 3V13M3.5 3L2 4.5M3.5 3L5 4.5M3.5 13L2 11.5M3.5 13L5 11.5"
        stroke="#0A5C94"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.5 4.5H14M7.5 8H14M7.5 11.5H14"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

type EditableEl = HTMLInputElement | HTMLTextAreaElement | null;

function getEditableElementById(id: string | null): EditableEl {
  if (!id || typeof document === 'undefined') return null;
  const el = document.getElementById(id);
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    return el;
  }
  return null;
}

export function TopFormattingRibbon({
  doc,
  onChange,
  activeTarget,
  onSelectTarget,
  activeSignatoryField = 'signatoryName',
  showFormattingMarks = false,
  onToggleFormattingMarks,
  onOpenLinkEditor,
}: TopFormattingRibbonProps) {
  const ribbonRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const [openPopover, setOpenPopover] = useState<RibbonPopover>(null);
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number }>({
    top: 96,
    left: 16,
  });
  const [bulletStyle, setBulletStyle] = useState<BulletMarkerStyle>('-');
  const [bulletSubmenu, setBulletSubmenu] = useState<'library' | 'level' | 'define'>('library');
  const [customBulletInput, setCustomBulletInput] = useState<string>('➤');
  const [customBullets, setCustomBullets] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_BULLETS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim()) : [];
    } catch {
      return [];
    }
  });
  const [numberingStyle, setNumberingStyle] = useState<NumberingMarkerStyle>('decimal');

  const extraHeadings = doc.extraHeadings ?? [];
  const colors = getEffectiveColors(doc);

  // Resolve fallback if an extra heading was removed
  const resolvedTarget: FormatTarget =
    activeTarget.startsWith('extra:') &&
    !extraHeadings.some((h) => h.id === activeTarget.slice(6))
      ? 'subjectHeading'
      : activeTarget;

  useEffect(() => {
    if (!openPopover) return;
    const handlePointerDown = (e: PointerEvent) => {
      const targetNode = e.target as Node;
      if (
        ribbonRef.current &&
        !ribbonRef.current.contains(targetNode) &&
        (!popoverRef.current || !popoverRef.current.contains(targetNode))
      ) {
        setOpenPopover(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPopover(null);
    };
    const handleScroll = () => setOpenPopover(null);
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScroll);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScroll);
    };
  }, [openPopover]);

  const togglePopover = (
    name: Exclude<RibbonPopover, null>,
    btnEl: HTMLButtonElement | null,
    popWidth = 200
  ) => {
    if (openPopover === name) {
      setOpenPopover(null);
      return;
    }
    if (btnEl) {
      const rect = btnEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const left = Math.max(8, Math.min(rect.left, vw - popWidth - 8));
      const top = rect.bottom + 4;
      setPopoverCoords({ top, left });
    }
    setOpenPopover(name);
  };

  // Helpers to mutate blockStyles cleanly
  const updateBlockStyle = (key: keyof LetterBlockStyles, patch: Partial<BlockBoxStyle>) => {
    onChange((prev) => ({
      ...prev,
      blockStyles: {
        ...(prev.blockStyles ?? {}),
        [key]: {
          ...(prev.blockStyles?.[key] ?? {}),
          ...patch,
        },
      },
    }));
  };

  const setBlockStyle = (key: keyof LetterBlockStyles, nextStyle: BlockBoxStyle) => {
    onChange((prev) => ({
      ...prev,
      blockStyles: {
        ...(prev.blockStyles ?? {}),
        [key]: nextStyle,
      },
    }));
  };

  const updateColor = (key: keyof typeof colors, hex: string) => {
    onChange((prev) => ({
      ...prev,
      colors: {
        ...getEffectiveColors(prev),
        [key]: hex,
      },
    }));
  };

  // Selection-preserving inline formatting helpers
  const applyInlineOrBlock = (
    elId: string | null,
    currentValue: string,
    prefix: string,
    suffix: string,
    commitText: (nextVal: string) => void,
    toggleBlock: () => void
  ) => {
    const el = getEditableElementById(elId);
    if (
      el &&
      el.selectionStart !== null &&
      el.selectionEnd !== null &&
      el.selectionStart !== el.selectionEnd
    ) {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const res = toggleExtendedInlineMarker(currentValue, start, end, prefix, suffix);
      commitText(res.text);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(res.selectionStart, res.selectionEnd);
      });
      return;
    }
    toggleBlock();
  };

  const applyBoldOrItalic = (
    elId: string | null,
    currentValue: string,
    marker: '**' | '*',
    commitText: (nextVal: string) => void,
    toggleBlock: () => void
  ) => {
    const el = getEditableElementById(elId);
    if (
      el &&
      el.selectionStart !== null &&
      el.selectionEnd !== null &&
      el.selectionStart !== el.selectionEnd
    ) {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const res = toggleInlineMarkerOnSelection(currentValue, start, end, marker);
      commitText(res.text);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(res.selectionStart, res.selectionEnd);
      });
      return;
    }
    toggleBlock();
  };

  const applyCase = (
    elId: string | null,
    currentValue: string,
    mode: TextCaseMode,
    commitText: (nextVal: string) => void
  ) => {
    const el = getEditableElementById(elId);
    const start = el?.selectionStart ?? 0;
    const end = el?.selectionEnd ?? 0;
    const hadSelection = end > start;
    const res = transformTextCase(currentValue, start, end, mode);
    commitText(res.text);
    requestAnimationFrame(() => {
      if (el) {
        el.focus();
        if (hadSelection) {
          el.setSelectionRange(res.selectionStart, res.selectionEnd);
        } else {
          el.setSelectionRange(res.selectionEnd, res.selectionEnd);
        }
      }
    });
  };

  const applyClear = (
    elId: string | null,
    currentValue: string,
    commitText: (nextVal: string) => void,
    resetBlock: () => void
  ) => {
    const el = getEditableElementById(elId);
    const start = el?.selectionStart ?? 0;
    const end = el?.selectionEnd ?? 0;
    const hasSelection = Boolean(el) && end > start;
    const isFull = hasSelection && start === 0 && end === currentValue.length;

    if (hasSelection && !isFull && el) {
      const res = stripInlineFormatting(currentValue, start, end);
      if (res.text !== currentValue) {
        commitText(res.text);
        requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(res.selectionStart, res.selectionEnd);
        });
        return;
      }
    }
    const stripped = stripInlineFormatting(currentValue, 0, currentValue.length).text;
    if (stripped !== currentValue) {
      commitText(stripped);
    }
    resetBlock();
  };

  const applyLinesAction = (
    elId: string,
    currentValue: string,
    transform: (
      text: string,
      start: number,
      end: number
    ) => { text: string; selectionStart: number; selectionEnd: number },
    commitText: (nextVal: string) => void
  ) => {
    const el = getEditableElementById(elId);
    const start = el?.selectionStart ?? 0;
    const end = el?.selectionEnd ?? currentValue.length;
    const res = transform(currentValue, start, end);
    commitText(res.text);
    requestAnimationFrame(() => {
      if (el) {
        el.focus();
        el.setSelectionRange(res.selectionStart, res.selectionEnd);
      }
    });
  };

  const applySymbolInsert = (
    elId: string,
    currentValue: string,
    symbol: string,
    commitText: (nextVal: string) => void
  ) => {
    const el = getEditableElementById(elId);
    const start = el?.selectionStart ?? currentValue.length;
    const end = el?.selectionEnd ?? currentValue.length;
    const res = insertSymbolAtSelection(currentValue, start, end, symbol);
    commitText(res.text);
    requestAnimationFrame(() => {
      if (el) {
        el.focus();
        el.setSelectionRange(res.selectionStart, res.selectionEnd);
      }
    });
  };

  // Resolve current section configuration dynamically from resolvedTarget
  interface ResolvedSectionConfig {
    sectionTitle: string;
    hasRichText: boolean;
    hasLineHeight: boolean;
    fontFamily: string;
    onChangeFontFamily: (font: string) => void;
    onApplyFontToAll?: (font: string) => void;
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
    onChangeColor: (hex: string) => void;
    onChangeCase: (mode: TextCaseMode) => void;
    onClearFormatting: () => void;
    align: TextAlignment;
    onChangeAlign: (align: TextAlignment) => void;
    lineHeight: number;
    onChangeLineHeight?: (lh: number) => void;
    boxStyle?: BlockBoxStyle;
    onChangeBoxStyle: (next: BlockBoxStyle) => void;
    onToggleBullet?: (symbol: BulletMarkerStyle) => void;
    onClearList?: () => void;
    onSetListLevel?: (level: number) => void;
    onToggleNumbered?: (style: NumberingMarkerStyle) => void;
    onApplyMultilevel?: (preset: 'numbered' | 'bullet') => void;
    onAdjustIndent: (delta: 1 | -1) => void;
    onSortLines?: (order: 'asc' | 'desc') => void;
    onInsertSymbol?: (symbol: string) => void;
  }

  const getConfig = (): ResolvedSectionConfig => {
    const applyToAll = (fontName: string) =>
      onChange((prev) => ({
        ...prev,
        typography: {
          ...prev.typography,
          fontFamily: fontName,
          recipientFontFamily: fontName,
          headingFontFamily: fontName,
          salutationFontFamily: fontName,
          dateFontFamily: fontName,
          refFontFamily: fontName,
          signatoryFontFamily: fontName,
        },
        extraHeadings: (prev.extraHeadings ?? []).map((h) => ({ ...h, fontFamily: fontName })),
      }));

    if (resolvedTarget === 'date') {
      const box = doc.blockStyles?.date;
      return {
        sectionTitle: 'Letter Date',
        hasRichText: false,
        hasLineHeight: false,
        fontFamily: doc.typography.dateFontFamily || doc.typography.fontFamily,
        onChangeFontFamily: (fontName) =>
          onChange((prev) => ({ ...prev, typography: { ...prev.typography, dateFontFamily: fontName } })),
        onApplyFontToAll: applyToAll,
        fontSizePt:
          doc.typography.dateFontSizePt ?? Math.round(doc.typography.fontSizePt * 0.95 * 10) / 10,
        onChangeFontSizePt: (pt) =>
          onChange((prev) => ({ ...prev, typography: { ...prev.typography, dateFontSizePt: pt } })),
        bold: doc.typography.dateBold ?? true,
        onToggleBold: () =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, dateBold: !(prev.typography.dateBold ?? true) },
          })),
        italic: doc.typography.dateItalic ?? false,
        onToggleItalic: () =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, dateItalic: !(prev.typography.dateItalic ?? false) },
          })),
        underline: box?.underline ?? false,
        onToggleUnderline: () => updateBlockStyle('date', { underline: !(box?.underline ?? false) }),
        strikethrough: box?.strikethrough ?? false,
        onToggleStrikethrough: () =>
          updateBlockStyle('date', { strikethrough: !(box?.strikethrough ?? false) }),
        subscript: box?.subscript ?? false,
        onToggleSubscript: () =>
          updateBlockStyle('date', { subscript: !(box?.subscript ?? false), superscript: false }),
        superscript: box?.superscript ?? false,
        onToggleSuperscript: () =>
          updateBlockStyle('date', { superscript: !(box?.superscript ?? false), subscript: false }),
        textEffect: box?.textEffect ?? 'none',
        onChangeTextEffect: (effect) => updateBlockStyle('date', { textEffect: effect }),
        highlightColor: box?.highlightColor ?? '',
        onChangeHighlightColor: (hex) => updateBlockStyle('date', { highlightColor: hex }),
        color: colors.date,
        onChangeColor: (hex) => updateColor('date', hex),
        onChangeCase: () => {},
        onClearFormatting: () =>
          onChange((prev) => ({
            ...prev,
            typography: {
              ...prev.typography,
              dateBold: true,
              dateItalic: false,
              dateFontFamily: undefined,
              dateFontSizePt: undefined,
            },
            colors: { ...getEffectiveColors(prev), date: DEFAULT_LETTER_COLORS.date },
            blockStyles: { ...(prev.blockStyles ?? {}), date: undefined },
          })),
        align: doc.typography.dateAlign ?? 'left',
        onChangeAlign: (align) =>
          onChange((prev) => ({ ...prev, typography: { ...prev.typography, dateAlign: align } })),
        lineHeight: doc.typography.lineHeight,
        boxStyle: box,
        onChangeBoxStyle: (next) => setBlockStyle('date', next),
        onAdjustIndent: (delta) =>
          updateBlockStyle('date', {
            indentLevel: Math.max(0, Math.min(6, (box?.indentLevel ?? 0) + delta)),
          }),
      };
    }

    if (resolvedTarget === 'refNumber') {
      const box = doc.blockStyles?.refNumber;
      const commitRef = (nextVal: string) => onChange((prev) => ({ ...prev, refNumber: nextVal }));
      return {
        sectionTitle: 'Reference Number',
        hasRichText: false,
        hasLineHeight: false,
        fontFamily: doc.typography.refFontFamily || doc.typography.fontFamily,
        onChangeFontFamily: (fontName) =>
          onChange((prev) => ({ ...prev, typography: { ...prev.typography, refFontFamily: fontName } })),
        onApplyFontToAll: applyToAll,
        fontSizePt:
          doc.typography.refFontSizePt ?? Math.round(doc.typography.fontSizePt * 0.95 * 10) / 10,
        onChangeFontSizePt: (pt) =>
          onChange((prev) => ({ ...prev, typography: { ...prev.typography, refFontSizePt: pt } })),
        bold: doc.typography.refBold ?? true,
        onToggleBold: () =>
          applyBoldOrItalic('ref-number', doc.refNumber, '**', commitRef, () =>
            onChange((prev) => ({
              ...prev,
              typography: { ...prev.typography, refBold: !(prev.typography.refBold ?? true) },
            }))
          ),
        italic: doc.typography.refItalic ?? false,
        onToggleItalic: () =>
          applyBoldOrItalic('ref-number', doc.refNumber, '*', commitRef, () =>
            onChange((prev) => ({
              ...prev,
              typography: { ...prev.typography, refItalic: !(prev.typography.refItalic ?? false) },
            }))
          ),
        underline: box?.underline ?? false,
        onToggleUnderline: () =>
          applyInlineOrBlock('ref-number', doc.refNumber, '__', '__', commitRef, () =>
            updateBlockStyle('refNumber', { underline: !(box?.underline ?? false) })
          ),
        strikethrough: box?.strikethrough ?? false,
        onToggleStrikethrough: () =>
          applyInlineOrBlock('ref-number', doc.refNumber, '~~', '~~', commitRef, () =>
            updateBlockStyle('refNumber', { strikethrough: !(box?.strikethrough ?? false) })
          ),
        subscript: box?.subscript ?? false,
        onToggleSubscript: () =>
          applyInlineOrBlock('ref-number', doc.refNumber, '~', '~', commitRef, () =>
            updateBlockStyle('refNumber', { subscript: !(box?.subscript ?? false), superscript: false })
          ),
        superscript: box?.superscript ?? false,
        onToggleSuperscript: () =>
          applyInlineOrBlock('ref-number', doc.refNumber, '^', '^', commitRef, () =>
            updateBlockStyle('refNumber', { superscript: !(box?.superscript ?? false), subscript: false })
          ),
        textEffect: box?.textEffect ?? 'none',
        onChangeTextEffect: (effect) => updateBlockStyle('refNumber', { textEffect: effect }),
        highlightColor: box?.highlightColor ?? '',
        onChangeHighlightColor: (hex) => {
          const el = getEditableElementById('ref-number');
          if (el && el.selectionStart !== el.selectionEnd && hex) {
            applyInlineOrBlock('ref-number', doc.refNumber, `==[${hex}]`, '==', commitRef, () =>
              updateBlockStyle('refNumber', { highlightColor: hex })
            );
          } else {
            updateBlockStyle('refNumber', { highlightColor: hex });
          }
        },
        color: colors.refNumber,
        onChangeColor: (hex) => updateColor('refNumber', hex),
        onChangeCase: (mode) => applyCase('ref-number', doc.refNumber, mode, commitRef),
        onClearFormatting: () =>
          applyClear('ref-number', doc.refNumber, commitRef, () =>
            onChange((prev) => ({
              ...prev,
              typography: {
                ...prev.typography,
                refBold: true,
                refItalic: false,
                refFontFamily: undefined,
                refFontSizePt: undefined,
              },
              colors: { ...getEffectiveColors(prev), refNumber: DEFAULT_LETTER_COLORS.refNumber },
              blockStyles: { ...(prev.blockStyles ?? {}), refNumber: undefined },
            }))
          ),
        align: doc.typography.refAlign ?? 'left',
        onChangeAlign: (align) =>
          onChange((prev) => ({ ...prev, typography: { ...prev.typography, refAlign: align } })),
        lineHeight: doc.typography.lineHeight,
        boxStyle: box,
        onChangeBoxStyle: (next) => setBlockStyle('refNumber', next),
        onAdjustIndent: (delta) =>
          updateBlockStyle('refNumber', {
            indentLevel: Math.max(0, Math.min(6, (box?.indentLevel ?? 0) + delta)),
          }),
        onInsertSymbol: (sym) => applySymbolInsert('ref-number', doc.refNumber, sym, commitRef),
      };
    }

    if (resolvedTarget === 'subjectHeading') {
      const box = doc.blockStyles?.subjectHeading;
      const commitHeading = (nextVal: string) =>
        onChange((prev) => ({ ...prev, subjectHeading: nextVal }));
      return {
        sectionTitle: 'Subject Heading',
        hasRichText: true,
        hasLineHeight: true,
        fontFamily: doc.typography.headingFontFamily,
        onChangeFontFamily: (fontName) =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, headingFontFamily: fontName },
          })),
        onApplyFontToAll: applyToAll,
        fontSizePt: doc.typography.headingFontSizePt,
        onChangeFontSizePt: (pt) =>
          onChange((prev) => ({ ...prev, typography: { ...prev.typography, headingFontSizePt: pt } })),
        bold: doc.typography.headingBold ?? true,
        onToggleBold: () =>
          applyBoldOrItalic('subject-heading', doc.subjectHeading, '**', commitHeading, () =>
            onChange((prev) => ({
              ...prev,
              typography: {
                ...prev.typography,
                headingBold: !(prev.typography.headingBold ?? true),
              },
            }))
          ),
        italic: doc.typography.headingItalic ?? false,
        onToggleItalic: () =>
          applyBoldOrItalic('subject-heading', doc.subjectHeading, '*', commitHeading, () =>
            onChange((prev) => ({
              ...prev,
              typography: {
                ...prev.typography,
                headingItalic: !(prev.typography.headingItalic ?? false),
              },
            }))
          ),
        underline: doc.typography.headingUnderline,
        onToggleUnderline: () =>
          applyInlineOrBlock('subject-heading', doc.subjectHeading, '__', '__', commitHeading, () =>
            onChange((prev) => ({
              ...prev,
              typography: { ...prev.typography, headingUnderline: !prev.typography.headingUnderline },
            }))
          ),
        strikethrough: box?.strikethrough ?? false,
        onToggleStrikethrough: () =>
          applyInlineOrBlock('subject-heading', doc.subjectHeading, '~~', '~~', commitHeading, () =>
            updateBlockStyle('subjectHeading', { strikethrough: !(box?.strikethrough ?? false) })
          ),
        subscript: box?.subscript ?? false,
        onToggleSubscript: () =>
          applyInlineOrBlock('subject-heading', doc.subjectHeading, '~', '~', commitHeading, () =>
            updateBlockStyle('subjectHeading', {
              subscript: !(box?.subscript ?? false),
              superscript: false,
            })
          ),
        superscript: box?.superscript ?? false,
        onToggleSuperscript: () =>
          applyInlineOrBlock('subject-heading', doc.subjectHeading, '^', '^', commitHeading, () =>
            updateBlockStyle('subjectHeading', {
              superscript: !(box?.superscript ?? false),
              subscript: false,
            })
          ),
        textEffect: box?.textEffect ?? 'none',
        onChangeTextEffect: (effect) => updateBlockStyle('subjectHeading', { textEffect: effect }),
        highlightColor: box?.highlightColor ?? '',
        onChangeHighlightColor: (hex) => {
          const el = getEditableElementById('subject-heading');
          if (el && el.selectionStart !== el.selectionEnd && hex) {
            applyInlineOrBlock(
              'subject-heading',
              doc.subjectHeading,
              `==[${hex}]`,
              '==',
              commitHeading,
              () => updateBlockStyle('subjectHeading', { highlightColor: hex })
            );
          } else {
            updateBlockStyle('subjectHeading', { highlightColor: hex });
          }
        },
        color: colors.subjectHeading,
        onChangeColor: (hex) => updateColor('subjectHeading', hex),
        onChangeCase: (mode) => applyCase('subject-heading', doc.subjectHeading, mode, commitHeading),
        onClearFormatting: () =>
          applyClear('subject-heading', doc.subjectHeading, commitHeading, () =>
            onChange((prev) => ({
              ...prev,
              typography: {
                ...prev.typography,
                headingBold: true,
                headingItalic: false,
                headingUnderline: false,
              },
              colors: {
                ...getEffectiveColors(prev),
                subjectHeading: DEFAULT_LETTER_COLORS.subjectHeading,
              },
              blockStyles: { ...(prev.blockStyles ?? {}), subjectHeading: undefined },
            }))
          ),
        align: doc.typography.headingAlign,
        onChangeAlign: (align) =>
          onChange((prev) => ({ ...prev, typography: { ...prev.typography, headingAlign: align } })),
        lineHeight: doc.typography.headingLineHeight ?? 1.45,
        onChangeLineHeight: (lh) =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, headingLineHeight: lh },
          })),
        boxStyle: box,
        onChangeBoxStyle: (next) => setBlockStyle('subjectHeading', next),
        onToggleBullet: (symbol) =>
          applyLinesAction(
            'subject-heading',
            doc.subjectHeading,
            (t, s, e) => toggleListPrefixOnLines(t, s, e, 'bullet', symbol),
            commitHeading
          ),
        onClearList: () =>
          applyLinesAction(
            'subject-heading',
            doc.subjectHeading,
            (t, s, e) => clearListPrefixOnLines(t, s, e),
            commitHeading
          ),
        onSetListLevel: (level) =>
          applyLinesAction(
            'subject-heading',
            doc.subjectHeading,
            (t, s, e) => setListLevelOnLines(t, s, e, level),
            commitHeading
          ),
        onToggleNumbered: (style) =>
          applyLinesAction(
            'subject-heading',
            doc.subjectHeading,
            (t, s, e) => toggleListPrefixOnLines(t, s, e, 'numbered', '-', style),
            commitHeading
          ),
        onApplyMultilevel: (preset) =>
          applyLinesAction(
            'subject-heading',
            doc.subjectHeading,
            (t, s, e) => applyMultilevelListOnLines(t, s, e, preset),
            commitHeading
          ),
        onAdjustIndent: (delta) =>
          applyLinesAction(
            'subject-heading',
            doc.subjectHeading,
            (t, s, e) => adjustIndentOnLines(t, s, e, delta),
            commitHeading
          ),
        onSortLines: (order) =>
          applyLinesAction(
            'subject-heading',
            doc.subjectHeading,
            (t, s, e) => sortLinesInText(t, s, e, order),
            commitHeading
          ),
        onInsertSymbol: (sym) =>
          applySymbolInsert('subject-heading', doc.subjectHeading, sym, commitHeading),
      };
    }

    if (resolvedTarget.startsWith('extra:')) {
      const id = resolvedTarget.slice(6);
      const extraIdx = extraHeadings.findIndex((h) => h.id === id);
      const extra = extraHeadings[extraIdx]!;
      const elId = `extra-heading-input-${extra.id}`;
      const updateExtra = (updater: (h: typeof extra) => typeof extra) =>
        onChange((prev) => ({
          ...prev,
          extraHeadings: (prev.extraHeadings ?? []).map((h) => (h.id === extra.id ? updater(h) : h)),
        }));
      const commitExtraText = (nextVal: string) => updateExtra((h) => ({ ...h, text: nextVal }));
      const box = extra.boxStyle;
      return {
        sectionTitle: `Heading ${extraIdx + 2}`,
        hasRichText: true,
        hasLineHeight: true,
        fontFamily: extra.fontFamily,
        onChangeFontFamily: (fontName) => updateExtra((h) => ({ ...h, fontFamily: fontName })),
        onApplyFontToAll: applyToAll,
        fontSizePt: extra.fontSizePt,
        onChangeFontSizePt: (pt) => updateExtra((h) => ({ ...h, fontSizePt: pt })),
        bold: extra.bold ?? true,
        onToggleBold: () =>
          applyBoldOrItalic(elId, extra.text, '**', commitExtraText, () =>
            updateExtra((h) => ({ ...h, bold: !(h.bold ?? true) }))
          ),
        italic: extra.italic ?? false,
        onToggleItalic: () =>
          applyBoldOrItalic(elId, extra.text, '*', commitExtraText, () =>
            updateExtra((h) => ({ ...h, italic: !(h.italic ?? false) }))
          ),
        underline: extra.underline,
        onToggleUnderline: () =>
          applyInlineOrBlock(elId, extra.text, '__', '__', commitExtraText, () =>
            updateExtra((h) => ({ ...h, underline: !h.underline }))
          ),
        strikethrough: box?.strikethrough ?? false,
        onToggleStrikethrough: () =>
          applyInlineOrBlock(elId, extra.text, '~~', '~~', commitExtraText, () =>
            updateExtra((h) => ({
              ...h,
              boxStyle: { ...(h.boxStyle ?? {}), strikethrough: !(h.boxStyle?.strikethrough ?? false) },
            }))
          ),
        subscript: box?.subscript ?? false,
        onToggleSubscript: () =>
          applyInlineOrBlock(elId, extra.text, '~', '~', commitExtraText, () =>
            updateExtra((h) => ({
              ...h,
              boxStyle: {
                ...(h.boxStyle ?? {}),
                subscript: !(h.boxStyle?.subscript ?? false),
                superscript: false,
              },
            }))
          ),
        superscript: box?.superscript ?? false,
        onToggleSuperscript: () =>
          applyInlineOrBlock(elId, extra.text, '^', '^', commitExtraText, () =>
            updateExtra((h) => ({
              ...h,
              boxStyle: {
                ...(h.boxStyle ?? {}),
                superscript: !(h.boxStyle?.superscript ?? false),
                subscript: false,
              },
            }))
          ),
        textEffect: box?.textEffect ?? 'none',
        onChangeTextEffect: (effect) =>
          updateExtra((h) => ({ ...h, boxStyle: { ...(h.boxStyle ?? {}), textEffect: effect } })),
        highlightColor: box?.highlightColor ?? '',
        onChangeHighlightColor: (hex) => {
          const el = getEditableElementById(elId);
          if (el && el.selectionStart !== el.selectionEnd && hex) {
            applyInlineOrBlock(elId, extra.text, `==[${hex}]`, '==', commitExtraText, () =>
              updateExtra((h) => ({
                ...h,
                boxStyle: { ...(h.boxStyle ?? {}), highlightColor: hex },
              }))
            );
          } else {
            updateExtra((h) => ({
              ...h,
              boxStyle: { ...(h.boxStyle ?? {}), highlightColor: hex },
            }));
          }
        },
        color: extra.color,
        onChangeColor: (hex) => updateExtra((h) => ({ ...h, color: hex })),
        onChangeCase: (mode) => applyCase(elId, extra.text, mode, commitExtraText),
        onClearFormatting: () =>
          applyClear(elId, extra.text, commitExtraText, () =>
            updateExtra((h) => ({
              ...h,
              bold: true,
              italic: false,
              underline: false,
              color: DEFAULT_LETTER_COLORS.subjectHeading,
              boxStyle: undefined,
            }))
          ),
        align: extra.align,
        onChangeAlign: (align) => updateExtra((h) => ({ ...h, align })),
        lineHeight: extra.lineHeight ?? 1.45,
        onChangeLineHeight: (lh) => updateExtra((h) => ({ ...h, lineHeight: lh })),
        boxStyle: box,
        onChangeBoxStyle: (next) => updateExtra((h) => ({ ...h, boxStyle: next })),
        onToggleBullet: (symbol) =>
          applyLinesAction(
            elId,
            extra.text,
            (t, s, e) => toggleListPrefixOnLines(t, s, e, 'bullet', symbol),
            commitExtraText
          ),
        onClearList: () =>
          applyLinesAction(
            elId,
            extra.text,
            (t, s, e) => clearListPrefixOnLines(t, s, e),
            commitExtraText
          ),
        onSetListLevel: (level) =>
          applyLinesAction(
            elId,
            extra.text,
            (t, s, e) => setListLevelOnLines(t, s, e, level),
            commitExtraText
          ),
        onToggleNumbered: (style) =>
          applyLinesAction(
            elId,
            extra.text,
            (t, s, e) => toggleListPrefixOnLines(t, s, e, 'numbered', '-', style),
            commitExtraText
          ),
        onApplyMultilevel: (preset) =>
          applyLinesAction(
            elId,
            extra.text,
            (t, s, e) => applyMultilevelListOnLines(t, s, e, preset),
            commitExtraText
          ),
        onAdjustIndent: (delta) =>
          applyLinesAction(
            elId,
            extra.text,
            (t, s, e) => adjustIndentOnLines(t, s, e, delta),
            commitExtraText
          ),
        onSortLines: (order) =>
          applyLinesAction(
            elId,
            extra.text,
            (t, s, e) => sortLinesInText(t, s, e, order),
            commitExtraText
          ),
        onInsertSymbol: (sym) => applySymbolInsert(elId, extra.text, sym, commitExtraText),
      };
    }

    if (resolvedTarget === 'recipient') {
      const box = doc.blockStyles?.recipient;
      const commitRec = (nextVal: string) => onChange((prev) => ({ ...prev, recipientBlock: nextVal }));
      return {
        sectionTitle: 'Recipient',
        hasRichText: true,
        hasLineHeight: true,
        fontFamily: doc.typography.recipientFontFamily,
        onChangeFontFamily: (fontName) =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, recipientFontFamily: fontName },
          })),
        onApplyFontToAll: applyToAll,
        fontSizePt: doc.typography.recipientFontSizePt ?? doc.typography.fontSizePt,
        onChangeFontSizePt: (pt) =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, recipientFontSizePt: pt },
          })),
        bold: doc.typography.recipientBold ?? false,
        onToggleBold: () =>
          applyBoldOrItalic('recipient-block', doc.recipientBlock, '**', commitRec, () =>
            onChange((prev) => ({
              ...prev,
              typography: {
                ...prev.typography,
                recipientBold: !(prev.typography.recipientBold ?? false),
              },
            }))
          ),
        italic: doc.typography.recipientItalic ?? false,
        onToggleItalic: () =>
          applyBoldOrItalic('recipient-block', doc.recipientBlock, '*', commitRec, () =>
            onChange((prev) => ({
              ...prev,
              typography: {
                ...prev.typography,
                recipientItalic: !(prev.typography.recipientItalic ?? false),
              },
            }))
          ),
        underline: box?.underline ?? false,
        onToggleUnderline: () =>
          applyInlineOrBlock('recipient-block', doc.recipientBlock, '__', '__', commitRec, () =>
            updateBlockStyle('recipient', { underline: !(box?.underline ?? false) })
          ),
        strikethrough: box?.strikethrough ?? false,
        onToggleStrikethrough: () =>
          applyInlineOrBlock('recipient-block', doc.recipientBlock, '~~', '~~', commitRec, () =>
            updateBlockStyle('recipient', { strikethrough: !(box?.strikethrough ?? false) })
          ),
        subscript: box?.subscript ?? false,
        onToggleSubscript: () =>
          applyInlineOrBlock('recipient-block', doc.recipientBlock, '~', '~', commitRec, () =>
            updateBlockStyle('recipient', {
              subscript: !(box?.subscript ?? false),
              superscript: false,
            })
          ),
        superscript: box?.superscript ?? false,
        onToggleSuperscript: () =>
          applyInlineOrBlock('recipient-block', doc.recipientBlock, '^', '^', commitRec, () =>
            updateBlockStyle('recipient', {
              superscript: !(box?.superscript ?? false),
              subscript: false,
            })
          ),
        textEffect: box?.textEffect ?? 'none',
        onChangeTextEffect: (effect) => updateBlockStyle('recipient', { textEffect: effect }),
        highlightColor: box?.highlightColor ?? '',
        onChangeHighlightColor: (hex) => {
          const el = getEditableElementById('recipient-block');
          if (el && el.selectionStart !== el.selectionEnd && hex) {
            applyInlineOrBlock(
              'recipient-block',
              doc.recipientBlock,
              `==[${hex}]`,
              '==',
              commitRec,
              () => updateBlockStyle('recipient', { highlightColor: hex })
            );
          } else {
            updateBlockStyle('recipient', { highlightColor: hex });
          }
        },
        color: colors.recipient,
        onChangeColor: (hex) => updateColor('recipient', hex),
        onChangeCase: (mode) => applyCase('recipient-block', doc.recipientBlock, mode, commitRec),
        onClearFormatting: () =>
          applyClear('recipient-block', doc.recipientBlock, commitRec, () =>
            onChange((prev) => ({
              ...prev,
              typography: {
                ...prev.typography,
                recipientBold: false,
                recipientItalic: false,
                recipientFontSizePt: undefined,
              },
              colors: { ...getEffectiveColors(prev), recipient: DEFAULT_LETTER_COLORS.recipient },
              blockStyles: { ...(prev.blockStyles ?? {}), recipient: undefined },
            }))
          ),
        align: doc.typography.recipientAlign ?? 'left',
        onChangeAlign: (align) =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, recipientAlign: align },
          })),
        lineHeight:
          doc.typography.recipientLineHeight ??
          Math.round(doc.typography.lineHeight * 0.95 * 100) / 100,
        onChangeLineHeight: (lh) =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, recipientLineHeight: lh },
          })),
        boxStyle: box,
        onChangeBoxStyle: (next) => setBlockStyle('recipient', next),
        onToggleBullet: (symbol) =>
          applyLinesAction(
            'recipient-block',
            doc.recipientBlock,
            (t, s, e) => toggleListPrefixOnLines(t, s, e, 'bullet', symbol),
            commitRec
          ),
        onClearList: () =>
          applyLinesAction(
            'recipient-block',
            doc.recipientBlock,
            (t, s, e) => clearListPrefixOnLines(t, s, e),
            commitRec
          ),
        onSetListLevel: (level) =>
          applyLinesAction(
            'recipient-block',
            doc.recipientBlock,
            (t, s, e) => setListLevelOnLines(t, s, e, level),
            commitRec
          ),
        onToggleNumbered: (style) =>
          applyLinesAction(
            'recipient-block',
            doc.recipientBlock,
            (t, s, e) => toggleListPrefixOnLines(t, s, e, 'numbered', '-', style),
            commitRec
          ),
        onApplyMultilevel: (preset) =>
          applyLinesAction(
            'recipient-block',
            doc.recipientBlock,
            (t, s, e) => applyMultilevelListOnLines(t, s, e, preset),
            commitRec
          ),
        onAdjustIndent: (delta) =>
          applyLinesAction(
            'recipient-block',
            doc.recipientBlock,
            (t, s, e) => adjustIndentOnLines(t, s, e, delta),
            commitRec
          ),
        onSortLines: (order) =>
          applyLinesAction(
            'recipient-block',
            doc.recipientBlock,
            (t, s, e) => sortLinesInText(t, s, e, order),
            commitRec
          ),
        onInsertSymbol: (sym) =>
          applySymbolInsert('recipient-block', doc.recipientBlock, sym, commitRec),
      };
    }

    if (resolvedTarget === 'salutation') {
      const box = doc.blockStyles?.salutation;
      const commitSal = (nextVal: string) => onChange((prev) => ({ ...prev, salutation: nextVal }));
      return {
        sectionTitle: 'Salutation',
        hasRichText: false,
        hasLineHeight: false,
        fontFamily: doc.typography.salutationFontFamily || doc.typography.fontFamily,
        onChangeFontFamily: (fontName) =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, salutationFontFamily: fontName },
          })),
        onApplyFontToAll: applyToAll,
        fontSizePt: doc.typography.salutationFontSizePt ?? doc.typography.fontSizePt,
        onChangeFontSizePt: (pt) =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, salutationFontSizePt: pt },
          })),
        bold: doc.typography.salutationBold ?? true,
        onToggleBold: () =>
          applyBoldOrItalic('salutation-input', doc.salutation, '**', commitSal, () =>
            onChange((prev) => ({
              ...prev,
              typography: {
                ...prev.typography,
                salutationBold: !(prev.typography.salutationBold ?? true),
              },
            }))
          ),
        italic: doc.typography.salutationItalic ?? doc.typography.bodyItalic ?? false,
        onToggleItalic: () =>
          applyBoldOrItalic('salutation-input', doc.salutation, '*', commitSal, () =>
            onChange((prev) => ({
              ...prev,
              typography: {
                ...prev.typography,
                salutationItalic: !(
                  prev.typography.salutationItalic ??
                  prev.typography.bodyItalic ??
                  false
                ),
              },
            }))
          ),
        underline: box?.underline ?? false,
        onToggleUnderline: () =>
          applyInlineOrBlock('salutation-input', doc.salutation, '__', '__', commitSal, () =>
            updateBlockStyle('salutation', { underline: !(box?.underline ?? false) })
          ),
        strikethrough: box?.strikethrough ?? false,
        onToggleStrikethrough: () =>
          applyInlineOrBlock('salutation-input', doc.salutation, '~~', '~~', commitSal, () =>
            updateBlockStyle('salutation', { strikethrough: !(box?.strikethrough ?? false) })
          ),
        subscript: box?.subscript ?? false,
        onToggleSubscript: () =>
          applyInlineOrBlock('salutation-input', doc.salutation, '~', '~', commitSal, () =>
            updateBlockStyle('salutation', {
              subscript: !(box?.subscript ?? false),
              superscript: false,
            })
          ),
        superscript: box?.superscript ?? false,
        onToggleSuperscript: () =>
          applyInlineOrBlock('salutation-input', doc.salutation, '^', '^', commitSal, () =>
            updateBlockStyle('salutation', {
              superscript: !(box?.superscript ?? false),
              subscript: false,
            })
          ),
        textEffect: box?.textEffect ?? 'none',
        onChangeTextEffect: (effect) => updateBlockStyle('salutation', { textEffect: effect }),
        highlightColor: box?.highlightColor ?? '',
        onChangeHighlightColor: (hex) => {
          const el = getEditableElementById('salutation-input');
          if (el && el.selectionStart !== el.selectionEnd && hex) {
            applyInlineOrBlock('salutation-input', doc.salutation, `==[${hex}]`, '==', commitSal, () =>
              updateBlockStyle('salutation', { highlightColor: hex })
            );
          } else {
            updateBlockStyle('salutation', { highlightColor: hex });
          }
        },
        color: colors.salutation ?? colors.bodyContent,
        onChangeColor: (hex) => updateColor('salutation', hex),
        onChangeCase: (mode) => applyCase('salutation-input', doc.salutation, mode, commitSal),
        onClearFormatting: () =>
          applyClear('salutation-input', doc.salutation, commitSal, () =>
            onChange((prev) => ({
              ...prev,
              typography: {
                ...prev.typography,
                salutationBold: true,
                salutationItalic: false,
                salutationFontFamily: undefined,
                salutationFontSizePt: undefined,
              },
              colors: { ...getEffectiveColors(prev), salutation: DEFAULT_LETTER_COLORS.salutation },
              blockStyles: { ...(prev.blockStyles ?? {}), salutation: undefined },
            }))
          ),
        align: doc.typography.salutationAlign ?? doc.typography.bodyAlign,
        onChangeAlign: (align) =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, salutationAlign: align },
          })),
        lineHeight: doc.typography.lineHeight,
        boxStyle: box,
        onChangeBoxStyle: (next) => setBlockStyle('salutation', next),
        onAdjustIndent: (delta) =>
          updateBlockStyle('salutation', {
            indentLevel: Math.max(0, Math.min(6, (box?.indentLevel ?? 0) + delta)),
          }),
        onInsertSymbol: (sym) =>
          applySymbolInsert('salutation-input', doc.salutation, sym, commitSal),
      };
    }

    if (resolvedTarget === 'signature') {
      const box = doc.blockStyles?.signature;
      const sigIdMap = {
        closingPhrase: 'closing-phrase',
        signatoryName: 'signatory-name',
        signatoryRole: 'signatory-role',
      } as const;
      const sigElId = sigIdMap[activeSignatoryField];
      const sigVal = doc.signature[activeSignatoryField];
      const commitSig = (nextVal: string) =>
        onChange((prev) => ({
          ...prev,
          signature: { ...prev.signature, [activeSignatoryField]: nextVal },
        }));

      return {
        sectionTitle: 'Signatory',
        hasRichText: false,
        hasLineHeight: true,
        fontFamily: doc.typography.signatoryFontFamily || doc.typography.fontFamily,
        onChangeFontFamily: (fontName) =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, signatoryFontFamily: fontName },
          })),
        onApplyFontToAll: applyToAll,
        fontSizePt: doc.typography.signatoryFontSizePt ?? doc.typography.fontSizePt,
        onChangeFontSizePt: (pt) =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, signatoryFontSizePt: pt },
          })),
        bold: doc.typography.signatoryBold ?? false,
        onToggleBold: () =>
          onChange((prev) => ({
            ...prev,
            typography: {
              ...prev.typography,
              signatoryBold: !(prev.typography.signatoryBold ?? false),
            },
          })),
        italic: doc.typography.signatoryItalic ?? false,
        onToggleItalic: () =>
          onChange((prev) => ({
            ...prev,
            typography: {
              ...prev.typography,
              signatoryItalic: !(prev.typography.signatoryItalic ?? false),
            },
          })),
        underline: box?.underline ?? false,
        onToggleUnderline: () =>
          applyInlineOrBlock(sigElId, sigVal, '__', '__', commitSig, () =>
            updateBlockStyle('signature', { underline: !(box?.underline ?? false) })
          ),
        strikethrough: box?.strikethrough ?? false,
        onToggleStrikethrough: () =>
          applyInlineOrBlock(sigElId, sigVal, '~~', '~~', commitSig, () =>
            updateBlockStyle('signature', { strikethrough: !(box?.strikethrough ?? false) })
          ),
        subscript: box?.subscript ?? false,
        onToggleSubscript: () =>
          applyInlineOrBlock(sigElId, sigVal, '~', '~', commitSig, () =>
            updateBlockStyle('signature', {
              subscript: !(box?.subscript ?? false),
              superscript: false,
            })
          ),
        superscript: box?.superscript ?? false,
        onToggleSuperscript: () =>
          applyInlineOrBlock(sigElId, sigVal, '^', '^', commitSig, () =>
            updateBlockStyle('signature', {
              superscript: !(box?.superscript ?? false),
              subscript: false,
            })
          ),
        textEffect: box?.textEffect ?? 'none',
        onChangeTextEffect: (effect) => updateBlockStyle('signature', { textEffect: effect }),
        highlightColor: box?.highlightColor ?? '',
        onChangeHighlightColor: (hex) => updateBlockStyle('signature', { highlightColor: hex }),
        color: colors.signatory ?? '#0F172A',
        onChangeColor: (hex) => updateColor('signatory', hex),
        onChangeCase: (mode) => {
          const el = getEditableElementById(sigElId);
          if (el && el.selectionStart !== null && el.selectionEnd !== null && el.selectionStart !== el.selectionEnd) {
            applyCase(sigElId, sigVal, mode, commitSig);
          } else {
            onChange((prev) => ({
              ...prev,
              signature: {
                ...prev.signature,
                closingPhrase: transformTextCase(prev.signature.closingPhrase, 0, 0, mode).text,
                signatoryName: transformTextCase(prev.signature.signatoryName, 0, 0, mode).text,
                signatoryRole: transformTextCase(prev.signature.signatoryRole, 0, 0, mode).text,
              },
            }));
          }
        },
        onClearFormatting: () =>
          onChange((prev) => ({
            ...prev,
            typography: {
              ...prev.typography,
              signatoryBold: false,
              signatoryItalic: false,
              signatoryFontSizePt: undefined,
            },
            colors: { ...getEffectiveColors(prev), signatory: DEFAULT_LETTER_COLORS.signatory },
            blockStyles: { ...(prev.blockStyles ?? {}), signature: undefined },
            signature: {
              ...prev.signature,
              closingPhrase: stripInlineFormatting(
                prev.signature.closingPhrase,
                0,
                prev.signature.closingPhrase.length
              ).text,
              signatoryName: stripInlineFormatting(
                prev.signature.signatoryName,
                0,
                prev.signature.signatoryName.length
              ).text,
              signatoryRole: stripInlineFormatting(
                prev.signature.signatoryRole,
                0,
                prev.signature.signatoryRole.length
              ).text,
            },
          })),
        align: doc.typography.signatoryAlign ?? 'center',
        onChangeAlign: (align) =>
          onChange((prev) => ({ ...prev, typography: { ...prev.typography, signatoryAlign: align } })),
        lineHeight: doc.typography.signatoryLineHeight ?? doc.typography.lineHeight,
        onChangeLineHeight: (lh) =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, signatoryLineHeight: lh },
          })),
        boxStyle: box,
        onChangeBoxStyle: (next) => setBlockStyle('signature', next),
        onAdjustIndent: (delta) =>
          updateBlockStyle('signature', {
            indentLevel: Math.max(0, Math.min(6, (box?.indentLevel ?? 0) + delta)),
          }),
        onInsertSymbol: (sym) => applySymbolInsert(sigElId, sigVal, sym, commitSig),
      };
    }

    // Default: 'bodyContent'
    const box = doc.blockStyles?.bodyContent;
    const commitBody = (nextVal: string) => onChange((prev) => ({ ...prev, bodyContent: nextVal }));
    return {
      sectionTitle: 'Body text',
      hasRichText: true,
      hasLineHeight: true,
      fontFamily: doc.typography.fontFamily,
      onChangeFontFamily: (fontName) =>
        onChange((prev) => ({ ...prev, typography: { ...prev.typography, fontFamily: fontName } })),
      onApplyFontToAll: applyToAll,
      fontSizePt: doc.typography.fontSizePt,
      onChangeFontSizePt: (pt) =>
        onChange((prev) => ({ ...prev, typography: { ...prev.typography, fontSizePt: pt } })),
      bold: doc.typography.bodyBold ?? false,
      onToggleBold: () =>
        applyBoldOrItalic('body-content', doc.bodyContent, '**', commitBody, () =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, bodyBold: !(prev.typography.bodyBold ?? false) },
          }))
        ),
      italic: doc.typography.bodyItalic ?? false,
      onToggleItalic: () =>
        applyBoldOrItalic('body-content', doc.bodyContent, '*', commitBody, () =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, bodyItalic: !(prev.typography.bodyItalic ?? false) },
          }))
        ),
      underline: box?.underline ?? false,
      onToggleUnderline: () =>
        applyInlineOrBlock('body-content', doc.bodyContent, '__', '__', commitBody, () =>
          updateBlockStyle('bodyContent', { underline: !(box?.underline ?? false) })
        ),
      strikethrough: box?.strikethrough ?? false,
      onToggleStrikethrough: () =>
        applyInlineOrBlock('body-content', doc.bodyContent, '~~', '~~', commitBody, () =>
          updateBlockStyle('bodyContent', { strikethrough: !(box?.strikethrough ?? false) })
        ),
      subscript: box?.subscript ?? false,
      onToggleSubscript: () =>
        applyInlineOrBlock('body-content', doc.bodyContent, '~', '~', commitBody, () =>
          updateBlockStyle('bodyContent', {
            subscript: !(box?.subscript ?? false),
            superscript: false,
          })
        ),
      superscript: box?.superscript ?? false,
      onToggleSuperscript: () =>
        applyInlineOrBlock('body-content', doc.bodyContent, '^', '^', commitBody, () =>
          updateBlockStyle('bodyContent', {
            superscript: !(box?.superscript ?? false),
            subscript: false,
          })
        ),
      textEffect: box?.textEffect ?? 'none',
      onChangeTextEffect: (effect) => updateBlockStyle('bodyContent', { textEffect: effect }),
      highlightColor: box?.highlightColor ?? '',
      onChangeHighlightColor: (hex) => {
        const el = getEditableElementById('body-content');
        if (el && el.selectionStart !== el.selectionEnd && hex) {
          applyInlineOrBlock(
            'body-content',
            doc.bodyContent,
            `==[${hex}]`,
            '==',
            commitBody,
            () => updateBlockStyle('bodyContent', { highlightColor: hex })
          );
        } else {
          updateBlockStyle('bodyContent', { highlightColor: hex });
        }
      },
      color: colors.bodyContent,
      onChangeColor: (hex) => updateColor('bodyContent', hex),
      onChangeCase: (mode) => applyCase('body-content', doc.bodyContent, mode, commitBody),
      onClearFormatting: () =>
        applyClear('body-content', doc.bodyContent, commitBody, () =>
          onChange((prev) => ({
            ...prev,
            typography: { ...prev.typography, bodyBold: false, bodyItalic: false },
            colors: { ...getEffectiveColors(prev), bodyContent: DEFAULT_LETTER_COLORS.bodyContent },
            blockStyles: { ...(prev.blockStyles ?? {}), bodyContent: undefined },
          }))
        ),
      align: doc.typography.bodyAlign,
      onChangeAlign: (align) =>
        onChange((prev) => ({ ...prev, typography: { ...prev.typography, bodyAlign: align } })),
      lineHeight: doc.typography.lineHeight,
      onChangeLineHeight: (lh) =>
        onChange((prev) => ({ ...prev, typography: { ...prev.typography, lineHeight: lh } })),
      boxStyle: box,
      onChangeBoxStyle: (next) => setBlockStyle('bodyContent', next),
      onToggleBullet: (symbol) =>
        applyLinesAction(
          'body-content',
          doc.bodyContent,
          (t, s, e) => toggleListPrefixOnLines(t, s, e, 'bullet', symbol),
          commitBody
        ),
      onClearList: () =>
        applyLinesAction(
          'body-content',
          doc.bodyContent,
          (t, s, e) => clearListPrefixOnLines(t, s, e),
          commitBody
        ),
      onSetListLevel: (level) =>
        applyLinesAction(
          'body-content',
          doc.bodyContent,
          (t, s, e) => setListLevelOnLines(t, s, e, level),
          commitBody
        ),
      onToggleNumbered: (style) =>
        applyLinesAction(
          'body-content',
          doc.bodyContent,
          (t, s, e) => toggleListPrefixOnLines(t, s, e, 'numbered', '-', style),
          commitBody
        ),
      onApplyMultilevel: (preset) =>
        applyLinesAction(
          'body-content',
          doc.bodyContent,
          (t, s, e) => applyMultilevelListOnLines(t, s, e, preset),
          commitBody
        ),
      onAdjustIndent: (delta) =>
        applyLinesAction(
          'body-content',
          doc.bodyContent,
          (t, s, e) => adjustIndentOnLines(t, s, e, delta),
          commitBody
        ),
      onSortLines: (order) =>
        applyLinesAction(
          'body-content',
          doc.bodyContent,
          (t, s, e) => sortLinesInText(t, s, e, order),
          commitBody
        ),
      onInsertSymbol: (sym) => applySymbolInsert('body-content', doc.bodyContent, sym, commitBody),
    };
  };

  const cfg = getConfig();
  const direction: TextDirection = cfg.boxStyle?.direction ?? 'ltr';
  const shadingColor = cfg.boxStyle?.shadingColor ?? '';
  const borderPreset: BorderPreset = cfg.boxStyle?.borderPreset ?? 'none';
  const borderColor = cfg.boxStyle?.borderColor ?? '#94A3B8';

  const updateBox = (patch: Partial<BlockBoxStyle>) => {
    cfg.onChangeBoxStyle({ ...(cfg.boxStyle ?? {}), ...patch });
  };

  const sizeOptions = FONT_SIZE_STEPS.includes(cfg.fontSizePt)
    ? FONT_SIZE_STEPS
    : [...FONT_SIZE_STEPS, cfg.fontSizePt].sort((a, b) => a - b);

  const btnBase =
    'inline-flex h-7 w-6 shrink-0 items-center justify-center rounded text-slate-700 transition-colors hover:bg-white hover:text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] disabled:opacity-35 disabled:pointer-events-none';
  const activeBtn = 'bg-white text-[#0A5C94] shadow-xs ring-1 ring-slate-200/90';
  const preventBlur = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div
      ref={ribbonRef}
      data-testid="top-formatting-ribbon"
      data-active-target={resolvedTarget}
      role="toolbar"
      aria-label="Font and paragraph formatting ribbon"
      className="no-print border-b border-slate-200 bg-slate-50/95 px-3 py-1.5"
    >
      <div className="flex flex-nowrap items-center gap-0.5 overflow-x-auto">
        {/* Active Section Selector */}
        <select
          aria-label="Formatting target section"
          data-testid="ribbon-target-select"
          value={resolvedTarget}
          onChange={(e) => onSelectTarget(e.target.value as FormatTarget)}
          className="h-7 w-[124px] shrink-0 rounded border border-slate-200 bg-white px-2 text-xs font-semibold text-[#0A5C94] focus:border-[#0A5C94] focus:outline-none cursor-pointer"
        >
          <option value="date">1a. Letter Date</option>
          <option value="refNumber">1b. Ref Number</option>
          <option value="subjectHeading">2. Heading</option>
          {extraHeadings.map((h, i) => (
            <option key={h.id} value={`extra:${h.id}`}>
              2+. Heading {i + 2}
            </option>
          ))}
          <option value="recipient">3. Recipient</option>
          <option value="salutation">4. Salutation</option>
          <option value="bodyContent">5. Body Text</option>
          <option value="signature">6. Signatory</option>
        </select>

        <span className="mx-1 h-4 w-px shrink-0 bg-slate-200" aria-hidden="true" />

        {/* 1. FONT GROUP */}
        <div className="shrink-0">
          <GoogleFontPicker
            label={`${cfg.sectionTitle} font family`}
            value={cfg.fontFamily}
            compact
            onChange={cfg.onChangeFontFamily}
            onApplyToAll={cfg.onApplyFontToAll}
          />
        </div>

        <select
          aria-label={`${cfg.sectionTitle} font size`}
          value={cfg.fontSizePt}
          onChange={(e) => cfg.onChangeFontSizePt(Number(e.target.value))}
          className="h-7 w-[58px] shrink-0 rounded border border-slate-200 bg-white px-1 text-xs text-slate-800 font-mono-tabular focus:border-[#0A5C94] focus:outline-none cursor-pointer"
        >
          {sizeOptions.map((pt) => (
            <option key={pt} value={pt}>
              {pt}pt
            </option>
          ))}
        </select>

        <button
          type="button"
          aria-label="Increase font size"
          title="Increase Font Size"
          onMouseDown={preventBlur}
          onClick={() => cfg.onChangeFontSizePt(stepFontSizePt(cfg.fontSizePt, 1))}
          className={btnBase}
        >
          <IncreaseFontIcon />
        </button>

        <button
          type="button"
          aria-label="Decrease font size"
          title="Decrease Font Size"
          onMouseDown={preventBlur}
          onClick={() => cfg.onChangeFontSizePt(stepFontSizePt(cfg.fontSizePt, -1))}
          className={btnBase}
        >
          <DecreaseFontIcon />
        </button>

        <button
          type="button"
          aria-label="Change case"
          aria-expanded={openPopover === 'case'}
          title="Change Case (Aa)"
          disabled={resolvedTarget === 'date'}
          onMouseDown={preventBlur}
          onClick={(e) => togglePopover('case', e.currentTarget, 176)}
          className={`${btnBase} w-auto px-1 gap-0.5 text-[11px] font-semibold`}
        >
          <span>Aa</span>
          <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Clear all formatting"
          title="Clear All Formatting"
          onMouseDown={preventBlur}
          onClick={() => {
            cfg.onClearFormatting();
            setOpenPopover(null);
          }}
          className={btnBase}
        >
          <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <span className="mx-1 h-4 w-px shrink-0 bg-slate-200" aria-hidden="true" />

        <button
          type="button"
          aria-label="Bold"
          aria-pressed={cfg.bold}
          title="Bold"
          onMouseDown={preventBlur}
          onClick={cfg.onToggleBold}
          className={`${btnBase} ${cfg.bold ? activeBtn : ''}`}
        >
          <Bold className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Italic"
          aria-pressed={cfg.italic}
          title="Italic"
          onMouseDown={preventBlur}
          onClick={cfg.onToggleItalic}
          className={`${btnBase} ${cfg.italic ? activeBtn : ''}`}
        >
          <Italic className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Underline"
          aria-pressed={cfg.underline}
          title="Underline"
          onMouseDown={preventBlur}
          onClick={cfg.onToggleUnderline}
          className={`${btnBase} ${cfg.underline ? activeBtn : ''}`}
        >
          <Underline className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Strikethrough"
          aria-pressed={cfg.strikethrough}
          title="Strikethrough"
          onMouseDown={preventBlur}
          onClick={cfg.onToggleStrikethrough}
          className={`${btnBase} ${cfg.strikethrough ? activeBtn : ''}`}
        >
          <Strikethrough className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Subscript"
          aria-pressed={cfg.subscript}
          title="Subscript (H₂O)"
          onMouseDown={preventBlur}
          onClick={cfg.onToggleSubscript}
          className={`${btnBase} ${cfg.subscript ? activeBtn : ''}`}
        >
          <Subscript className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Superscript"
          aria-pressed={cfg.superscript}
          title="Superscript (x²)"
          onMouseDown={preventBlur}
          onClick={cfg.onToggleSuperscript}
          className={`${btnBase} ${cfg.superscript ? activeBtn : ''}`}
        >
          <Superscript className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Text effects"
          aria-expanded={openPopover === 'effects'}
          title="Text Effects & Typography"
          onMouseDown={preventBlur}
          onClick={(e) => togglePopover('effects', e.currentTarget, 176)}
          className={`${btnBase} w-auto px-1 gap-0.5 ${cfg.textEffect !== 'none' ? activeBtn : ''}`}
        >
          <TextEffectIcon />
          <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Highlight color"
          aria-expanded={openPopover === 'highlight'}
          title="Text Highlight Color"
          onMouseDown={preventBlur}
          onClick={(e) => togglePopover('highlight', e.currentTarget, 176)}
          className={`${btnBase} w-auto px-1 gap-0.5 ${cfg.highlightColor ? activeBtn : ''}`}
        >
          <span className="relative flex flex-col items-center">
            <Highlighter className="h-3.5 w-3.5" aria-hidden="true" />
            <span
              className="mt-0.5 h-0.5 w-3.5 rounded-full border border-slate-300"
              style={{ backgroundColor: cfg.highlightColor || '#FEF08A' }}
            />
          </span>
          <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
        </button>

        <div className="shrink-0">
          <ColorPickerControl
            label={`${cfg.sectionTitle} color`}
            value={cfg.color}
            compact
            onChange={cfg.onChangeColor}
          />
        </div>

        <span className="mx-1 h-4 w-px shrink-0 bg-slate-200" aria-hidden="true" />

        {/* 2. PARAGRAPH GROUP */}
        <div className="inline-flex shrink-0 items-center">
          <button
            type="button"
            aria-label="Bullet list"
            title="Bullets"
            disabled={!cfg.hasRichText || !cfg.onToggleBullet}
            onMouseDown={preventBlur}
            onClick={() => {
              cfg.onToggleBullet?.(bulletStyle);
              setOpenPopover(null);
            }}
            className={btnBase}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Bullet styles"
            aria-expanded={openPopover === 'bullets'}
            title="Choose bullet style"
            disabled={!cfg.hasRichText || !cfg.onToggleBullet}
            onMouseDown={preventBlur}
            onClick={(e) => {
              setBulletSubmenu('library');
              togglePopover('bullets', e.currentTarget, 288);
            }}
            className="inline-flex h-7 w-3.5 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-white hover:text-slate-900 cursor-pointer disabled:opacity-35 disabled:pointer-events-none"
          >
            <ChevronDown className="h-2.5 w-2.5" aria-hidden="true" />
          </button>
        </div>

        <div className="inline-flex shrink-0 items-center">
          <button
            type="button"
            aria-label="Numbered list"
            title="Numbering"
            disabled={!cfg.hasRichText || !cfg.onToggleNumbered}
            onMouseDown={preventBlur}
            onClick={() => {
              cfg.onToggleNumbered?.(numberingStyle);
              setOpenPopover(null);
            }}
            className={btnBase}
          >
            <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Numbering styles"
            aria-expanded={openPopover === 'numbering'}
            title="Choose numbering format"
            disabled={!cfg.hasRichText || !cfg.onToggleNumbered}
            onMouseDown={preventBlur}
            onClick={(e) => togglePopover('numbering', e.currentTarget, 184)}
            className="inline-flex h-7 w-3.5 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-white hover:text-slate-900 cursor-pointer disabled:opacity-35 disabled:pointer-events-none"
          >
            <ChevronDown className="h-2.5 w-2.5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          aria-label="Multilevel list"
          aria-expanded={openPopover === 'multilevel'}
          title="Multilevel List"
          disabled={!cfg.hasRichText || !cfg.onApplyMultilevel}
          onMouseDown={preventBlur}
          onClick={(e) => togglePopover('multilevel', e.currentTarget, 192)}
          className={`${btnBase} w-auto px-1 gap-0.5`}
        >
          <ListTree className="h-3.5 w-3.5" aria-hidden="true" />
          <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Decrease indent"
          title="Decrease Indent"
          onMouseDown={preventBlur}
          onClick={() => cfg.onAdjustIndent(-1)}
          className={btnBase}
        >
          <IndentDecrease className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Increase indent"
          title="Increase Indent"
          onMouseDown={preventBlur}
          onClick={() => cfg.onAdjustIndent(1)}
          className={btnBase}
        >
          <IndentIncrease className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Left-to-right text direction"
          aria-pressed={direction === 'ltr'}
          title="Left-to-Right Text Direction"
          onMouseDown={preventBlur}
          onClick={() => updateBox({ direction: 'ltr' })}
          className={`${btnBase} ${direction === 'ltr' ? activeBtn : ''}`}
        >
          <LtrIcon />
        </button>

        <button
          type="button"
          aria-label="Right-to-left text direction"
          aria-pressed={direction === 'rtl'}
          title="Right-to-Left Text Direction"
          onMouseDown={preventBlur}
          onClick={() => updateBox({ direction: 'rtl' })}
          className={`${btnBase} ${direction === 'rtl' ? activeBtn : ''}`}
        >
          <RtlIcon />
        </button>

        <button
          type="button"
          aria-label="Sort lines"
          aria-expanded={openPopover === 'sort'}
          title="Sort Lines (A-Z / Z-A)"
          disabled={!cfg.hasRichText || !cfg.onSortLines}
          onMouseDown={preventBlur}
          onClick={(e) => togglePopover('sort', e.currentTarget, 144)}
          className={btnBase}
        >
          <ArrowDownAZ className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <span className="mx-1 h-4 w-px shrink-0 bg-slate-200" aria-hidden="true" />

        {/* Alignment L/C/R/J */}
        {(
          [
            ['left', AlignLeft, 'Align left'],
            ['center', AlignCenter, 'Align center'],
            ['right', AlignRight, 'Align right'],
            ['justify', AlignJustify, 'Justify'],
          ] as const
        ).map(([al, Icon, label]) => (
          <button
            key={al}
            type="button"
            aria-label={label}
            aria-pressed={cfg.align === al}
            title={label}
            onMouseDown={preventBlur}
            onClick={() => cfg.onChangeAlign(al)}
            className={`${btnBase} ${cfg.align === al ? activeBtn : ''}`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ))}

        {/* Line Spacing */}
        <button
          type="button"
          aria-label="Line spacing"
          aria-expanded={openPopover === 'spacing'}
          title={`Line Spacing (${cfg.lineHeight.toFixed(2)})`}
          disabled={!cfg.hasLineHeight || !cfg.onChangeLineHeight}
          onMouseDown={preventBlur}
          onClick={(e) => togglePopover('spacing', e.currentTarget, 128)}
          className={`${btnBase} w-auto px-1 gap-0.5`}
        >
          <LineSpacingIcon />
          <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
        </button>

        {/* Shading */}
        <button
          type="button"
          aria-label="Paragraph shading"
          aria-expanded={openPopover === 'shading'}
          title="Shading (Background Color)"
          onMouseDown={preventBlur}
          onClick={(e) => togglePopover('shading', e.currentTarget, 184)}
          className={`${btnBase} w-auto px-1 gap-0.5 ${shadingColor ? activeBtn : ''}`}
        >
          <span className="relative flex flex-col items-center">
            <PaintBucket className="h-3.5 w-3.5" aria-hidden="true" />
            <span
              className="mt-0.5 h-0.5 w-3.5 rounded-full border border-slate-300"
              style={{ backgroundColor: shadingColor || '#FFFFFF' }}
            />
          </span>
          <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
        </button>

        {/* Borders */}
        <button
          type="button"
          aria-label="Paragraph borders"
          aria-expanded={openPopover === 'borders'}
          title="Borders"
          onMouseDown={preventBlur}
          onClick={(e) => togglePopover('borders', e.currentTarget, 192)}
          className={`${btnBase} w-auto px-1 gap-0.5 ${borderPreset !== 'none' ? activeBtn : ''}`}
        >
          <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
          <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
        </button>

        {/* Show/Hide Formatting Marks (¶) */}
        {onToggleFormattingMarks && (
          <button
            type="button"
            aria-label="Show or hide formatting marks"
            aria-pressed={showFormattingMarks}
            title="Show/Hide ¶ Paragraph Marks"
            onMouseDown={preventBlur}
            onClick={onToggleFormattingMarks}
            className={`${btnBase} ${showFormattingMarks ? activeBtn : ''}`}
          >
            <Pilcrow className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        {/* Insert Link */}
        {onOpenLinkEditor && (
          <button
            type="button"
            aria-label="Insert hyperlink"
            title="Insert hyperlink into letter body (Ctrl/Cmd+K)"
            onMouseDown={preventBlur}
            onClick={() => {
              if (resolvedTarget !== 'bodyContent') {
                onSelectTarget('bodyContent');
              }
              onOpenLinkEditor();
            }}
            className={btnBase}
          >
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        {/* Insert Symbol (Ω) */}
        <button
          type="button"
          aria-label="Insert symbol"
          aria-expanded={openPopover === 'symbols'}
          title="Insert Symbol (Ω)"
          data-testid="ribbon-symbol-btn"
          disabled={!cfg.onInsertSymbol}
          onMouseDown={preventBlur}
          onClick={(e) => togglePopover('symbols', e.currentTarget, 288)}
          className={`${btnBase} w-auto px-1 gap-0.5 ${openPopover === 'symbols' ? activeBtn : ''}`}
        >
          <span aria-hidden="true" className="font-serif text-[14px] font-semibold leading-none">
            Ω
          </span>
          <ChevronDown className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
        </button>
      </div>

      {/* Fixed Popovers (never clipped by overflow-x-auto) */}
      {openPopover === 'case' && (
        <div
          ref={popoverRef}
          role="menu"
          aria-label="Change case options"
          style={{ top: popoverCoords.top, left: popoverCoords.left }}
          className="fixed z-50 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-xl space-y-0.5"
        >
          <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Change Case
          </div>
          {CASE_OPTIONS.map((opt) => (
            <button
              key={opt.mode}
              type="button"
              role="menuitem"
              onMouseDown={preventBlur}
              onClick={() => {
                cfg.onChangeCase(opt.mode);
                setOpenPopover(null);
              }}
              className="flex w-full items-center rounded px-2 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {openPopover === 'effects' && (
        <div
          ref={popoverRef}
          role="menu"
          aria-label="Text effect presets"
          style={{ top: popoverCoords.top, left: popoverCoords.left }}
          className="fixed z-50 w-44 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl space-y-1"
        >
          <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Text Effects
          </div>
          {TEXT_EFFECT_OPTIONS.map((opt) => (
            <button
              key={opt.effect}
              type="button"
              role="menuitem"
              onMouseDown={preventBlur}
              onClick={() => {
                cfg.onChangeTextEffect(opt.effect);
                setOpenPopover(null);
              }}
              className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs cursor-pointer ${
                cfg.textEffect === opt.effect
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

      {openPopover === 'highlight' && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Highlight color palette"
          style={{ top: popoverCoords.top, left: popoverCoords.left }}
          className="fixed z-50 w-44 rounded-lg border border-slate-200 bg-white p-2 shadow-xl space-y-2"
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
                aria-label={`Highlight ${sw.label}`}
                onMouseDown={preventBlur}
                onClick={() => {
                  cfg.onChangeHighlightColor(sw.hex);
                  setOpenPopover(null);
                }}
                className={`flex h-6 w-full items-center justify-center rounded border text-[10px] cursor-pointer ${
                  cfg.highlightColor === sw.hex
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

      {openPopover === 'bullets' && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Bullet style library"
          data-testid="bullet-library-popover"
          style={{ top: popoverCoords.top, left: popoverCoords.left }}
          className="fixed z-50 w-72 rounded-lg border border-slate-200 bg-white p-2 shadow-xl"
        >
          {bulletSubmenu === 'define' ? (
            <div data-testid="define-new-bullet-panel" className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                <span className="text-[11px] font-semibold text-slate-700">Define New Bullet</span>
                <button
                  type="button"
                  onMouseDown={preventBlur}
                  onClick={() => setBulletSubmenu('library')}
                  className="text-[11px] font-medium text-[#0A5C94] hover:underline cursor-pointer"
                >
                  ← Back
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <label
                    htmlFor="custom-bullet-symbol-input"
                    className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400"
                  >
                    Symbol Character
                  </label>
                  <input
                    id="custom-bullet-symbol-input"
                    type="text"
                    maxLength={4}
                    aria-label="Custom bullet character"
                    value={customBulletInput}
                    onChange={(e) => setCustomBulletInput(e.target.value)}
                    placeholder="e.g. ➤ or ✦"
                    className="h-8 w-full rounded border border-slate-300 px-2 text-sm text-slate-800 focus:border-[#0A5C94] focus:outline-none"
                  />
                </div>
                <div className="w-28">
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Preview
                  </div>
                  <div className="flex h-8 items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 text-xs text-slate-700 truncate">
                    <span className="font-semibold text-[#0A5C94]">
                      {customBulletInput.trim() || '•'}
                    </span>
                    <span className="truncate">List item</span>
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Choose Symbol
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {CUSTOM_BULLET_PRESETS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      aria-label={`Select bullet symbol ${sym}`}
                      onMouseDown={preventBlur}
                      onClick={() => setCustomBulletInput(sym)}
                      className={`flex h-7 w-full items-center justify-center rounded border text-sm cursor-pointer transition-colors ${
                        customBulletInput.trim() === sym
                          ? 'border-[#0A5C94] bg-blue-50 text-[#0A5C94] font-semibold'
                          : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-1.5 border-t border-slate-100 pt-2">
                <button
                  type="button"
                  onMouseDown={preventBlur}
                  onClick={() => setBulletSubmenu('library')}
                  className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="apply-custom-bullet-btn"
                  onMouseDown={preventBlur}
                  onClick={() => {
                    const sym = customBulletInput.trim();
                    if (!sym) return;
                    const isBuiltIn = BULLET_OPTIONS.some((o) => o.symbol === sym || o.glyph === sym);
                    if (!isBuiltIn) {
                      setCustomBullets((prev) => {
                        const next = [sym, ...prev.filter((item) => item !== sym)].slice(0, 8);
                        try {
                          localStorage.setItem(CUSTOM_BULLETS_STORAGE_KEY, JSON.stringify(next));
                        } catch {
                          // ignore storage quota errors
                        }
                        return next;
                      });
                    }
                    setBulletStyle(sym);
                    cfg.onToggleBullet?.(sym);
                    setOpenPopover(null);
                    setBulletSubmenu('library');
                  }}
                  className="rounded bg-[#0A5C94] px-3 py-1 text-xs font-semibold text-white hover:bg-[#084976] cursor-pointer"
                >
                  Apply Bullet
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="px-1 pb-1.5 text-[11px] font-semibold text-slate-600">
                Bullet Library
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                <button
                  type="button"
                  role="menuitem"
                  title="None (Remove bullet)"
                  aria-label="None (Remove bullet)"
                  onMouseDown={preventBlur}
                  onClick={() => {
                    cfg.onClearList?.();
                    setOpenPopover(null);
                  }}
                  className="flex h-10 w-full items-center justify-center rounded border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:border-[#0A5C94]/50 hover:bg-slate-50 cursor-pointer"
                >
                  None
                </button>

                {BULLET_OPTIONS.map((opt) => (
                  <button
                    key={opt.symbol}
                    type="button"
                    role="menuitem"
                    title={opt.label}
                    aria-label={opt.label}
                    onMouseDown={preventBlur}
                    onClick={() => {
                      setBulletStyle(opt.symbol);
                      cfg.onToggleBullet?.(opt.symbol);
                      setOpenPopover(null);
                    }}
                    className={`flex h-10 w-full items-center justify-center rounded border text-base leading-none cursor-pointer transition-colors ${
                      bulletStyle === opt.symbol
                        ? 'border-[#0A5C94] bg-blue-50 text-[#0A5C94] ring-1 ring-[#0A5C94]/30'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-[#0A5C94]/45 hover:bg-slate-50'
                    }`}
                  >
                    {opt.glyph}
                  </button>
                ))}

                {customBullets.map((sym) => (
                  <button
                    key={`custom-${sym}`}
                    type="button"
                    role="menuitem"
                    title={`Custom bullet (${sym})`}
                    aria-label={`Custom bullet ${sym}`}
                    onMouseDown={preventBlur}
                    onClick={() => {
                      setBulletStyle(sym);
                      cfg.onToggleBullet?.(sym);
                      setOpenPopover(null);
                    }}
                    className={`flex h-10 w-full items-center justify-center rounded border text-base leading-none cursor-pointer transition-colors ${
                      bulletStyle === sym
                        ? 'border-[#0A5C94] bg-blue-50 text-[#0A5C94] ring-1 ring-[#0A5C94]/30'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-[#0A5C94]/45 hover:bg-slate-50'
                    }`}
                  >
                    {sym}
                  </button>
                ))}
              </div>

              <div className="mt-2 border-t border-slate-100 pt-1.5 space-y-0.5">
                <button
                  type="button"
                  role="menuitem"
                  aria-expanded={bulletSubmenu === 'level'}
                  onMouseDown={preventBlur}
                  onClick={() =>
                    setBulletSubmenu((prev) => (prev === 'level' ? 'library' : 'level'))
                  }
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <IndentIncrease className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    <span>Change List Level</span>
                  </span>
                  <ChevronRight
                    className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                      bulletSubmenu === 'level' ? 'rotate-90' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {bulletSubmenu === 'level' && (
                  <div
                    data-testid="bullet-list-level-menu"
                    className="grid grid-cols-3 gap-1 rounded-md border border-slate-100 bg-slate-50/80 p-1.5"
                  >
                    {LIST_LEVEL_OPTIONS.map((lvl) => (
                      <button
                        key={lvl.level}
                        type="button"
                        role="menuitem"
                        onMouseDown={preventBlur}
                        onClick={() => {
                          cfg.onSetListLevel?.(lvl.level);
                          setOpenPopover(null);
                          setBulletSubmenu('library');
                        }}
                        className="flex items-center gap-1.5 rounded border border-slate-200/80 bg-white px-2 py-1 text-left text-[11px] text-slate-700 hover:border-[#0A5C94]/50 hover:bg-blue-50 hover:text-[#0A5C94] cursor-pointer"
                      >
                        <span
                          className="font-semibold text-[#0A5C94]"
                          style={{ paddingLeft: `${lvl.level * 2}px` }}
                        >
                          {lvl.marker}
                        </span>
                        <span>{lvl.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onMouseDown={preventBlur}
                  onClick={() => setBulletSubmenu('define')}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <span className="inline-flex h-3.5 w-3.5 items-center justify-center text-[11px] font-bold text-[#0A5C94]">
                    +
                  </span>
                  <span>Define New Bullet...</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {openPopover === 'numbering' && (
        <div
          ref={popoverRef}
          role="menu"
          aria-label="Numbering style library"
          style={{ top: popoverCoords.top, left: popoverCoords.left }}
          className="fixed z-50 w-44 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl"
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
                onMouseDown={preventBlur}
                onClick={() => {
                  setNumberingStyle(opt.style);
                  cfg.onToggleNumbered?.(opt.style);
                  setOpenPopover(null);
                }}
                className={`rounded px-2 py-1.5 text-left text-xs hover:bg-slate-50 cursor-pointer ${
                  numberingStyle === opt.style
                    ? 'bg-blue-50 text-[#0A5C94] font-semibold'
                    : 'text-slate-700'
                }`}
              >
                {opt.sample}
              </button>
            ))}
          </div>
        </div>
      )}

      {openPopover === 'multilevel' && (
        <div
          ref={popoverRef}
          role="menu"
          aria-label="Multilevel list presets"
          style={{ top: popoverCoords.top, left: popoverCoords.left }}
          className="fixed z-50 w-48 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl space-y-1"
        >
          <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Multilevel List
          </div>
          <button
            type="button"
            role="menuitem"
            onMouseDown={preventBlur}
            onClick={() => {
              cfg.onApplyMultilevel?.('numbered');
              setOpenPopover(null);
            }}
            className="flex w-full flex-col rounded px-2 py-1.5 text-left hover:bg-slate-50 cursor-pointer"
          >
            <span className="text-xs font-medium text-slate-800">1. → a) → i)</span>
            <span className="text-[10px] text-slate-500">Numbered hierarchy by indent</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onMouseDown={preventBlur}
            onClick={() => {
              cfg.onApplyMultilevel?.('bullet');
              setOpenPopover(null);
            }}
            className="flex w-full flex-col rounded px-2 py-1.5 text-left hover:bg-slate-50 cursor-pointer"
          >
            <span className="text-xs font-medium text-slate-800">• → ◦ → ▪</span>
            <span className="text-[10px] text-slate-500">Bullet hierarchy by indent</span>
          </button>
        </div>
      )}

      {openPopover === 'sort' && (
        <div
          ref={popoverRef}
          role="menu"
          aria-label="Sort lines options"
          style={{ top: popoverCoords.top, left: popoverCoords.left }}
          className="fixed z-50 w-36 rounded-lg border border-slate-200 bg-white p-1 shadow-xl space-y-0.5"
        >
          <button
            type="button"
            role="menuitem"
            onMouseDown={preventBlur}
            onClick={() => {
              cfg.onSortLines?.('asc');
              setOpenPopover(null);
            }}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowDownAZ className="h-3.5 w-3.5 text-[#0A5C94]" aria-hidden="true" />
            <span>Sort A → Z</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onMouseDown={preventBlur}
            onClick={() => {
              cfg.onSortLines?.('desc');
              setOpenPopover(null);
            }}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowUpZA className="h-3.5 w-3.5 text-[#0A5C94]" aria-hidden="true" />
            <span>Sort Z → A</span>
          </button>
        </div>
      )}

      {openPopover === 'spacing' && (
        <div
          ref={popoverRef}
          role="menu"
          aria-label="Line spacing options"
          style={{ top: popoverCoords.top, left: popoverCoords.left }}
          className="fixed z-50 w-32 rounded-lg border border-slate-200 bg-white p-1 shadow-xl space-y-0.5"
        >
          <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Line Spacing
          </div>
          {LINE_SPACING_OPTIONS.map((lh) => {
            const selected = Math.abs(cfg.lineHeight - lh) < 0.03;
            return (
              <button
                key={lh}
                type="button"
                role="menuitem"
                onMouseDown={preventBlur}
                onClick={() => {
                  cfg.onChangeLineHeight?.(lh);
                  setOpenPopover(null);
                }}
                className={`flex w-full items-center justify-between rounded px-2 py-1 text-xs font-mono-tabular cursor-pointer ${
                  selected
                    ? 'bg-blue-50 font-semibold text-[#0A5C94]'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{lh.toFixed(2)}</span>
                {selected && <span aria-hidden="true">✓</span>}
              </button>
            );
          })}
        </div>
      )}

      {openPopover === 'shading' && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Shading palette"
          style={{ top: popoverCoords.top, left: popoverCoords.left }}
          className="fixed z-50 w-44 rounded-lg border border-slate-200 bg-white p-2 shadow-xl space-y-2"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Paragraph Shading
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {SHADING_SWATCHES.map((sw) => (
              <button
                key={sw.hex || 'none'}
                type="button"
                title={sw.label}
                aria-label={sw.label}
                onMouseDown={preventBlur}
                onClick={() => {
                  updateBox({ shadingColor: sw.hex });
                  setOpenPopover(null);
                }}
                className={`flex h-6 w-full items-center justify-center rounded border text-[10px] cursor-pointer ${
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
        </div>
      )}

      {openPopover === 'borders' && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Border options"
          style={{ top: popoverCoords.top, left: popoverCoords.left }}
          className="fixed z-50 w-48 rounded-lg border border-slate-200 bg-white p-2 shadow-xl space-y-2"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Borders
          </div>
          <div className="space-y-0.5">
            {BORDER_OPTIONS.map((opt) => (
              <button
                key={opt.preset}
                type="button"
                onMouseDown={preventBlur}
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
                {borderPreset === opt.preset && <span aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>
          <div className="border-t border-slate-100 pt-1.5">
            <div className="mb-1 text-[10px] font-medium text-slate-400">Border Color</div>
            <div className="flex items-center gap-1.5">
              {BORDER_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Border color ${hex}`}
                  onMouseDown={preventBlur}
                  onClick={() => updateBox({ borderColor: hex })}
                  className={`h-4 w-4 rounded-full border cursor-pointer ${
                    borderColor.toLowerCase() === hex.toLowerCase()
                      ? 'ring-2 ring-[#0A5C94] ring-offset-1 border-white'
                      : 'border-slate-300'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {openPopover === 'symbols' && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Insert symbol"
          data-testid="ribbon-symbol-popover"
          style={{ top: popoverCoords.top, left: popoverCoords.left }}
          className="fixed z-50 w-72 max-h-[340px] overflow-y-auto rounded-lg border border-slate-200 bg-white p-2.5 shadow-xl space-y-2.5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Insert Symbol
            </span>
            <span className="text-[10px] font-medium text-[#0A5C94]">{cfg.sectionTitle}</span>
          </div>
          {SYMBOL_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {group.title}
              </div>
              <div className="grid grid-cols-6 gap-1">
                {group.symbols.map((sym) => (
                  <button
                    key={`${group.title}-${sym.char}`}
                    type="button"
                    title={`${sym.name} (${sym.char})`}
                    aria-label={`Insert ${sym.name} symbol ${sym.char}`}
                    onMouseDown={preventBlur}
                    onClick={() => {
                      cfg.onInsertSymbol?.(sym.char);
                      setOpenPopover(null);
                    }}
                    className="flex h-8 w-full items-center justify-center rounded border border-slate-200/80 bg-slate-50/70 text-sm text-slate-800 transition-colors hover:border-[#0A5C94]/50 hover:bg-blue-50 hover:text-[#0A5C94] cursor-pointer"
                  >
                    {sym.char}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
