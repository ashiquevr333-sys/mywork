import { useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeftToLine,
  ArrowRightToLine,
  Magnet,
  MoveHorizontal,
} from 'lucide-react';
import type { LetterDocument, TextAlignment } from '../types/letter';
import { getEffectiveLayout, resizeBoxHorizontal } from '../utils/letterLayout';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  type HorizontalAlignMode,
  MAX_HORIZONTAL_MARGIN_MM,
  MAX_VERTICAL_MARGIN_MM,
  MIN_HORIZONTAL_MARGIN_MM,
  MIN_VERTICAL_MARGIN_MM,
  alignBlockHorizontalBox,
  applyTargetTextAlignment,
  getActiveBlockHorizontalBounds,
  getRulerTicks,
  getTargetDisplayLabel,
  getTargetTextAlignment,
  mmToPercentX,
  percentToMmX,
  roundToHalfMm,
  snapHorizontalPosition,
  updateMarginsFromRulerDrag,
} from '../utils/rulerLayout';

export interface ActiveRulerGuide {
  xMm?: number;
  yMm?: number;
  label: string;
}

interface RulerAlignmentQuickBarProps {
  doc: LetterDocument;
  selectedTarget: string | null;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  onChange: (updater: (prev: LetterDocument) => LetterDocument) => void;
}

