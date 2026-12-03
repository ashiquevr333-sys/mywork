import { createInitialDocument, OFFICIAL_LETTERHEAD_URL } from '../data/templates';
import type {
  LetterDocument,
  LetterheadConfig,
  LetterheadProfile,
  PageMargins,
  SealConfig,
  SignatureConfig,
} from '../types/letter';

export const MAX_LETTERHEAD_PROFILES = 5;
export const OFFICIAL_LETTERHEAD_PROFILE_ID = 'lh-official-1';

export function cloneSignatureConfig(sig: SignatureConfig): SignatureConfig {
  return { ...sig };
}

export function cloneSealConfig(seal: SealConfig): SealConfig {
  return {
    ...seal,
    custom: { ...seal.custom },
  };
}

export function cloneMargins(margins: PageMargins): PageMargins {
  return { ...margins };
}

export function createIndependentSignature(schoolLabel = 'Authorized Signatory'): SignatureConfig {
  const base = createInitialDocument('blank-letter').signature;
  return {
    ...base,
    rawDataUrl: null,
    processedDataUrl: null,
    signatoryName: 'Principal',
    signatoryRole: schoolLabel,
  };
}

export function createIndependentSeal(schoolLabel = 'SCHOOL OFFICIAL SEAL'): SealConfig {
  const base = createInitialDocument('blank-letter').seal;
  const cleanedLabel = schoolLabel.trim().toUpperCase().slice(0, 32) || 'SCHOOL OFFICIAL SEAL';
  return {
    ...base,
    mode: 'generated',
    uploadedRawUrl: null,
    uploadedProcessedUrl: null,
    custom: {
      ...base.custom,
      topArc: cleanedLabel,
    },
  };
}

export function createDefaultLetterheadProfiles(
  nowIso = '2026-11-29T09:00:00.000Z'
): LetterheadProfile[] {
  const base = createInitialDocument('parent-circular');
  return [
    {
      id: OFFICIAL_LETTERHEAD_PROFILE_ID,
      name: 'ZeeQue Preschool Network (Official)',
      createdAt: nowIso,
      updatedAt: nowIso,
      letterhead: {
        mode: 'official',
        imageUrl: OFFICIAL_LETTERHEAD_URL,
        fileName: 'ZeeQue Preschool Network Official Letterhead.pdf',
      },
      margins: cloneMargins(base.margins),
      signature: cloneSignatureConfig(base.signature),
      seal: cloneSealConfig(base.seal),
    },
  ];
}

export function generateLetterheadId(): string {
  return `lh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface AddLetterheadInput {
  name?: string;
  imageUrl: string;
  fileName: string;
  mode?: LetterheadConfig['mode'];
}

export function addLetterheadProfile(
  profiles: LetterheadProfile[],
  input: AddLetterheadInput,
  nowIso = new Date().toISOString()
): { profiles: LetterheadProfile[]; created: LetterheadProfile | null; error?: string } {
  if (profiles.length >= MAX_LETTERHEAD_PROFILES) {
    return {
      profiles,
      created: null,
      error: `Maximum ${MAX_LETTERHEAD_PROFILES} school letterheads reached. Remove one to add another.`,
    };
  }

  const slotNumber = profiles.length + 1;
  const isBlankPaper = !input.imageUrl.trim();
  const cleanName =
    input.name?.trim() || (isBlankPaper ? `Blank A4 Letterhead ${slotNumber}` : `School Letterhead ${slotNumber}`);

  const created: LetterheadProfile = {
    id: generateLetterheadId(),
    name: cleanName,
    createdAt: nowIso,
    updatedAt: nowIso,
    letterhead: {
      mode: input.mode ?? 'custom',
      imageUrl: input.imageUrl,
      fileName: input.fileName,
    },
    margins: isBlankPaper
      ? { topMm: 22, bottomMm: 24, leftMm: 20, rightMm: 20 }
      : { topMm: 46, bottomMm: 38, leftMm: 20, rightMm: 20 },
    signature: createIndependentSignature(cleanName),
    seal: createIndependentSeal(cleanName),
  };

  return {
    profiles: [...profiles, created],
    created,
  };
}

export function updateLetterheadProfile(
  profiles: LetterheadProfile[],
  profileId: string,
  updater: (profile: LetterheadProfile) => LetterheadProfile,
  nowIso = new Date().toISOString()
): LetterheadProfile[] {
  return profiles.map((p) => {
    if (p.id !== profileId) return p;
    const updated = updater(p);
    return {
      ...updated,
      id: p.id,
      updatedAt: nowIso,
    };
  });
}

export function deleteLetterheadProfile(
  profiles: LetterheadProfile[],
  profileId: string
): { profiles: LetterheadProfile[]; removed: boolean; error?: string } {
  if (profiles.length <= 1) {
    return {
      profiles,
      removed: false,
      error: 'At least one school letterhead profile must remain.',
    };
  }
  const next = profiles.filter((p) => p.id !== profileId);
  return {
    profiles: next,
    removed: next.length < profiles.length,
  };
}

export function findLetterheadProfile(
  profiles: LetterheadProfile[],
  profileId?: string
): LetterheadProfile | undefined {
  if (!profiles.length) return undefined;
  if (!profileId) return profiles[0];
  return profiles.find((p) => p.id === profileId) ?? profiles[0];
}

export function applyLetterheadProfileToDoc(
  doc: LetterDocument,
  profile: LetterheadProfile
): LetterDocument {
  return {
    ...doc,
    letterheadProfileId: profile.id,
    letterhead: { ...profile.letterhead },
    margins: cloneMargins(profile.margins),
    signature: cloneSignatureConfig(profile.signature),
    seal: cloneSealConfig(profile.seal),
  };
}

export function syncDocToLetterheadProfile(
  profiles: LetterheadProfile[],
  doc: LetterDocument,
  nowIso = new Date().toISOString()
): LetterheadProfile[] {
  const targetId = doc.letterheadProfileId || OFFICIAL_LETTERHEAD_PROFILE_ID;
  if (!profiles.some((p) => p.id === targetId)) return profiles;

  return updateLetterheadProfile(
    profiles,
    targetId,
    (profile) => ({
      ...profile,
      letterhead: { ...doc.letterhead },
      margins: cloneMargins(doc.margins),
      signature: cloneSignatureConfig(doc.signature),
      seal: cloneSealConfig(doc.seal),
    }),
    nowIso
  );
}
