import { createInitialDocument, LETTER_TEMPLATES } from '../data/templates';
import type { LetterDocument, SavedLetterRecord } from '../types/letter';

export function generateLetterId(prefix = 'ltr'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createBlankOrTemplatedLetter(templateId = 'blank-letter'): LetterDocument {
  const doc = createInitialDocument(templateId);
  return {
    ...doc,
    id: generateLetterId(),
  };
}

export function upsertSavedLetter(
  records: SavedLetterRecord[],
  doc: LetterDocument,
  nowIso: string = new Date().toISOString()
): { records: SavedLetterRecord[]; saved: SavedLetterRecord } {
  const docId = doc.id && doc.id !== 'active-letter' ? doc.id : generateLetterId();
  const normalizedDoc: LetterDocument = { ...doc, id: docId };

  const existing = records.find((r) => r.id === docId);
  const saved: SavedLetterRecord = {
    id: docId,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
    document: normalizedDoc,
  };

  const remaining = records.filter((r) => r.id !== docId);
  return {
    records: [saved, ...remaining],
    saved,
  };
}

export function duplicateSavedLetter(
  records: SavedLetterRecord[],
  id: string,
  nowIso: string = new Date().toISOString()
): SavedLetterRecord[] {
  const target = records.find((r) => r.id === id);
  if (!target) return records;

  const newId = generateLetterId();
  const baseHeading = target.document.subjectHeading.trim() || 'Untitled Letter';
  const copyDoc: LetterDocument = {
    ...target.document,
    id: newId,
    subjectHeading: `${baseHeading} (Copy)`,
  };

  const copyRecord: SavedLetterRecord = {
    id: newId,
    createdAt: nowIso,
    updatedAt: nowIso,
    document: copyDoc,
  };

  return [copyRecord, ...records];
}

export function deleteSavedLetter(records: SavedLetterRecord[], id: string): SavedLetterRecord[] {
  return records.filter((r) => r.id !== id);
}

export function getTemplateCategory(templateId: string): string {
  const tpl = LETTER_TEMPLATES.find((t) => t.id === templateId);
  return tpl?.category ?? 'Custom';
}

export function filterSavedLetters(
  records: SavedLetterRecord[],
  query: string,
  category: string
): SavedLetterRecord[] {
  const q = query.trim().toLowerCase();

  return records.filter((record) => {
    const doc = record.document;
    const recordCategory = getTemplateCategory(doc.templateId);
    const matchesCategory = category === 'All' || recordCategory === category;

    if (!matchesCategory) return false;
    if (!q) return true;

    return (
      doc.subjectHeading.toLowerCase().includes(q) ||
      doc.refNumber.toLowerCase().includes(q) ||
      doc.recipientBlock.toLowerCase().includes(q) ||
      doc.bodyContent.toLowerCase().includes(q) ||
      doc.signature.signatoryName.toLowerCase().includes(q)
    );
  });
}

export function formatSavedTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function createSeededSavedLetters(): SavedLetterRecord[] {
  const circular = createInitialDocument('parent-circular');
  circular.id = 'seed-circular-2026';

  const bonafide = createInitialDocument('bonafide-certificate');
  bonafide.id = 'seed-bonafide-2026';

  return [
    {
      id: circular.id,
      createdAt: '2026-11-28T09:30:00.000Z',
      updatedAt: '2026-11-29T14:15:00.000Z',
      document: circular,
    },
    {
      id: bonafide.id,
      createdAt: '2026-11-25T11:00:00.000Z',
      updatedAt: '2026-11-25T11:00:00.000Z',
      document: bonafide,
    },
  ];
}