export function RulerAlignmentQuickBar({
  doc,
  selectedTarget,
  snapEnabled,
  onToggleSnap,
  onChange,
}: RulerAlignmentQuickBarProps) {
  const effectiveTarget = selectedTarget || 'bodyContent';
  const targetLabel = getTargetDisplayLabel(effectiveTarget);
  const currentAlign = getTargetTextAlignment(doc, effectiveTarget);
  const bounds = getActiveBlockHorizontalBounds(doc, effectiveTarget);
  const blockXMm = percentToMmX(bounds.xPercent);
  const blockWidthMm = percentToMmX(bounds.widthPercent);

  const handleTextAlign = (align: TextAlignment) => {
    onChange((prev) => applyTargetTextAlignment(prev, effectiveTarget, align));
  };

  const handleBoxAlign = (mode: HorizontalAlignMode) => {
    onChange((prev) => {
      const currBounds = getActiveBlockHorizontalBounds(prev, effectiveTarget);
      if (effectiveTarget === 'signature') {
        const halfW = currBounds.widthPercent / 2;
        const leftEdgePct = mmToPercentX(prev.margins.leftMm);
        const rightEdgePct = mmToPercentX(A4_WIDTH_MM - prev.margins.rightMm);
        const nextCenter =
          mode === 'left'
            ? Math.max(8, leftEdgePct + halfW)
            : mode === 'right'
            ? Math.min(92, rightEdgePct - halfW)
            : 50;
        return {
          ...prev,
          signature: {
            ...prev.signature,
            xPercent: Math.round(nextCenter * 10) / 10,
          },
        };
      }
      if (effectiveTarget === 'seal') {
        const halfW = currBounds.widthPercent / 2;
        const leftEdgePct = mmToPercentX(prev.margins.leftMm);
        const rightEdgePct = mmToPercentX(A4_WIDTH_MM - prev.margins.rightMm);
        const nextCenter =
          mode === 'left'
            ? Math.max(8, leftEdgePct + halfW)
            : mode === 'right'
            ? Math.min(92, rightEdgePct - halfW)
            : 50;
        return {
          ...prev,
          seal: {
            ...prev.seal,
            xPercent: Math.round(nextCenter * 10) / 10,
          },
        };
      }

      const aligned = alignBlockHorizontalBox(currBounds.widthPercent, prev.margins, mode);

      if (effectiveTarget.startsWith('extra:')) {
        const id = effectiveTarget.slice(6);
        return {
          ...prev,
          extraHeadings: (prev.extraHeadings ?? []).map((h) =>
            h.id === id
              ? {
                  ...h,
                  position: {
                    ...h.position,
                    xPercent: aligned.xPercent,
                    widthPercent: aligned.widthPercent,
                  },
                }
              : h
          ),
        };
      }

      if (effectiveTarget.startsWith('bodyPage:')) {
        const pageIdx = Number(effectiveTarget.slice(9));
        const currLayout = getEffectiveLayout(prev);
        const existingPage = currLayout.bodyPages?.[pageIdx];
        const defaultY = (Math.max(8, prev.margins.topMm) / A4_HEIGHT_MM) * 100;
        return {
          ...prev,
          layout: {
            ...currLayout,
            bodyPages: {
              ...(currLayout.bodyPages ?? {}),
              [pageIdx]: {
                xPercent: aligned.xPercent,
                yPercent: existingPage?.yPercent ?? defaultY,
                widthPercent: aligned.widthPercent,
              },
            },
          },
        };
      }

      if (effectiveTarget === 'salutation') {
        const currLayout = getEffectiveLayout(prev);
        return {
          ...prev,
          layout: {
            ...currLayout,
            bodyContent: {
              ...currLayout.bodyContent,
              xPercent: aligned.xPercent,
              widthPercent: aligned.widthPercent,
            },
          },
        };
      }

      const layoutKey = effectiveTarget as
        | 'refNumber'
        | 'date'
        | 'recipient'
        | 'subjectHeading'
        | 'bodyContent';
      const currLayout = getEffectiveLayout(prev);
      const currBox = currLayout[layoutKey];
      return {
        ...prev,
        layout: {
          ...currLayout,
          [layoutKey]: {
            ...currBox,
            xPercent: aligned.xPercent,
            ...(currBounds.isBoxResizable ? { widthPercent: aligned.widthPercent } : {}),
          },
        },
      };
    });
  };

  const alignButtons: Array<{
    value: TextAlignment;
    label: string;
    Icon: typeof AlignLeft;
  }> = [
    { value: 'left', label: 'Align text left', Icon: AlignLeft },
    { value: 'center', label: 'Center text', Icon: AlignCenter },
    { value: 'right', label: 'Align text right', Icon: AlignRight },
    { value: 'justify', label: 'Justify text', Icon: AlignJustify },
  ];

  const boxButtons: Array<{
    mode: HorizontalAlignMode;
    label: string;
    shortLabel: string;
    Icon: typeof ArrowLeftToLine;
    disabled?: boolean;
  }> = [
    { mode: 'left', label: 'Snap block to left margin', shortLabel: 'Left', Icon: ArrowLeftToLine },
    { mode: 'center', label: 'Center block on page', shortLabel: 'Center', Icon: AlignCenterHorizontal },
    { mode: 'right', label: 'Snap block to right margin', shortLabel: 'Right', Icon: ArrowRightToLine },
    {
      mode: 'fill-margins',
      label: 'Fit block width to page margins',
      shortLabel: 'Fit',
      Icon: MoveHorizontal,
      disabled: !bounds.isBoxResizable,
    },
  ];

  return (
    <div
      data-testid="ruler-alignment-bar"
      className="no-print flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/95 px-3 py-1 text-[11px] overflow-x-auto"
    >
      <div className="flex items-center gap-2 shrink-0">
        <span
          data-testid="ruler-active-target"
          className="inline-flex items-center rounded border border-[#0A5C94]/25 bg-blue-50/80 px-2 py-0.5 text-[11px] font-semibold text-[#0A5C94] whitespace-nowrap"
        >
          {targetLabel}
        </span>

        {/* Text Alignment Group */}
        <div
          role="group"
          aria-label="Text alignment on scale"
          className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5"
        >
          {alignButtons.map(({ value, label, Icon }) => {
            const active = currentAlign === value;
            return (
              <button
                key={value}
                type="button"
                data-testid={`ruler-text-align-${value}`}
                aria-label={label}
                aria-pressed={active}
                title={label}
                onClick={() => handleTextAlign(value)}
                className={`rounded p-1 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0A5C94] text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            );
          })}
        </div>

        {/* Box Position / Snap Alignment Group */}
        <div
          role="group"
          aria-label="Block horizontal placement on sheet"
          className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5"
        >
          {boxButtons.map(({ mode, label, shortLabel, Icon, disabled }) => (
            <button
              key={mode}
              type="button"
              data-testid={`ruler-box-${mode}`}
              aria-label={label}
              title={label}
              disabled={disabled}
              onClick={() => handleBoxAlign(mode)}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-blue-50 hover:text-[#0A5C94] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <Icon className="h-3 w-3" aria-hidden="true" />
              <span className="hidden sm:inline">{shortLabel}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span
          data-testid="ruler-mm-readout"
          className="font-mono-tabular text-[11px] text-slate-600 whitespace-nowrap"
        >
          X {blockXMm} · W {blockWidthMm} mm
          <span className="hidden xl:inline text-slate-400">
            {' '}
            | Margins L{doc.margins.leftMm} R{doc.margins.rightMm} T{doc.margins.topMm}
          </span>
        </span>

        <button
          type="button"
          data-testid="ruler-snap-toggle"
          aria-pressed={snapEnabled}
          onClick={onToggleSnap}
          title={snapEnabled ? 'Magnetic alignment snap ON' : 'Magnetic alignment snap OFF'}
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
            snapEnabled
              ? 'border-[#0A5C94]/40 bg-blue-50 text-[#0A5C94]'
              : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100'
          }`}
        >
          <Magnet className="h-3 w-3" aria-hidden="true" />
          Snap {snapEnabled ? 'On' : 'Off'}
        </button>
      </div>
    </div>
  );
}

interface HorizontalRulerProps {
  doc: LetterDocument;
  widthPx: number;
  selectedTarget: string | null;
  snapEnabled: boolean;
  onChange: (updater: (prev: LetterDocument) => LetterDocument) => void;
  onGuideChange: (guide: ActiveRulerGuide | null) => void;
}

type HorizontalHandleDrag = 'left-margin' | 'right-margin' | 'block-left' | 'block-right' | null;

export function HorizontalRuler({
  doc,
  widthPx,
  selectedTarget,
  snapEnabled,
  onChange,
  onGuideChange,
}: HorizontalRulerProps) {
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const [dragHandle, setDragHandle] = useState<HorizontalHandleDrag>(null);
  const ticks = useMemo(() => getRulerTicks(A4_WIDTH_MM), []);
  const bounds = useMemo(
    () => getActiveBlockHorizontalBounds(doc, selectedTarget),
    [doc, selectedTarget]
  );

  const leftMarginPct = (doc.margins.leftMm / A4_WIDTH_MM) * 100;
  const rightMarginPct = ((A4_WIDTH_MM - doc.margins.rightMm) / A4_WIDTH_MM) * 100;
  const blockLeftPct = Math.max(0, Math.min(100, bounds.xPercent));
  const blockRightPct = Math.max(blockLeftPct + 2, Math.min(100, bounds.xPercent + bounds.widthPercent));

  const clientXToMm = (clientX: number): number => {
    const rect = rulerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    const raw = ((clientX - rect.left) / rect.width) * A4_WIDTH_MM;
    return Math.max(0, Math.min(A4_WIDTH_MM, roundToHalfMm(raw)));
  };

  const applyHorizontalHandleMove = (handle: NonNullable<HorizontalHandleDrag>, rawMm: number) => {
    if (handle === 'left-margin') {
      const nextMargins = updateMarginsFromRulerDrag(doc.margins, 'left', rawMm);
      onChange((prev) => ({ ...prev, margins: nextMargins }));
      onGuideChange({ xMm: nextMargins.leftMm, label: `Left Margin · ${nextMargins.leftMm} mm` });
      return;
    }

    if (handle === 'right-margin') {
      const nextMargins = updateMarginsFromRulerDrag(doc.margins, 'right', rawMm);
      const guideX = roundToHalfMm(A4_WIDTH_MM - nextMargins.rightMm);
      onChange((prev) => ({ ...prev, margins: nextMargins }));
      onGuideChange({ xMm: guideX, label: `Right Margin · ${nextMargins.rightMm} mm` });
      return;
    }

    const candidates = [doc.margins.leftMm, A4_WIDTH_MM / 2, A4_WIDTH_MM - doc.margins.rightMm];

    if (handle === 'block-left') {
      const currentW = percentToMmX(bounds.widthPercent);
      const snapped = snapEnabled
        ? snapHorizontalPosition(rawMm, bounds.isCenteredAsset ? 0 : currentW, candidates, 2.5, bounds.isCenteredAsset)
        : { xMm: rawMm, guideXMm: null };
      const clampedMm = Math.max(4, Math.min(A4_WIDTH_MM - 16, snapped.xMm));
      const nextXPct = mmToPercentX(clampedMm);

      onChange((prev) => {
        const t = bounds.targetKey;
        if (t === 'signature') {
          return { ...prev, signature: { ...prev.signature, xPercent: Math.max(8, Math.min(92, nextXPct + bounds.widthPercent / 2)) } };
        }
        if (t === 'seal') {
          return { ...prev, seal: { ...prev.seal, xPercent: Math.max(8, Math.min(92, nextXPct + bounds.widthPercent / 2)) } };
        }
        if (t.startsWith('extra:')) {
          const id = t.slice(6);
          return {
            ...prev,
            extraHeadings: (prev.extraHeadings ?? []).map((h) =>
              h.id === id ? { ...h, position: { ...h.position, xPercent: nextXPct } } : h
            ),
          };
        }
        if (t.startsWith('bodyPage:')) {
          const pageIdx = Number(t.slice(9));
          const currLayout = getEffectiveLayout(prev);
          const existingPage = currLayout.bodyPages?.[pageIdx];
          const defaultY = (Math.max(8, prev.margins.topMm) / A4_HEIGHT_MM) * 100;
          return {
            ...prev,
            layout: {
              ...currLayout,
              bodyPages: {
                ...(currLayout.bodyPages ?? {}),
                [pageIdx]: {
                  xPercent: nextXPct,
                  yPercent: existingPage?.yPercent ?? defaultY,
                  widthPercent: existingPage?.widthPercent ?? currLayout.bodyContent.widthPercent,
                },
              },
            },
          };
        }
        const layoutKey = t as 'refNumber' | 'date' | 'recipient' | 'subjectHeading' | 'bodyContent';
        const currLayout = getEffectiveLayout(prev);
        return {
          ...prev,
          layout: {
            ...currLayout,
            [layoutKey]: {
              ...currLayout[layoutKey],
              xPercent: nextXPct,
            },
          },
        };
      });

      onGuideChange({
        xMm: snapped.guideXMm ?? clampedMm,
        label: `X · ${clampedMm} mm`,
      });
      return;
    }

    if (handle === 'block-right' && bounds.isBoxResizable) {
      const snapped = snapEnabled
        ? snapHorizontalPosition(rawMm, 0, candidates, 2.5, true)
        : { xMm: rawMm, guideXMm: null };
      const pointerPct = mmToPercentX(snapped.xMm);

      onChange((prev) => {
        const t = bounds.targetKey;
        if (t.startsWith('extra:')) {
          const id = t.slice(6);
          return {
            ...prev,
            extraHeadings: (prev.extraHeadings ?? []).map((h) => {
              if (h.id !== id) return h;
              const resized = resizeBoxHorizontal(
                h.position.xPercent,
                h.position.widthPercent ?? 81,
                'right',
                pointerPct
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
        if (t.startsWith('bodyPage:')) {
          const pageIdx = Number(t.slice(9));
          const currLayout = getEffectiveLayout(prev);
          const existingPage = currLayout.bodyPages?.[pageIdx];
          const currX = existingPage?.xPercent ?? currLayout.bodyContent.xPercent;
          const currW = existingPage?.widthPercent ?? currLayout.bodyContent.widthPercent ?? 81;
          const currY =
            existingPage?.yPercent ?? (Math.max(8, prev.margins.topMm) / A4_HEIGHT_MM) * 100;
          const resized = resizeBoxHorizontal(currX, currW, 'right', pointerPct);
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
        const layoutKey = t as 'recipient' | 'subjectHeading' | 'bodyContent';
        const currLayout = getEffectiveLayout(prev);
        const currBox = currLayout[layoutKey];
        const resized = resizeBoxHorizontal(
          currBox.xPercent,
          currBox.widthPercent ?? 81,
          'right',
          pointerPct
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

      const rightMm = roundToHalfMm(snapped.xMm);
      const widthMm = Math.max(16, roundToHalfMm(rightMm - percentToMmX(bounds.xPercent)));
      onGuideChange({
        xMm: snapped.guideXMm ?? rightMm,
        label: `Width · ${widthMm} mm`,
      });
    }
  };

  const startHandleDrag = (
    handle: NonNullable<HorizontalHandleDrag>,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragHandle(handle);
    applyHorizontalHandleMove(handle, clientXToMm(e.clientX));
  };

  const moveHandleDrag = (
    handle: NonNullable<HorizontalHandleDrag>,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (dragHandle !== handle) return;
    applyHorizontalHandleMove(handle, clientXToMm(e.clientX));
  };

  const endHandleDrag = () => {
    if (!dragHandle) return;
    setDragHandle(null);
    onGuideChange(null);
  };

  const handleKeyAdjust = (
    handle: NonNullable<HorizontalHandleDrag>,
    e: React.KeyboardEvent<HTMLButtonElement>
  ) => {
    const stepMm = e.shiftKey ? 5 : 1;
    let delta = 0;
    if (e.key === 'ArrowLeft') delta = -stepMm;
    else if (e.key === 'ArrowRight') delta = stepMm;
    else return;

    e.preventDefault();
    e.stopPropagation();
    if (handle === 'left-margin') {
      applyHorizontalHandleMove('left-margin', doc.margins.leftMm + delta);
    } else if (handle === 'right-margin') {
      applyHorizontalHandleMove('right-margin', A4_WIDTH_MM - doc.margins.rightMm + delta);
    } else if (handle === 'block-left') {
      applyHorizontalHandleMove('block-left', percentToMmX(bounds.xPercent) + delta);
    } else if (handle === 'block-right') {
      applyHorizontalHandleMove(
        'block-right',
        percentToMmX(bounds.xPercent + bounds.widthPercent) + delta
      );
    }
    window.setTimeout(() => onGuideChange(null), 900);
  };

  return (
    <div
      ref={rulerRef}
      data-testid="horizontal-page-ruler"
      aria-label="Horizontal A4 millimeter ruler"
      onDoubleClick={(e) => {
        const mm = clientXToMm(e.clientX);
        applyHorizontalHandleMove('block-left', mm);
        window.setTimeout(() => onGuideChange(null), 650);
      }}
      style={{ width: widthPx, height: 26 }}
      className="no-print relative shrink-0 select-none overflow-visible rounded-t border border-slate-300 bg-white shadow-2xs"
    >
      {/* Margin Shade Zones */}
      <div
        aria-hidden="true"
        style={{ width: `${leftMarginPct}%` }}
        className="pointer-events-none absolute inset-y-0 left-0 bg-slate-200/80"
      />
      <div
        aria-hidden="true"
        style={{ left: `${rightMarginPct}%`, right: 0 }}
        className="pointer-events-none absolute inset-y-0 bg-slate-200/80"
      />

      {/* Tick Marks & Centimeter Numbers */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {ticks.map((tick) => {
          const leftPct = (tick.mm / A4_WIDTH_MM) * 100;
          const isMajor = tick.kind === 'major';
          const isMedium = tick.kind === 'medium';
          return (
            <div
              key={tick.mm}
              style={{ left: `${leftPct}%` }}
              className="absolute bottom-0 top-0"
            >
              <div
                className={`w-px bg-slate-400/80 ${
                  isMajor ? 'mt-[14px] h-[12px] bg-slate-500' : isMedium ? 'mt-[18px] h-[8px]' : 'mt-[21px] h-[5px] bg-slate-300'
                }`}
              />
              {isMajor && tick.mm > 0 && tick.mm < A4_WIDTH_MM && (
                <span className="absolute top-[2px] -translate-x-1/2 font-mono-tabular text-[9px] font-medium leading-none text-slate-600">
                  {tick.label}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Left Margin Handle */}
      <button
        type="button"
        role="slider"
        data-testid="ruler-handle-left-margin"
        aria-label={`Left margin: ${doc.margins.leftMm} millimeters`}
        aria-valuemin={MIN_HORIZONTAL_MARGIN_MM}
        aria-valuemax={MAX_HORIZONTAL_MARGIN_MM}
        aria-valuenow={doc.margins.leftMm}
        title={`Left margin (${doc.margins.leftMm} mm) — drag to adjust`}
        onPointerDown={(e) => startHandleDrag('left-margin', e)}
        onPointerMove={(e) => moveHandleDrag('left-margin', e)}
        onPointerUp={endHandleDrag}
        onPointerCancel={endHandleDrag}
        onKeyDown={(e) => handleKeyAdjust('left-margin', e)}
        style={{ left: `${leftMarginPct}%` }}
        className="absolute -top-0.5 z-20 -translate-x-1/2 cursor-ew-resize p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94]"
      >
        <span className="block h-0 w-0 border-x-[5px] border-t-[7px] border-x-transparent border-t-[#0A5C94]" />
      </button>

      {/* Right Margin Handle */}
      <button
        type="button"
        role="slider"
        data-testid="ruler-handle-right-margin"
        aria-label={`Right margin: ${doc.margins.rightMm} millimeters`}
        aria-valuemin={MIN_HORIZONTAL_MARGIN_MM}
        aria-valuemax={MAX_HORIZONTAL_MARGIN_MM}
        aria-valuenow={doc.margins.rightMm}
        title={`Right margin (${doc.margins.rightMm} mm) — drag to adjust`}
        onPointerDown={(e) => startHandleDrag('right-margin', e)}
        onPointerMove={(e) => moveHandleDrag('right-margin', e)}
        onPointerUp={endHandleDrag}
        onPointerCancel={endHandleDrag}
        onKeyDown={(e) => handleKeyAdjust('right-margin', e)}
        style={{ left: `${rightMarginPct}%` }}
        className="absolute -top-0.5 z-20 -translate-x-1/2 cursor-ew-resize p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94]"
      >
        <span className="block h-0 w-0 border-x-[5px] border-t-[7px] border-x-transparent border-t-[#0A5C94]" />
      </button>

      {/* Active Block Left Edge Marker */}
      <button
        type="button"
        role="slider"
        data-testid="ruler-handle-block-left"
        aria-label={`Selected block left position: ${percentToMmX(bounds.xPercent)} millimeters`}
        aria-valuemin={4}
        aria-valuemax={194}
        aria-valuenow={percentToMmX(bounds.xPercent)}
        title={`Move ${getTargetDisplayLabel(bounds.targetKey)} left (${percentToMmX(bounds.xPercent)} mm)`}
        onPointerDown={(e) => startHandleDrag('block-left', e)}
        onPointerMove={(e) => moveHandleDrag('block-left', e)}
        onPointerUp={endHandleDrag}
        onPointerCancel={endHandleDrag}
        onKeyDown={(e) => handleKeyAdjust('block-left', e)}
        style={{ left: `${blockLeftPct}%` }}
        className="absolute -bottom-0.5 z-30 -translate-x-1/2 cursor-ew-resize p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
      >
        <span className="block h-0 w-0 border-x-[5px] border-b-[7px] border-x-transparent border-b-amber-600" />
      </button>

      {/* Active Block Right Edge Marker (when box is resizable) */}
      {bounds.isBoxResizable && (
        <button
          type="button"
          role="slider"
          data-testid="ruler-handle-block-right"
          aria-label={`Selected block right edge: ${percentToMmX(bounds.xPercent + bounds.widthPercent)} millimeters`}
          aria-valuemin={20}
          aria-valuemax={206}
          aria-valuenow={percentToMmX(bounds.xPercent + bounds.widthPercent)}
          title={`Resize ${getTargetDisplayLabel(bounds.targetKey)} right edge (${percentToMmX(
            bounds.xPercent + bounds.widthPercent
          )} mm)`}
          onPointerDown={(e) => startHandleDrag('block-right', e)}
          onPointerMove={(e) => moveHandleDrag('block-right', e)}
          onPointerUp={endHandleDrag}
          onPointerCancel={endHandleDrag}
          onKeyDown={(e) => handleKeyAdjust('block-right', e)}
          style={{ left: `${blockRightPct}%` }}
          className="absolute -bottom-0.5 z-30 -translate-x-1/2 cursor-ew-resize p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
        >
          <span className="block h-0 w-0 border-x-[5px] border-b-[7px] border-x-transparent border-b-amber-600" />
        </button>
      )}
    </div>
  );
}

interface VerticalRulerProps {
  doc: LetterDocument;
  heightPx: number;
  onChange: (updater: (prev: LetterDocument) => LetterDocument) => void;
  onGuideChange: (guide: ActiveRulerGuide | null) => void;
}

type VerticalHandleDrag = 'top-margin' | 'bottom-margin' | null;

export function VerticalRuler({
  doc,
  heightPx,
  onChange,
  onGuideChange,
}: VerticalRulerProps) {
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const [dragHandle, setDragHandle] = useState<VerticalHandleDrag>(null);
  const ticks = useMemo(() => getRulerTicks(A4_HEIGHT_MM), []);

  const topMarginPct = (doc.margins.topMm / A4_HEIGHT_MM) * 100;
  const bottomMarginPct = ((A4_HEIGHT_MM - doc.margins.bottomMm) / A4_HEIGHT_MM) * 100;

  const clientYToMm = (clientY: number): number => {
    const rect = rulerRef.current?.getBoundingClientRect();
    if (!rect || rect.height <= 0) return 0;
    const raw = ((clientY - rect.top) / rect.height) * A4_HEIGHT_MM;
    return Math.max(0, Math.min(A4_HEIGHT_MM, roundToHalfMm(raw)));
  };

  const applyVerticalHandleMove = (handle: NonNullable<VerticalHandleDrag>, rawMm: number) => {
    if (handle === 'top-margin') {
      const nextMargins = updateMarginsFromRulerDrag(doc.margins, 'top', rawMm);
      onChange((prev) => ({ ...prev, margins: nextMargins }));
      onGuideChange({ yMm: nextMargins.topMm, label: `Top Margin · ${nextMargins.topMm} mm` });
      return;
    }

    const nextMargins = updateMarginsFromRulerDrag(doc.margins, 'bottom', rawMm);
    const guideY = roundToHalfMm(A4_HEIGHT_MM - nextMargins.bottomMm);
    onChange((prev) => ({ ...prev, margins: nextMargins }));
    onGuideChange({ yMm: guideY, label: `Bottom Margin · ${nextMargins.bottomMm} mm` });
  };

  const startHandleDrag = (
    handle: NonNullable<VerticalHandleDrag>,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragHandle(handle);
    applyVerticalHandleMove(handle, clientYToMm(e.clientY));
  };

  const moveHandleDrag = (
    handle: NonNullable<VerticalHandleDrag>,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (dragHandle !== handle) return;
    applyVerticalHandleMove(handle, clientYToMm(e.clientY));
  };

  const endHandleDrag = () => {
    if (!dragHandle) return;
    setDragHandle(null);
    onGuideChange(null);
  };

  const handleKeyAdjust = (
    handle: NonNullable<VerticalHandleDrag>,
    e: React.KeyboardEvent<HTMLButtonElement>
  ) => {
    const stepMm = e.shiftKey ? 5 : 1;
    let delta = 0;
    if (e.key === 'ArrowUp') delta = -stepMm;
    else if (e.key === 'ArrowDown') delta = stepMm;
    else return;

    e.preventDefault();
    e.stopPropagation();
    if (handle === 'top-margin') {
      applyVerticalHandleMove('top-margin', doc.margins.topMm + delta);
    } else {
      applyVerticalHandleMove('bottom-margin', A4_HEIGHT_MM - doc.margins.bottomMm + delta);
    }
    window.setTimeout(() => onGuideChange(null), 900);
  };

  return (
    <div
      ref={rulerRef}
      data-testid="vertical-page-ruler"
      aria-label="Vertical A4 millimeter ruler"
      style={{ width: 24, height: heightPx }}
      className="no-print relative shrink-0 select-none overflow-visible rounded-l border border-slate-300 bg-white shadow-2xs"
    >
      {/* Top & Bottom Margin Shaded Zones */}
      <div
        aria-hidden="true"
        style={{ height: `${topMarginPct}%` }}
        className="pointer-events-none absolute inset-x-0 top-0 bg-slate-200/80"
      />
      <div
        aria-hidden="true"
        style={{ top: `${bottomMarginPct}%`, bottom: 0 }}
        className="pointer-events-none absolute inset-x-0 bg-slate-200/80"
      />

      {/* Tick Marks & Centimeter Numbers */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {ticks.map((tick) => {
          const topPct = (tick.mm / A4_HEIGHT_MM) * 100;
          const isMajor = tick.kind === 'major';
          const isMedium = tick.kind === 'medium';
          return (
            <div
              key={tick.mm}
              style={{ top: `${topPct}%` }}
              className="absolute left-0 right-0"
            >
              <div
                className={`h-px bg-slate-400/80 ${
                  isMajor ? 'ml-[13px] w-[11px] bg-slate-500' : isMedium ? 'ml-[16px] w-[8px]' : 'ml-[19px] w-[5px] bg-slate-300'
                }`}
              />
              {isMajor && tick.mm > 0 && tick.mm < A4_HEIGHT_MM && (
                <span className="absolute left-[2px] -translate-y-1/2 font-mono-tabular text-[8px] font-medium leading-none text-slate-600">
                  {tick.label}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Top Margin Handle */}
      <button
        type="button"
        role="slider"
        data-testid="ruler-handle-top-margin"
        aria-label={`Top margin: ${doc.margins.topMm} millimeters`}
        aria-valuemin={MIN_VERTICAL_MARGIN_MM}
        aria-valuemax={MAX_VERTICAL_MARGIN_MM}
        aria-valuenow={doc.margins.topMm}
        title={`Top margin (${doc.margins.topMm} mm) — drag to adjust`}
        onPointerDown={(e) => startHandleDrag('top-margin', e)}
        onPointerMove={(e) => moveHandleDrag('top-margin', e)}
        onPointerUp={endHandleDrag}
        onPointerCancel={endHandleDrag}
        onKeyDown={(e) => handleKeyAdjust('top-margin', e)}
        style={{ top: `${topMarginPct}%` }}
        className="absolute -right-0.5 z-20 -translate-y-1/2 cursor-ns-resize p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94]"
      >
        <span className="block h-0 w-0 border-y-[5px] border-r-[7px] border-y-transparent border-r-[#0A5C94]" />
      </button>

      {/* Bottom Margin Handle */}
      <button
        type="button"
        role="slider"
        data-testid="ruler-handle-bottom-margin"
        aria-label={`Bottom margin: ${doc.margins.bottomMm} millimeters`}
        aria-valuemin={MIN_VERTICAL_MARGIN_MM}
        aria-valuemax={MAX_VERTICAL_MARGIN_MM}
        aria-valuenow={doc.margins.bottomMm}
        title={`Bottom margin (${doc.margins.bottomMm} mm) — drag to adjust`}
        onPointerDown={(e) => startHandleDrag('bottom-margin', e)}
        onPointerMove={(e) => moveHandleDrag('bottom-margin', e)}
        onPointerUp={endHandleDrag}
        onPointerCancel={endHandleDrag}
        onKeyDown={(e) => handleKeyAdjust('bottom-margin', e)}
        style={{ top: `${bottomMarginPct}%` }}
        className="absolute -right-0.5 z-20 -translate-y-1/2 cursor-ns-resize p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94]"
      >
        <span className="block h-0 w-0 border-y-[5px] border-r-[7px] border-y-transparent border-r-[#0A5C94]" />
      </button>
    </div>
  );
}
