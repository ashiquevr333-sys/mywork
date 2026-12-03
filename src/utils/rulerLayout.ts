import type {
  LetterDocument,
  PageMargins,
  TextAlignment,
} from '../types/letter';
import { getEffectiveLayout } from './letterLayout';

export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;

export const MIN_HORIZONTAL_MARGIN_MM = 6;
export const MAX_HORIZONTAL_MARGIN_MM = 70;
export const MIN_PRINTABLE_WIDTH_MM = 60;

export const MIN_VERTICAL_MARGIN_MM = 8;
export const MAX_VERTICAL_MARGIN_MM = 120;
export const MIN_PRINTABLE_HEIGHT_MM = 70;

export type HorizontalAlignMode = 'left' | 'center' | 'right' | 'fill-margins';
export type MarginHandleEdge = 'left' | 'right' | 'top' | 'bottom';

export interface RulerTick {
  mm: number;
  kind: 'major' | 'medium' | 'minor';
  label?: string;
}

export function roundToHalfMm(mm: number): number {
  if (!Number.isFinite(mm)) return 0;
  return Math.round(mm * 2) / 2;
}

export function roundPct1(pct: number): number {
  if (!Number.isFinite(pct)) return 0;
  return Math.round(pct * 10) / 10;
}

export function mmToPercentX(mm: number): number {
  return roundPct1((mm / A4_WIDTH_MM) * 100);
}

export function percentToMmX(pct: number): number {
  return roundToHalfMm((pct / 100) * A4_WIDTH_MM);
}

export function mmToPercentY(mm: number): number {
  return roundPct1((mm / A4_HEIGHT_MM) * 100);
}

export function percentToMmY(pct: number): number {
  return roundToHalfMm((pct / 100) * A4_HEIGHT_MM);
}

export function clampPageMargins(margins: PageMargins): PageMargins {
  let leftMm = Math.min(
    MAX_HORIZONTAL_MARGIN_MM,
    Math.max(MIN_HORIZONTAL_MARGIN_MM, roundToHalfMm(margins.leftMm))
  );
  let rightMm = Math.min(
    MAX_HORIZONTAL_MARGIN_MM,
    Math.max(MIN_HORIZONTAL_MARGIN_MM, roundToHalfMm(margins.rightMm))
  );

  if (A4_WIDTH_MM - leftMm - rightMm < MIN_PRINTABLE_WIDTH_MM) {
    const excess = MIN_PRINTABLE_WIDTH_MM - (A4_WIDTH_MM - leftMm - rightMm);
    leftMm = Math.max(MIN_HORIZONTAL_MARGIN_MM, roundToHalfMm(leftMm - excess / 2));
    rightMm = Math.max(
      MIN_HORIZONTAL_MARGIN_MM,
      roundToHalfMm(A4_WIDTH_MM - MIN_PRINTABLE_WIDTH_MM - leftMm)
    );
  }

  let topMm = Math.min(
    MAX_VERTICAL_MARGIN_MM,
    Math.max(MIN_VERTICAL_MARGIN_MM, roundToHalfMm(margins.topMm))
  );
  let bottomMm = Math.min(
    MAX_VERTICAL_MARGIN_MM,
    Math.max(MIN_VERTICAL_MARGIN_MM, roundToHalfMm(margins.bottomMm))
  );

  if (A4_HEIGHT_MM - topMm - bottomMm < MIN_PRINTABLE_HEIGHT_MM) {
    const excess = MIN_PRINTABLE_HEIGHT_MM - (A4_HEIGHT_MM - topMm - bottomMm);
    topMm = Math.max(MIN_VERTICAL_MARGIN_MM, roundToHalfMm(topMm - excess / 2));
    bottomMm = Math.max(
      MIN_VERTICAL_MARGIN_MM,
      roundToHalfMm(A4_HEIGHT_MM - MIN_PRINTABLE_HEIGHT_MM - topMm)
    );
  }

  return { topMm, bottomMm, leftMm, rightMm };
}

