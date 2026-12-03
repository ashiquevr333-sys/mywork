import { useEffect, useRef, useState } from 'react';
import { Calendar, FilePlus2, Link2, Plus, Trash2 } from 'lucide-react';
import type {
  DateFormatStyle,
  ExtraHeadingBlock,
  FormatTarget,
  LetterDocument,
} from '../types/letter';
import { resolveRichTextShortcut } from '../utils/keyboardShortcuts';
import {
  getEffectiveColors,
  getEffectiveLayout,
  getTodayIsoDate,
  toggleInlineMarkerOnSelection,
  toggleListPrefixOnLines,
} from '../utils/letterLayout';
import { countWords, PAGE_BREAK_MARKER } from '../utils/letterPagination';

interface ContentPanelProps {
  doc: LetterDocument;
  onChange: (updater: (prev: LetterDocument) => LetterDocument) => void;
  activeTarget: FormatTarget;
  onSelectTarget: (target: FormatTarget) => void;
  onChangeActiveSignatoryField: (field: 'closingPhrase' | 'signatoryName' | 'signatoryRole') => void;
  openLinkSignal?: number;
}

export function ContentPanel({
  doc,
  onChange,
  activeTarget,
  onSelectTarget,
  onChangeActiveSignatoryField,
  openLinkSignal = 0,
}: ContentPanelProps) {
  const recipientTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const subjectTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const extraHeadingRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [showLinkBar, setShowLinkBar] = useState(false);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkSelection, setLinkSelection] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });

  const extraHeadings = doc.extraHeadings ?? [];

  const applyEmphasis = (
    el: HTMLTextAreaElement | null,
    currentValue: string,
    marker: '**' | '*',
    commitText: (nextVal: string) => void,
    toggleBlockStyle: () => void
  ) => {
    if (el && el.selectionStart !== el.selectionEnd) {
      const res = toggleInlineMarkerOnSelection(
        currentValue,
        el.selectionStart,
        el.selectionEnd,
        marker
      );
      commitText(res.text);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(res.selectionStart, res.selectionEnd);
      });
      return;
    }
    toggleBlockStyle();
  };

  const applyListFormatting = (
    textarea: HTMLTextAreaElement | null,
    currentValue: string,
    mode: 'bullet' | 'numbered',
    commitValue: (nextVal: string) => void
  ) => {
    const start = textarea ? textarea.selectionStart : 0;
    const end = textarea ? textarea.selectionEnd : currentValue.length;
    const res = toggleListPrefixOnLines(currentValue, start, end, mode, '-', 'decimal');
    commitValue(res.text);
    requestAnimationFrame(() => {
      if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(res.selectionStart, res.selectionEnd);
      }
    });
  };

  const handleRichTextareaKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    opts: {
      currentValue: string;
      commitText: (nextVal: string) => void;
      toggleBoldBlock: () => void;
      toggleItalicBlock: () => void;
      allowLink?: boolean;
    }
  ) => {
    const action = resolveRichTextShortcut({
      key: e.key,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      altKey: e.altKey,
      shiftKey: e.shiftKey,
    });
    if (!action) return;

    const textarea = e.currentTarget;
    if (action === 'bold') {
      e.preventDefault();
      applyEmphasis(textarea, opts.currentValue, '**', opts.commitText, opts.toggleBoldBlock);
    } else if (action === 'italic') {
      e.preventDefault();
      applyEmphasis(textarea, opts.currentValue, '*', opts.commitText, opts.toggleItalicBlock);
    } else if (action === 'bullet-list') {
      e.preventDefault();
      applyListFormatting(textarea, opts.currentValue, 'bullet', opts.commitText);
    } else if (action === 'numbered-list') {
      e.preventDefault();
      applyListFormatting(textarea, opts.currentValue, 'numbered', opts.commitText);
    } else if (action === 'link' && opts.allowLink) {
      e.preventDefault();
      openLinkEditor();
    }
  };

  const openLinkEditor = () => {
    const textarea = bodyTextareaRef.current;
    if (textarea) {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const selected = doc.bodyContent.slice(start, end).trim();
      setLinkSelection({ start, end });
      setLinkLabel(selected);
    } else {
      const len = doc.bodyContent.length;
      setLinkSelection({ start: len, end: len });
      setLinkLabel('');
    }
    setLinkUrl('https://');
    setShowLinkBar((prev) => {
      const next = !prev;
      if (next) {
        requestAnimationFrame(() => {
          document.getElementById('insert-link-url')?.scrollIntoView({ block: 'nearest' });
          document.getElementById('insert-link-url')?.focus();
        });
      }
      return next;
    });
  };

  const openLinkSignalRef = useRef(openLinkSignal);
  useEffect(() => {
    if (openLinkSignal !== openLinkSignalRef.current) {
      openLinkSignalRef.current = openLinkSignal;
      openLinkEditor();
    }
  });

  const handleInsertLink = () => {
    const rawUrl = linkUrl.trim();
    if (!rawUrl || rawUrl === 'https://') return;
    const cleanUrl = /^(https?:\/\/|mailto:|tel:)/i.test(rawUrl)
      ? rawUrl
      : rawUrl.includes('@') && !rawUrl.includes('/')
      ? `mailto:${rawUrl}`
      : `https://${rawUrl}`;
    const label = linkLabel.trim();
    const snippet = label ? `[${label}](${cleanUrl})` : cleanUrl;

    const { start, end } = linkSelection;
    const value = doc.bodyContent;
    const nextValue = value.slice(0, start) + snippet + value.slice(end);
    onChange((prev) => ({ ...prev, bodyContent: nextValue }));
    setShowLinkBar(false);
    setLinkLabel('');
    setLinkUrl('https://');

    requestAnimationFrame(() => {
      const textarea = bodyTextareaRef.current;
      if (textarea) {
        textarea.focus();
        const pos = start + snippet.length;
        textarea.setSelectionRange(pos, pos);
      }
    });
  };

  const handleInsertPageBreak = () => {
    const textarea = bodyTextareaRef.current;
    const value = doc.bodyContent;
    const start = textarea ? textarea.selectionStart : value.length;
    const end = textarea ? textarea.selectionEnd : value.length;
    const before = value.slice(0, start);
    const after = value.slice(end);
    const prefixNewline = before.length > 0 && !before.endsWith('\n') ? '\n' : '';
    const suffixNewline = after.length > 0 && !after.startsWith('\n') ? '\n' : '\n';
    const insertion = `${prefixNewline}${PAGE_BREAK_MARKER}${suffixNewline}`;
    const nextValue = before + insertion + after;
    onChange((prev) => ({ ...prev, bodyContent: nextValue }));

    requestAnimationFrame(() => {
      if (textarea) {
        textarea.focus();
        const pos = before.length + insertion.length;
        textarea.setSelectionRange(pos, pos);
      }
    });
  };

  const handleAddExtraHeading = () => {
    const newId = `hd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    onChange((prev) => {
      const existing = prev.extraHeadings ?? [];
      const effectiveLayout = getEffectiveLayout(prev);
      const lastY =
        existing.length > 0
          ? existing[existing.length - 1].position.yPercent + 4.2
          : effectiveLayout.subjectHeading.yPercent + 3.4;

      const nextBlock: ExtraHeadingBlock = {
        id: newId,
        text: `Sub-Heading ${existing.length + 2}`,
        fontFamily: prev.typography.headingFontFamily || prev.typography.fontFamily,
        fontSizePt: prev.typography.headingFontSizePt || 12,
        align: prev.typography.headingAlign,
        underline: false,
        bold: prev.typography.headingBold ?? true,
        italic: prev.typography.headingItalic ?? false,
        color: getEffectiveColors(prev).subjectHeading,
        position: {
          xPercent: effectiveLayout.subjectHeading.xPercent,
          yPercent: Math.min(82, Math.round(lastY * 10) / 10),
          widthPercent: effectiveLayout.subjectHeading.widthPercent ?? 81,
        },
      };
      return {
        ...prev,
        extraHeadings: [...existing, nextBlock],
      };
    });
    onSelectTarget(`extra:${newId}`);
    requestAnimationFrame(() => {
      const el = extraHeadingRefs.current[newId];
      if (el) {
        el.focus();
        el.select();
      }
    });
  };

  const updateExtraHeading = (
    id: string,
    updater: (block: ExtraHeadingBlock) => ExtraHeadingBlock
  ) => {
    onChange((prev) => ({
      ...prev,
      extraHeadings: (prev.extraHeadings ?? []).map((h) => (h.id === id ? updater(h) : h)),
    }));
  };

  const removeExtraHeading = (id: string) => {
    onChange((prev) => ({
      ...prev,
      extraHeadings: (prev.extraHeadings ?? []).filter((h) => h.id !== id),
    }));
    if (activeTarget === `extra:${id}`) {
      onSelectTarget('subjectHeading');
    }
  };

  const cardRing = (target: FormatTarget) =>
    activeTarget === target
      ? 'border-[#0A5C94]/50 bg-blue-50/20 ring-1 ring-[#0A5C94]/20'
      : 'border-slate-200 bg-slate-50/60';

  const paragraphSpacingPt = doc.typography.paragraphSpacing ?? 0;

  return (
    <div className="space-y-5">
      {/* Section 1: Date & Reference */}
      <section aria-labelledby="section-date-ref" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 id="section-date-ref" className="font-display text-sm font-semibold text-slate-900">
            1. Date &amp; Reference
          </h2>
          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                showDate: true,
                dateIso: getTodayIsoDate(),
              }))
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-[#0A5C94] hover:underline cursor-pointer"
          >
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            Set Today
          </button>
        </div>

        {/* Letter Date */}
        <div
          onClick={() => onSelectTarget('date')}
          className={`space-y-2 rounded-lg border p-3 transition-colors ${cardRing('date')}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="letter-date" className="text-xs font-medium text-slate-700">
              Letter Date
            </label>
            <div className="flex items-center gap-2.5">
              <label
                className="inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer"
                title="Include 'Date:' label"
              >
                <input
                  type="checkbox"
                  checked={doc.showDatePrefix ?? true}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, showDatePrefix: e.target.checked }))
                  }
                  className="rounded border-slate-300 accent-[#0A5C94]"
                />
                Date:
              </label>
              <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={doc.showDate}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, showDate: e.target.checked }))
                  }
                  className="rounded border-slate-300 accent-[#0A5C94]"
                />
                Show
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              id="letter-date"
              type="date"
              value={doc.dateIso}
              disabled={!doc.showDate}
              onFocus={() => onSelectTarget('date')}
              onChange={(e) => onChange((prev) => ({ ...prev, dateIso: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 font-mono-tabular disabled:bg-slate-100 disabled:text-slate-400 focus:border-[#0A5C94] focus:outline-none focus:ring-2 focus:ring-[#0A5C94]/20"
            />
            <select
              id="date-format"
              aria-label="Date Format"
              value={doc.dateFormat}
              disabled={!doc.showDate}
              onFocus={() => onSelectTarget('date')}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  dateFormat: e.target.value as DateFormatStyle,
                }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:border-[#0A5C94] focus:outline-none focus:ring-2 focus:ring-[#0A5C94]/20"
            >
              <option value="dd-month-yyyy">30 November 2026</option>
              <option value="dd-mm-yyyy">30-11-2026</option>
              <option value="month-dd-yyyy">November 30, 2026</option>
              <option value="iso">2026-11-30</option>
            </select>
          </div>
        </div>

        {/* Reference Number */}
        <div
          onClick={() => onSelectTarget('refNumber')}
          className={`space-y-2 rounded-lg border p-3 transition-colors ${cardRing('refNumber')}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="ref-number" className="text-xs font-medium text-slate-700">
              Reference Number
            </label>
            <div className="flex items-center gap-2.5">
              <label
                className="inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer"
                title="Include 'Ref:' label"
              >
                <input
                  type="checkbox"
                  checked={doc.showRefPrefix ?? true}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, showRefPrefix: e.target.checked }))
                  }
                  className="rounded border-slate-300 accent-[#0A5C94]"
                />
                Ref:
              </label>
              <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={doc.showRefNumber}
                  onChange={(e) =>
                    onChange((prev) => ({ ...prev, showRefNumber: e.target.checked }))
                  }
                  className="rounded border-slate-300 accent-[#0A5C94]"
                />
                Show
              </label>
            </div>
          </div>

          <input
            id="ref-number"
            dir={doc.blockStyles?.refNumber?.direction ?? 'ltr'}
            type="text"
            value={doc.refNumber}
            disabled={!doc.showRefNumber}
            onFocus={() => onSelectTarget('refNumber')}
            placeholder="e.g., ZQ/CIR/2026/104"
            onChange={(e) => onChange((prev) => ({ ...prev, refNumber: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 font-mono-tabular disabled:bg-slate-100 disabled:text-slate-400 focus:border-[#0A5C94] focus:outline-none focus:ring-2 focus:ring-[#0A5C94]/20"
          />
        </div>
      </section>

      <hr className="border-slate-200" />

      {/* Section 2: Subject / Letter Heading */}
      <section aria-labelledby="section-subject-heading" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 id="section-subject-heading" className="font-display text-sm font-semibold text-slate-900">
            2. Subject / Letter Heading {extraHeadings.length > 0 ? '(1+)' : ''}
          </h2>
          <button
            type="button"
            onClick={handleAddExtraHeading}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#0A5C94] hover:underline cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Heading
          </button>
        </div>

        <div
          onClick={() => onSelectTarget('subjectHeading')}
          className={`rounded-lg border p-2.5 transition-colors ${cardRing('subjectHeading')}`}
        >
          <label htmlFor="subject-heading" className="sr-only">
            Subject / Letter Heading
          </label>
          <textarea
            id="subject-heading"
            ref={subjectTextareaRef}
            dir={doc.blockStyles?.subjectHeading?.direction ?? 'ltr'}
            rows={2}
            value={doc.subjectHeading}
            onFocus={() => onSelectTarget('subjectHeading')}
            placeholder="e.g., CIRCULAR: ANNUAL SPORTS DAY 2026"
            onKeyDown={(e) =>
              handleRichTextareaKeyDown(e, {
                currentValue: doc.subjectHeading,
                commitText: (nextVal) => onChange((prev) => ({ ...prev, subjectHeading: nextVal })),
                toggleBoldBlock: () =>
                  onChange((prev) => ({
                    ...prev,
                    typography: {
                      ...prev.typography,
                      headingBold: !(prev.typography.headingBold ?? true),
                    },
                  })),
                toggleItalicBlock: () =>
                  onChange((prev) => ({
                    ...prev,
                    typography: {
                      ...prev.typography,
                      headingItalic: !(prev.typography.headingItalic ?? false),
                    },
                  })),
              })
            }
            onChange={(e) => onChange((prev) => ({ ...prev, subjectHeading: e.target.value }))}
            className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-[#0A5C94] focus:outline-none focus:ring-2 focus:ring-[#0A5C94]/20"
          />
        </div>

        {/* Additional Subject / Letter Headings */}
        {extraHeadings.map((extra, index) => {
          const extraTarget: FormatTarget = `extra:${extra.id}`;
          return (
            <div
              key={extra.id}
              data-testid={`extra-heading-${index + 2}`}
              onClick={() => onSelectTarget(extraTarget)}
              className={`space-y-1.5 rounded-lg border p-2.5 transition-colors ${cardRing(extraTarget)}`}
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`extra-heading-input-${extra.id}`}
                  className="text-xs font-semibold text-slate-700"
                >
                  Subject / Letter Heading {index + 2}
                </label>
                <button
                  type="button"
                  aria-label={`Remove heading ${index + 2}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    removeExtraHeading(extra.id);
                  }}
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <textarea
                id={`extra-heading-input-${extra.id}`}
                ref={(el) => {
                  extraHeadingRefs.current[extra.id] = el;
                }}
                dir={extra.boxStyle?.direction ?? 'ltr'}
                rows={2}
                value={extra.text}
                onFocus={() => onSelectTarget(extraTarget)}
                onKeyDown={(e) =>
                  handleRichTextareaKeyDown(e, {
                    currentValue: extra.text,
                    commitText: (nextVal) =>
                      updateExtraHeading(extra.id, (h) => ({ ...h, text: nextVal })),
                    toggleBoldBlock: () =>
                      updateExtraHeading(extra.id, (h) => ({
                        ...h,
                        bold: !(h.bold ?? true),
                      })),
                    toggleItalicBlock: () =>
                      updateExtraHeading(extra.id, (h) => ({
                        ...h,
                        italic: !(h.italic ?? false),
                      })),
                  })
                }
                onChange={(e) =>
                  updateExtraHeading(extra.id, (h) => ({ ...h, text: e.target.value }))
                }
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-[#0A5C94] focus:outline-none focus:ring-2 focus:ring-[#0A5C94]/20"
              />
            </div>
          );
        })}
      </section>

      <hr className="border-slate-200" />

      {/* Section 3: Recipient & Heading */}
      <section aria-labelledby="section-heading" className="space-y-2.5">
        <h2 id="section-heading" className="font-display text-sm font-semibold text-slate-900">
          3. Recipient &amp; Heading
        </h2>

        <div
          onClick={() => onSelectTarget('recipient')}
          className={`space-y-1.5 rounded-lg border p-2.5 transition-colors ${cardRing('recipient')}`}
        >
          <label htmlFor="recipient-block" className="block text-xs font-medium text-slate-700">
            To / Recipient Address
          </label>
          <textarea
            id="recipient-block"
            ref={recipientTextareaRef}
            dir={doc.blockStyles?.recipient?.direction ?? 'ltr'}
            rows={3}
            value={doc.recipientBlock}
            onFocus={() => onSelectTarget('recipient')}
            placeholder={'To,\nAll Parents & Guardians,\nZeeQue Preschool Network'}
            onKeyDown={(e) =>
              handleRichTextareaKeyDown(e, {
                currentValue: doc.recipientBlock,
                commitText: (nextVal) => onChange((prev) => ({ ...prev, recipientBlock: nextVal })),
                toggleBoldBlock: () =>
                  onChange((prev) => ({
                    ...prev,
                    typography: {
                      ...prev.typography,
                      recipientBold: !(prev.typography.recipientBold ?? false),
                    },
                  })),
                toggleItalicBlock: () =>
                  onChange((prev) => ({
                    ...prev,
                    typography: {
                      ...prev.typography,
                      recipientItalic: !(prev.typography.recipientItalic ?? false),
                    },
                  })),
              })
            }
            onChange={(e) => onChange((prev) => ({ ...prev, recipientBlock: e.target.value }))}
            className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 leading-relaxed focus:border-[#0A5C94] focus:outline-none focus:ring-2 focus:ring-[#0A5C94]/20"
          />
        </div>
      </section>

      <hr className="border-slate-200" />

      {/* Section 4: Salutation (Optional) */}
      <section aria-labelledby="section-salutation" className="space-y-2.5">
        <h2 id="section-salutation" className="font-display text-sm font-semibold text-slate-900">
          4. Salutation (Optional)
        </h2>

        <div
          onClick={() => onSelectTarget('salutation')}
          className={`rounded-lg border p-2.5 transition-colors ${cardRing('salutation')}`}
        >
          <label htmlFor="salutation-input" className="sr-only">
            Salutation (Optional)
          </label>
          <input
            id="salutation-input"
            dir={
              doc.blockStyles?.salutation?.direction ??
              doc.blockStyles?.bodyContent?.direction ??
              'ltr'
            }
            type="text"
            value={doc.salutation}
            onFocus={() => onSelectTarget('salutation')}
            placeholder="e.g., Dear Parents,"
            onChange={(e) => onChange((prev) => ({ ...prev, salutation: e.target.value }))}
            className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0A5C94] focus:outline-none focus:ring-2 focus:ring-[#0A5C94]/20"
          />
        </div>
      </section>

      <hr className="border-slate-200" />

      {/* Section 5: Letter Content */}
      <section aria-labelledby="section-body" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="section-body" className="font-display text-sm font-semibold text-slate-900">
            5. Letter Content
          </h2>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500 font-mono-tabular">
              {countWords(doc.bodyContent)} words
            </span>
            <button
              type="button"
              onClick={openLinkEditor}
              title="Insert PDF hyperlink (Ctrl/Cmd+K)"
              aria-label="Insert hyperlink in body"
              aria-expanded={showLinkBar}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                showLinkBar
                  ? 'border-[#0A5C94] bg-blue-50 text-[#0A5C94]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Link2 className="h-3 w-3" aria-hidden="true" />
              Link
            </button>
            <button
              type="button"
              data-testid="composer-next-page-btn"
              onClick={handleInsertPageBreak}
              title="Start a new A4 page from cursor (Ctrl/Cmd+Enter)"
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#0A5C94] hover:bg-blue-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94]"
            >
              <FilePlus2 className="h-3 w-3" aria-hidden="true" />
              Next Page
            </button>
          </div>
        </div>

        {showLinkBar && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="insert-link-label"
                  className="mb-1 block text-[11px] font-medium text-slate-700"
                >
                  Link Text (Optional)
                </label>
                <input
                  id="insert-link-label"
                  type="text"
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (linkUrl.trim() && linkUrl.trim() !== 'https://') {
                        handleInsertLink();
                      } else {
                        document.getElementById('insert-link-url')?.focus();
                      }
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setShowLinkBar(false);
                      bodyTextareaRef.current?.focus();
                    }
                  }}
                  placeholder="e.g., Visit School Portal"
                  className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0A5C94] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="insert-link-url"
                  className="mb-1 block text-[11px] font-medium text-slate-700"
                >
                  Link URL
                </label>
                <input
                  id="insert-link-url"
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleInsertLink();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setShowLinkBar(false);
                      bodyTextareaRef.current?.focus();
                    }
                  }}
                  placeholder="https://www.zeque.in"
                  className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0A5C94] focus:outline-none"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLinkBar(false)}
                className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleInsertLink}
                className="rounded bg-[#0A5C94] px-3 py-1 text-xs font-semibold text-white hover:bg-[#084A78] cursor-pointer"
              >
                Insert Link
              </button>
            </div>
          </div>
        )}

        <div
          onClick={() => onSelectTarget('bodyContent')}
          className={`rounded-lg border p-2.5 transition-colors ${cardRing('bodyContent')}`}
        >
          <label htmlFor="body-content" className="sr-only">
            Letter body content
          </label>
          <textarea
            id="body-content"
            ref={bodyTextareaRef}
            dir={doc.blockStyles?.bodyContent?.direction ?? 'ltr'}
            rows={10}
            value={doc.bodyContent}
            onFocus={() => onSelectTarget('bodyContent')}
            placeholder="Write the body of your school letter here..."
            onKeyDown={(e) =>
              handleRichTextareaKeyDown(e, {
                currentValue: doc.bodyContent,
                commitText: (nextVal) => onChange((prev) => ({ ...prev, bodyContent: nextVal })),
                toggleBoldBlock: () =>
                  onChange((prev) => ({
                    ...prev,
                    typography: {
                      ...prev.typography,
                      bodyBold: !(prev.typography.bodyBold ?? false),
                    },
                  })),
                toggleItalicBlock: () =>
                  onChange((prev) => ({
                    ...prev,
                    typography: {
                      ...prev.typography,
                      bodyItalic: !(prev.typography.bodyItalic ?? false),
                    },
                  })),
                allowLink: true,
              })
            }
            onChange={(e) => onChange((prev) => ({ ...prev, bodyContent: e.target.value }))}
            className="w-full rounded-md border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 leading-relaxed focus:border-[#0A5C94] focus:outline-none focus:ring-2 focus:ring-[#0A5C94]/20"
          />
          <p className="mt-1.5 text-[11px] text-slate-500">
            Supports <span className="font-semibold">**bold**</span>,{' '}
            <span className="italic">*italic*</span>,{' '}
            <span className="underline">__underline__</span>,{' '}
            <span className="line-through">~~strike~~</span>, ~sub~, ^sup^ &amp; ==highlight==.
          </p>
        </div>
      </section>

      <hr className="border-slate-200" />

      {/* Section 6: Closing & Signatory Text */}
      <section aria-labelledby="section-signatory" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="section-signatory" className="font-display text-sm font-semibold text-slate-900">
            6. Closing &amp; Signatory Text
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  signature: {
                    ...prev.signature,
                    blockVisible: prev.signature.blockVisible === false,
                  },
                }))
              }
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                doc.signature.blockVisible !== false
                  ? 'border-blue-200 bg-blue-50 text-[#0A5C94]'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {doc.signature.blockVisible !== false ? 'Signature: Added' : '+ Add Signature'}
            </button>
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  seal: {
                    ...prev.seal,
                    enabled: !prev.seal.enabled,
                  },
                }))
              }
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                doc.seal.enabled
                  ? 'border-blue-200 bg-blue-50 text-[#0A5C94]'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {doc.seal.enabled ? 'Seal: Added' : '+ Add Seal'}
            </button>
          </div>
        </div>

        <div
          onClick={() => onSelectTarget('signature')}
          className={`space-y-3 rounded-lg border p-3 transition-colors ${cardRing('signature')}`}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="closing-phrase" className="mb-1 block text-xs font-medium text-slate-700">
                Closing Phrase
              </label>
              <input
                id="closing-phrase"
                onFocus={() => {
                  onSelectTarget('signature');
                  onChangeActiveSignatoryField('closingPhrase');
                }}
                dir={doc.blockStyles?.signature?.direction ?? 'ltr'}
                type="text"
                value={doc.signature.closingPhrase}
                placeholder="e.g., Warm regards,"
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    signature: { ...prev.signature, closingPhrase: e.target.value },
                  }))
                }
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0A5C94] focus:outline-none focus:ring-2 focus:ring-[#0A5C94]/20"
              />
            </div>

            <div>
              <label htmlFor="signatory-name" className="mb-1 block text-xs font-medium text-slate-700">
                Signatory Title / Name
              </label>
              <input
                id="signatory-name"
                onFocus={() => {
                  onSelectTarget('signature');
                  onChangeActiveSignatoryField('signatoryName');
                }}
                dir={doc.blockStyles?.signature?.direction ?? 'ltr'}
                type="text"
                value={doc.signature.signatoryName}
                placeholder="e.g., Principal"
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    signature: { ...prev.signature, signatoryName: e.target.value },
                  }))
                }
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0A5C94] focus:outline-none focus:ring-2 focus:ring-[#0A5C94]/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="signatory-role" className="mb-1 block text-xs font-medium text-slate-700">
              School / Department Subtext
            </label>
            <input
              id="signatory-role"
              onFocus={() => {
                onSelectTarget('signature');
                onChangeActiveSignatoryField('signatoryRole');
              }}
              dir={doc.blockStyles?.signature?.direction ?? 'ltr'}
              type="text"
              value={doc.signature.signatoryRole}
              placeholder="e.g., ZeeQue Preschool Network, Head Quarters"
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  signature: { ...prev.signature, signatoryRole: e.target.value },
                }))
              }
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0A5C94] focus:outline-none focus:ring-2 focus:ring-[#0A5C94]/20"
            />
          </div>

          <div className="space-y-2 border-t border-slate-200/80 pt-2">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="content-sig-width"
                className="text-xs font-medium text-slate-700 whitespace-nowrap"
              >
                Signature Size
              </label>
              <div className="flex flex-1 max-w-[210px] items-center gap-2">
                <input
                  id="content-sig-width"
                  type="range"
                  min={8}
                  max={75}
                  value={doc.signature.widthMm}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      signature: { ...prev.signature, widthMm: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-[#0A5C94]"
                />
                <span className="w-11 text-right text-xs text-slate-600 font-mono-tabular">
                  {doc.signature.widthMm}mm
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="content-seal-size"
                className="text-xs font-medium text-slate-700 whitespace-nowrap"
              >
                Seal Size
              </label>
              <div className="flex flex-1 max-w-[210px] items-center gap-2">
                <input
                  id="content-seal-size"
                  type="range"
                  min={10}
                  max={60}
                  value={doc.seal.sizeMm}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      seal: { ...prev.seal, sizeMm: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-[#0A5C94]"
                />
                <span className="w-11 text-right text-xs text-slate-600 font-mono-tabular">
                  {doc.seal.sizeMm}mm
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <hr className="border-slate-200" />

      {/* Section 7: Line & Paragraph Spacing */}
      <section aria-labelledby="section-spacing" data-testid="section-spacing" className="space-y-2.5">
        <h2 id="section-spacing" className="font-display text-sm font-semibold text-slate-900">
          7. Line &amp; Paragraph Spacing
        </h2>

        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="line-height-range"
              className="text-xs font-medium text-slate-700 whitespace-nowrap"
            >
              Line Spacing
            </label>
            <div className="flex flex-1 max-w-[230px] items-center gap-2.5">
              <input
                id="line-height-range"
                type="range"
                min={1.0}
                max={2.5}
                step={0.05}
                value={doc.typography.lineHeight}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    typography: { ...prev.typography, lineHeight: Number(e.target.value) },
                  }))
                }
                className="w-full accent-[#0A5C94]"
              />
              <span
                data-testid="line-spacing-value"
                className="w-11 text-right text-xs text-slate-700 font-mono-tabular"
              >
                {doc.typography.lineHeight.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="paragraph-spacing-range"
              className="text-xs font-medium text-slate-700 whitespace-nowrap"
            >
              Paragraph Spacing
            </label>
            <div className="flex flex-1 max-w-[230px] items-center gap-2.5">
              <input
                id="paragraph-spacing-range"
                type="range"
                min={0}
                max={24}
                step={1}
                value={paragraphSpacingPt}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    typography: {
                      ...prev.typography,
                      paragraphSpacing: Number(e.target.value),
                    },
                  }))
                }
                className="w-full accent-[#0A5C94]"
              />
              <span
                data-testid="paragraph-spacing-value"
                className="w-11 text-right text-xs text-slate-700 font-mono-tabular"
              >
                {paragraphSpacingPt}pt
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
