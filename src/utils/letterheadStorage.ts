import type { LetterheadProfile, SavedLetterRecord } from '../types/letter';
import { normalizeAppAssetUrl } from './assetUrl';
import { createDefaultLetterheadProfiles } from './letterheadProfiles';

const DB_NAME = 'zeeque-letter-studio-db';
const DB_VERSION = 1;
const STORE_NAME = 'appState';
const PROFILES_KEY = 'letterheadProfiles';
const LETTERS_KEY = 'savedLetters';
const PROFILES_FALLBACK_LS = 'zeeque-letterhead-profiles-v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Failed to read IndexedDB'));
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to write IndexedDB'));
  });
}

function normalizeProfiles(profiles: LetterheadProfile[]): LetterheadProfile[] {
  return profiles.map((p) => ({
    ...p,
    letterhead: {
      ...p.letterhead,
      imageUrl: normalizeAppAssetUrl(p.letterhead.imageUrl),
    },
  }));
}

export async function loadLetterheadProfilesFromStorage(): Promise<LetterheadProfile[]> {
  try {
    const fromIdb = await idbGet<LetterheadProfile[]>(PROFILES_KEY);
    if (Array.isArray(fromIdb) && fromIdb.length > 0) {
      return normalizeProfiles(fromIdb);
    }
  } catch {
    // Fallback to localStorage
  }

  try {
    const raw = window.localStorage.getItem(PROFILES_FALLBACK_LS);
    if (raw) {
      const parsed = JSON.parse(raw) as LetterheadProfile[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return normalizeProfiles(parsed);
      }
    }
  } catch {
    // Ignore parse errors
  }

  return createDefaultLetterheadProfiles();
}

function estimateProfilesInlineBytes(profiles: LetterheadProfile[]): number {
  let total = 0;
  for (const p of profiles) {
    total += (p.letterhead.imageUrl?.length ?? 0);
    total += (p.signature.rawDataUrl?.length ?? 0) + (p.signature.processedDataUrl?.length ?? 0);
    total += (p.seal.uploadedRawUrl?.length ?? 0) + (p.seal.uploadedProcessedUrl?.length ?? 0);
  }
  return total;
}

export async function saveLetterheadProfilesToStorage(
  profiles: LetterheadProfile[]
): Promise<void> {
  let idbSaved = false;
  try {
    await idbSet(PROFILES_KEY, profiles);
    idbSaved = true;
  } catch {
    // Fallback to localStorage below
  }

  if (idbSaved && estimateProfilesInlineBytes(profiles) > 1_200_000) {
    return;
  }

  try {
    window.localStorage.setItem(PROFILES_FALLBACK_LS, JSON.stringify(profiles));
  } catch {
    // Ignore quota exceeded on localStorage when large custom PDFs/images are stored in IDB
  }
}

export async function loadSavedLettersFromIdb(): Promise<SavedLetterRecord[] | null> {
  try {
    const fromIdb = await idbGet<SavedLetterRecord[]>(LETTERS_KEY);
    return Array.isArray(fromIdb) ? fromIdb : null;
  } catch {
    return null;
  }
}

export async function saveSavedLettersToIdb(records: SavedLetterRecord[]): Promise<void> {
  try {
    await idbSet(LETTERS_KEY, records);
  } catch {
    // Ignore IDB write error
  }
}