export function updateMarginsFromRulerDrag(
  margins: PageMargins,
  handle: MarginHandleEdge,
  positionMm: number
): PageMargins {
  const safe = clampPageMargins(margins);
  const pos = roundToHalfMm(positionMm);

  if (handle === 'left') {
    const maxLeft = Math.min(
      MAX_HORIZONTAL_MARGIN_MM,
      A4_WIDTH_MM - safe.rightMm - MIN_PRINTABLE_WIDTH_MM
    );
    return {
      ...safe,
      leftMm: Math.max(MIN_HORIZONTAL_MARGIN_MM, Math.min(maxLeft, pos)),
    };
  }

  if (handle === 'right') {
    const rightMarginMm = roundToHalfMm(A4_WIDTH_MM - pos);
    const maxRight = Math.min(
      MAX_HORIZONTAL_MARGIN_MM,
      A4_WIDTH_MM - safe.leftMm - MIN_PRINTABLE_WIDTH_MM
    );
    return {
      ...safe,
      rightMm: Math.max(MIN_HORIZONTAL_MARGIN_MM, Math.min(maxRight, rightMarginMm)),
    };
  }

  if (handle === 'top') {
    const maxTop = Math.min(
      MAX_VERTICAL_MARGIN_MM,
      A4_HEIGHT_MM - safe.bottomMm - MIN_PRINTABLE_HEIGHT_MM
    );
    return {
      ...safe,
      topMm: Math.max(MIN_VERTICAL_MARGIN_MM, Math.min(maxTop, pos)),
    };
  }

  const bottomMarginMm = roundToHalfMm(A4_HEIGHT_MM - pos);
  const maxBottom = Math.min(
    MAX_VERTICAL_MARGIN_MM,
    A4_HEIGHT_MM - safe.topMm - MIN_PRINTABLE_HEIGHT_MM
  );
  return {
    ...safe,
    bottomMm: Math.max(MIN_VERTICAL_MARGIN_MM, Math.min(maxBottom, bottomMarginMm)),
  };
}

export function snapHorizontalPosition(
  xMm: number,
  widthMm: number,
  candidatesMm: number[],
  toleranceMm = 2.5,
  centeredAnchor = false
): { xMm: number; guideXMm: number | null } {
  let bestDist = toleranceMm + 0.0001;
  let snappedX = roundToHalfMm(xMm);
  let guideXMm: number | null = null;

  for (const candidate of candidatesMm) {
    if (!Number.isFinite(candidate)) continue;
    if (centeredAnchor) {
      const distCenter = Math.abs(xMm - candidate);
      if (distCenter <= toleranceMm && distCenter < bestDist) {
        bestDist = distCenter;
        snappedX = roundToHalfMm(candidate);
        guideXMm = roundToHalfMm(candidate);
      }
      continue;
    }

    const leftDist = Math.abs(xMm - candidate);
    if (leftDist <= toleranceMm && leftDist < bestDist) {
      bestDist = leftDist;
      snappedX = roundToHalfMm(candidate);
      guideXMm = roundToHalfMm(candidate);
    }

    if (widthMm > 0) {
      const centerMm = xMm + widthMm / 2;
      const centerDist = Math.abs(centerMm - candidate);
      if (centerDist <= toleranceMm && centerDist < bestDist) {
        bestDist = centerDist;
        snappedX = roundToHalfMm(candidate - widthMm / 2);
        guideXMm = roundToHalfMm(candidate);
      }

      const rightMm = xMm + widthMm;
      const rightDist = Math.abs(rightMm - candidate);
      if (rightDist <= toleranceMm && rightDist < bestDist) {
        bestDist = rightDist;
        snappedX = roundToHalfMm(candidate - widthMm);
        guideXMm = roundToHalfMm(candidate);
      }
    }
  }

  return { xMm: snappedX, guideXMm };
}

export function snapVerticalPosition(
  yMm: number,
  candidatesMm: number[],
  toleranceMm = 2.5
): { yMm: number; guideYMm: number | null } {
  let bestDist = toleranceMm + 0.0001;
  let snappedY = roundToHalfMm(yMm);
  let guideYMm: number | null = null;

  for (const candidate of candidatesMm) {
    if (!Number.isFinite(candidate)) continue;
    const dist = Math.abs(yMm - candidate);
    if (dist <= toleranceMm && dist < bestDist) {
      bestDist = dist;
      snappedY = roundToHalfMm(candidate);
      guideYMm = roundToHalfMm(candidate);
    }
  }

  return { yMm: snappedY, guideYMm };
}

export function alignBlockHorizontalBox(
  currentWidthPercent: number | undefined,
  margins: PageMargins,
  mode: HorizontalAlignMode
): { xPercent: number; widthPercent: number } {
  const safeMargins = clampPageMargins(margins);
  const marginLeftPct = mmToPercentX(safeMargins.leftMm);
  const printableWidthPct = Math.max(
    12,
    mmToPercentX(A4_WIDTH_MM - safeMargins.leftMm - safeMargins.rightMm)
  );
  const widthPct = Math.min(96, Math.max(8, roundPct1(currentWidthPercent ?? printableWidthPct)));

  if (mode === 'fill-margins') {
    return {
      xPercent: marginLeftPct,
      widthPercent: printableWidthPct,
    };
  }

  if (mode === 'left') {
    return {
      xPercent: marginLeftPct,
      widthPercent: widthPct,
    };
  }

  if (mode === 'center') {
    return {
      xPercent: roundPct1(Math.max(2, Math.min(98 - widthPct, (100 - widthPct) / 2))),
      widthPercent: widthPct,
    };
  }

  // right
  const rightEdgePct = mmToPercentX(A4_WIDTH_MM - safeMargins.rightMm);
  return {
    xPercent: roundPct1(Math.max(2, Math.min(98 - widthPct, rightEdgePct - widthPct))),
    widthPercent: widthPct,
  };
}

export function getRulerTicks(lengthMm: number): RulerTick[] {
  const ticks: RulerTick[] = [];
  for (let mm = 0; mm <= lengthMm; mm += 1) {
    if (mm % 10 === 0) {
      ticks.push({
        mm,
        kind: 'major',
        label: String(mm / 10),
      });
    } else if (mm % 5 === 0) {
      ticks.push({ mm, kind: 'medium' });
    } else if (mm % 2 === 0) {
      ticks.push({ mm, kind: 'minor' });
    }
  }
  return ticks;
}

export function getTargetDisplayLabel(target: string | null): string {
  if (!target) return 'Letter Content';
  if (target === 'refNumber') return 'Reference No.';
  if (target === 'date') return 'Date';
  if (target === 'recipient') return 'Recipient';
  if (target === 'subjectHeading') return 'Subject Heading';
  if (target === 'salutation') return 'Salutation';
  if (target === 'bodyContent') return 'Letter Content';
  if (target.startsWith('bodyPage:')) {
    const idx = Number(target.slice(9));
    return `Content · Page ${Number.isFinite(idx) ? idx + 1 : 2}`;
  }
  if (target === 'signature') return 'Signature';
  if (target === 'seal') return 'School Seal';
  if (target.startsWith('extra:')) return 'Extra Heading';
  return 'Letter Content';
}

export function getTargetTextAlignment(doc: LetterDocument, target: string | null): TextAlignment {
  const resolved = target || 'bodyContent';
  if (resolved === 'date') return doc.typography.dateAlign ?? 'left';
  if (resolved === 'refNumber') return doc.typography.refAlign ?? 'left';
  if (resolved === 'recipient') return doc.typography.recipientAlign ?? 'left';
  if (resolved === 'subjectHeading') return doc.typography.headingAlign;
  if (resolved === 'salutation') return doc.typography.salutationAlign ?? doc.typography.bodyAlign;
  if (resolved === 'signature') return doc.typography.signatoryAlign ?? 'center';
  if (resolved.startsWith('extra:')) {
    const id = resolved.slice(6);
    const found = (doc.extraHeadings ?? []).find((h) => h.id === id);
    return found?.align ?? doc.typography.headingAlign;
  }
  return doc.typography.bodyAlign;
}

export function applyTargetTextAlignment(
  doc: LetterDocument,
  target: string | null,
  align: TextAlignment
): LetterDocument {
  const resolved = target || 'bodyContent';
  if (resolved === 'date') {
    return { ...doc, typography: { ...doc.typography, dateAlign: align } };
  }
  if (resolved === 'refNumber') {
    return { ...doc, typography: { ...doc.typography, refAlign: align } };
  }
  if (resolved === 'recipient') {
    return { ...doc, typography: { ...doc.typography, recipientAlign: align } };
  }
  if (resolved === 'subjectHeading') {
    return { ...doc, typography: { ...doc.typography, headingAlign: align } };
  }
  if (resolved === 'salutation') {
    return { ...doc, typography: { ...doc.typography, salutationAlign: align } };
  }
  if (resolved === 'signature') {
    return { ...doc, typography: { ...doc.typography, signatoryAlign: align } };
  }
  if (resolved.startsWith('extra:')) {
    const id = resolved.slice(6);
    return {
      ...doc,
      extraHeadings: (doc.extraHeadings ?? []).map((h) =>
        h.id === id ? { ...h, align } : h
      ),
    };
  }
  return { ...doc, typography: { ...doc.typography, bodyAlign: align } };
}

export function getActiveBlockHorizontalBounds(
  doc: LetterDocument,
  target: string | null
): {
  targetKey: string;
  xPercent: number;
  widthPercent: number;
  isBoxResizable: boolean;
  isCenteredAsset: boolean;
} {
  const layout = getEffectiveLayout(doc);
  const printableW = mmToPercentX(A4_WIDTH_MM - doc.margins.leftMm - doc.margins.rightMm);
  const resolved = target || 'bodyContent';

  if (resolved === 'signature') {
    const wPct = mmToPercentX(Math.max(28, doc.signature.widthMm));
    return {
      targetKey: 'signature',
      xPercent: roundPct1(doc.signature.xPercent - wPct / 2),
      widthPercent: wPct,
      isBoxResizable: false,
      isCenteredAsset: true,
    };
  }
  if (resolved === 'seal') {
    const wPct = mmToPercentX(doc.seal.sizeMm);
    return {
      targetKey: 'seal',
      xPercent: roundPct1(doc.seal.xPercent - wPct / 2),
      widthPercent: wPct,
      isBoxResizable: false,
      isCenteredAsset: true,
    };
  }
  if (resolved === 'refNumber') {
    return {
      targetKey: 'refNumber',
      xPercent: layout.refNumber.xPercent,
      widthPercent: layout.refNumber.widthPercent ?? 32,
      isBoxResizable: false,
      isCenteredAsset: false,
    };
  }
  if (resolved === 'date') {
    return {
      targetKey: 'date',
      xPercent: layout.date.xPercent,
      widthPercent: layout.date.widthPercent ?? 26,
      isBoxResizable: false,
      isCenteredAsset: false,
    };
  }
  if (resolved === 'recipient') {
    return {
      targetKey: 'recipient',
      xPercent: layout.recipient.xPercent,
      widthPercent: layout.recipient.widthPercent ?? printableW,
      isBoxResizable: true,
      isCenteredAsset: false,
    };
  }
  if (resolved === 'subjectHeading') {
    return {
      targetKey: 'subjectHeading',
      xPercent: layout.subjectHeading.xPercent,
      widthPercent: layout.subjectHeading.widthPercent ?? printableW,
      isBoxResizable: true,
      isCenteredAsset: false,
    };
  }
  if (resolved.startsWith('extra:')) {
    const id = resolved.slice(6);
    const found = (doc.extraHeadings ?? []).find((h) => h.id === id);
    if (found) {
      return {
        targetKey: resolved,
        xPercent: found.position.xPercent,
        widthPercent: found.position.widthPercent ?? printableW,
        isBoxResizable: true,
        isCenteredAsset: false,
      };
    }
  }
  if (resolved.startsWith('bodyPage:')) {
    const pageIdx = Number(resolved.slice(9));
    const pagePos = layout.bodyPages?.[pageIdx];
    return {
      targetKey: resolved,
      xPercent: pagePos?.xPercent ?? layout.bodyContent.xPercent,
      widthPercent: pagePos?.widthPercent ?? layout.bodyContent.widthPercent ?? printableW,
      isBoxResizable: true,
      isCenteredAsset: false,
    };
  }

  return {
    targetKey: 'bodyContent',
    xPercent: layout.bodyContent.xPercent,
    widthPercent: layout.bodyContent.widthPercent ?? printableW,
    isBoxResizable: true,
    isCenteredAsset: false,
  };
}
