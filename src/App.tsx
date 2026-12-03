import { type SetStateAction, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Download, FileEdit, FileText, Layers, PenTool, Stamp } from 'lucide-react';
import { ContentPanel } from './components/ContentPanel';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { LetterPreview, type LetterPreviewBlockTarget } from './components/LetterPreview';
import { LettersDashboard } from './components/LettersDashboard';
import { LetterheadsView } from './components/LetterheadsView';
import { SignaturePadModal } from './components/SignaturePadModal';
import { SignatureSealPanel } from './components/SignatureSealPanel';
import { TemplatesSetupPanel } from './components/TemplatesSetupPanel';
import { type AppView, type StudioTab, TopBar } from './components/TopBar';
import { TopFormattingRibbon } from './components/TopFormattingRibbon';
import { createInitialDocument } from './data/templates';
import type {
  FormatTarget,
  LetterDocument,
  LetterheadProfile,
  LetterTemplate,
  SavedLetterRecord,
} from './types/letter';
import { downloadLetterPdf, downloadLetterPng } from './utils/exportDocument';
import { normalizeAppAssetUrl } from './utils/assetUrl';
import { resolveFontName } from './utils/googleFonts';
import { isEditableElement, resolveGlobalShortcut } from './utils/keyboardShortcuts';
import { DEFAULT_LETTER_COLORS } from './utils/letterLayout';
import { PAGE_BREAK_MARKER } from './utils/letterPagination';
import {
  addLetterheadProfile,
  applyLetterheadProfileToDoc,
  createDefaultLetterheadProfiles,
  deleteLetterheadProfile,
  findLetterheadProfile,
  MAX_LETTERHEAD_PROFILES,
  syncDocToLetterheadProfile,
  updateLetterheadProfile,
} from './utils/letterheadProfiles';
import {
  loadLetterheadProfilesFromStorage,
  loadSavedLettersFromIdb,
  saveLetterheadProfilesToStorage,
  saveSavedLettersToIdb,
} from './utils/letterheadStorage';
import {
  createBlankOrTemplatedLetter,
  createSeededSavedLetters,
  deleteSavedLetter,
  duplicateSavedLetter,
  generateLetterId,
  upsertSavedLetter,
} from './utils/letterLibrary';

const LIBRARY_STORAGE_KEY = 'zeeque-letter-library-v1';
const LEGACY_DOC_STORAGE_KEY = 'zeeque-letter-studio-doc-v1';

function normalizeDocument(parsed: Partial<LetterDocument>): LetterDocument {
  const fallback = createInitialDocument(parsed.templateId || 'parent-circular');
  const mergedTypography = { ...fallback.typography, ...(parsed.typography ?? {}) };
  return {
    ...fallback,
    ...parsed,
    id: parsed.id && parsed.id !== 'active-letter' ? parsed.id : generateLetterId(),
    letterheadProfileId: parsed.letterheadProfileId ?? fallback.letterheadProfileId,
    showDatePrefix: parsed.showDatePrefix ?? true,
    showRefPrefix: parsed.showRefPrefix ?? true,
    repeatLetterheadOnAllPages: parsed.repeatLetterheadOnAllPages ?? true,
    extraHeadings: Array.isArray(parsed.extraHeadings)
      ? parsed.extraHeadings.map((h) => ({
          ...h,
          fontFamily: resolveFontName(h.fontFamily),
        }))
      : [],
    colors: {
      ...DEFAULT_LETTER_COLORS,
      ...(parsed.colors ?? {}),
    },
    layout: parsed.layout,
    blockStyles: parsed.blockStyles,
    typography: {
      ...mergedTypography,
      fontFamily: resolveFontName(mergedTypography.fontFamily),
      recipientFontFamily: resolveFontName(
        mergedTypography.recipientFontFamily || mergedTypography.fontFamily
      ),
      headingFontFamily: resolveFontName(
        mergedTypography.headingFontFamily || mergedTypography.fontFamily
      ),
      ...(mergedTypography.dateFontFamily
        ? { dateFontFamily: resolveFontName(mergedTypography.dateFontFamily) }
        : {}),
      ...(mergedTypography.refFontFamily
        ? { refFontFamily: resolveFontName(mergedTypography.refFontFamily) }
        : {}),
      ...(mergedTypography.salutationFontFamily
        ? { salutationFontFamily: resolveFontName(mergedTypography.salutationFontFamily) }
        : {}),
      ...(mergedTypography.signatoryFontFamily
        ? { signatoryFontFamily: resolveFontName(mergedTypography.signatoryFontFamily) }
        : {}),
    },
    margins: { ...fallback.margins, ...(parsed.margins ?? {}) },
    letterhead: {
      ...fallback.letterhead,
      ...(parsed.letterhead ?? {}),
      imageUrl: normalizeAppAssetUrl(
        parsed.letterhead?.imageUrl ?? fallback.letterhead.imageUrl
      ),
    },
    signature: {
      ...fallback.signature,
      ...(parsed.signature ?? {}),
      blockVisible: parsed.signature?.blockVisible ?? true,
    },
    seal: {
      ...fallback.seal,
      ...(parsed.seal ?? {}),
      custom: { ...fallback.seal.custom, ...(parsed.seal?.custom ?? {}) },
    },
  };
}

function loadSavedLibrary(): SavedLetterRecord[] {
  if (typeof window === 'undefined') return createSeededSavedLetters();

  try {
    const rawLibrary = window.localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (rawLibrary !== null) {
      const parsed = JSON.parse(rawLibrary) as SavedLetterRecord[];
      if (Array.isArray(parsed)) {
        return parsed.map((item) => ({
          id: item.id || generateLetterId(),
          createdAt: item.createdAt || new Date().toISOString(),
          updatedAt: item.updatedAt || new Date().toISOString(),
          document: normalizeDocument(item.document ?? {}),
        }));
      }
    }

    const seeded = createSeededSavedLetters();
    const rawLegacy = window.localStorage.getItem(LEGACY_DOC_STORAGE_KEY);
    if (rawLegacy) {
      const parsedLegacy = JSON.parse(rawLegacy) as Partial<LetterDocument>;
      const migratedDoc = normalizeDocument(parsedLegacy);
      const nowIso = new Date().toISOString();
      return [
        {
          id: migratedDoc.id,
          createdAt: nowIso,
          updatedAt: nowIso,
          document: migratedDoc,
        },
        ...seeded,
      ];
    }

    return seeded;
  } catch {
    return createSeededSavedLetters();
  }
}

export default function App() {
  const [savedLetters, setSavedLetters] = useState<SavedLetterRecord[]>(loadSavedLibrary);
  const [letterheadProfiles, setLetterheadProfiles] = useState<LetterheadProfile[]>(
    createDefaultLetterheadProfiles
  );
  const profilesHydratedRef = useRef(false);
  const lettersHydratedRef = useRef(false);

  const [view, setView] = useState<AppView>('dashboard');
  const [doc, setDoc] = useState<LetterDocument>(() =>
    createBlankOrTemplatedLetter('blank-letter')
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioTab>('content');
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [isSignaturePadOpen, setIsSignaturePadOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [previewSelectAllSignal, setPreviewSelectAllSignal] = useState(0);
  const [dashboardSelectAllSignal, setDashboardSelectAllSignal] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportingRecordId, setExportingRecordId] = useState<string | null>(null);
  const [showFormattingMarks, setShowFormattingMarks] = useState(false);
  const [activeFormatTarget, setActiveFormatTarget] = useState<FormatTarget>('bodyContent');
  const [activeSignatoryField, setActiveSignatoryField] = useState<
    'closingPhrase' | 'signatoryName' | 'signatoryRole'
  >('signatoryName');
  const [openLinkSignal, setOpenLinkSignal] = useState(0);
  const [notice, setNotice] = useState<{ text: string; kind: 'info' | 'error' } | null>(null);
  const docRef = useRef<LetterDocument>(doc);
  docRef.current = doc;
  const docUndoStackRef = useRef<LetterDocument[]>([]);
  const libraryUndoStackRef = useRef<SavedLetterRecord[][]>([]);

  const commitDoc = (next: LetterDocument) => {
    docRef.current = next;
    setDoc(next);
  };

  // Hydrate letterhead profiles (IndexedDB + localStorage fallback) on mount
  useEffect(() => {
    let active = true;
    void loadLetterheadProfilesFromStorage().then((loaded) => {
      if (!active) return;
      setLetterheadProfiles(loaded);
      profilesHydratedRef.current = true;
    });
    void loadSavedLettersFromIdb().then((loadedLetters) => {
      if (!active) return;
      if (loadedLetters && loadedLetters.length > 0) {
        setSavedLetters(
          loadedLetters.map((item) => ({
            id: item.id || generateLetterId(),
            createdAt: item.createdAt || new Date().toISOString(),
            updatedAt: item.updatedAt || new Date().toISOString(),
            document: normalizeDocument(item.document ?? {}),
          }))
        );
      }
      lettersHydratedRef.current = true;
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist letterhead profiles (debounced so typing/dragging never blocks the main thread)
  useEffect(() => {
    if (!profilesHydratedRef.current) return;
    const timer = window.setTimeout(() => {
      void saveLetterheadProfilesToStorage(letterheadProfiles);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [letterheadProfiles]);

  // Persist saved letters (debounced; skip blocking localStorage stringify for oversized media payloads)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (lettersHydratedRef.current) {
        void saveSavedLettersToIdb(savedLetters);
      }
      let inlineBytes = 0;
      for (const r of savedLetters) {
        inlineBytes += r.document.letterhead.imageUrl?.length ?? 0;
        inlineBytes += (r.document.signature.rawDataUrl?.length ?? 0) + (r.document.signature.processedDataUrl?.length ?? 0);
        inlineBytes += (r.document.seal.uploadedRawUrl?.length ?? 0) + (r.document.seal.uploadedProcessedUrl?.length ?? 0);
      }
      if (inlineBytes <= 1_200_000) {
        try {
          window.localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(savedLetters));
        } catch {
          // Ignore localStorage quota exceeded when letters embed large custom images; IndexedDB handles full storage
        }
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [savedLetters]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const activeProfile = useMemo(
    () => findLetterheadProfile(letterheadProfiles, doc.letterheadProfileId),
    [letterheadProfiles, doc.letterheadProfileId]
  );

  const updateActiveDoc = (updater: SetStateAction<LetterDocument>) => {
    const prev = docRef.current;
    const next = typeof updater === 'function' ? updater(prev) : updater;
    if (next === prev) return;

    docRef.current = next;
    docUndoStackRef.current = [...docUndoStackRef.current.slice(-19), prev];
    setDoc(next);
    setHasUnsavedChanges(true);

    if (
      next.letterhead !== prev.letterhead ||
      next.margins !== prev.margins ||
      next.signature !== prev.signature ||
      next.seal !== prev.seal
    ) {
      setLetterheadProfiles((curr) => syncDocToLetterheadProfile(curr, next));
    }
  };

  const handleAddLetter = (profileOverride?: LetterheadProfile) => {
    const profile = profileOverride ?? letterheadProfiles[0];
    let fresh = createBlankOrTemplatedLetter('blank-letter');
    if (profile) {
      fresh = applyLetterheadProfileToDoc(fresh, profile);
    }
    docUndoStackRef.current = [];
    commitDoc(fresh);
    setHasUnsavedChanges(true);
    setActiveFormatTarget('bodyContent');
    setActiveTab('content');
    setMobilePane('edit');
    setView('editor');
  };

  const handleStartFromTemplate = (tpl: LetterTemplate) => {
    const profile = letterheadProfiles[0];
    let fresh = createBlankOrTemplatedLetter(tpl.id);
    if (profile) {
      fresh = applyLetterheadProfileToDoc(fresh, profile);
    }
    docUndoStackRef.current = [];
    commitDoc(fresh);
    setHasUnsavedChanges(true);
    setActiveFormatTarget('bodyContent');
    setActiveTab('content');
    setMobilePane('edit');
    setView('editor');
    setNotice({ text: `Loaded template: ${tpl.name}`, kind: 'info' });
  };

  const handleEditLetter = (record: SavedLetterRecord) => {
    docUndoStackRef.current = [];
    commitDoc(normalizeDocument(structuredClone(record.document)));
    setHasUnsavedChanges(false);
    setActiveFormatTarget('bodyContent');
    setActiveTab('content');
    setMobilePane('edit');
    setView('editor');
  };

  const handleSaveLetter = () => {
    const { records, saved } = upsertSavedLetter(savedLetters, doc);
    setSavedLetters(records);
    commitDoc(saved.document);
    setHasUnsavedChanges(false);
    setNotice({ text: 'Letter saved to your library.', kind: 'info' });
  };

  const handleDuplicateLetter = (id: string) => {
    setSavedLetters((prev) => duplicateSavedLetter(prev, id));
    setNotice({ text: 'Created a copy in Saved Letters.', kind: 'info' });
  };

  const handleDeleteLetter = (id: string) => {
    setSavedLetters((prev) => {
      libraryUndoStackRef.current = [...libraryUndoStackRef.current.slice(-14), prev];
      return deleteSavedLetter(prev, id);
    });
    if (doc.id === id) {
      setHasUnsavedChanges(true);
    }
    setNotice({ text: 'Letter removed (Ctrl+Z to undo).', kind: 'info' });
  };

  const handleDeleteLetters = (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    setSavedLetters((prev) => {
      libraryUndoStackRef.current = [...libraryUndoStackRef.current.slice(-14), prev];
      return prev.filter((item) => !idSet.has(item.id));
    });
    if (idSet.has(doc.id)) {
      setHasUnsavedChanges(true);
    }
    setNotice({
      text: `Removed ${ids.length} ${ids.length === 1 ? 'letter' : 'letters'} (Ctrl+Z to undo).`,
      kind: 'info',
    });
  };

  const handleDownloadSavedPdf = async (record: SavedLetterRecord) => {
    setExportingRecordId(record.id);
    try {
      const fileName = await downloadLetterPdf(record.document);
      setNotice({ text: `Downloaded ${fileName}`, kind: 'info' });
    } catch {
      setNotice({ text: 'Could not generate PDF. Please try again.', kind: 'error' });
    } finally {
      setExportingRecordId(null);
    }
  };

  const handleSelectLetterheadProfile = (profileId: string) => {
    const target = letterheadProfiles.find((p) => p.id === profileId);
    if (!target) return;
    setDoc((prev) => applyLetterheadProfileToDoc(prev, target));
    setHasUnsavedChanges(true);
    setNotice({
      text: `Switched to ${target.name} (with its Signature & Official Seal).`,
      kind: 'info',
    });
  };

  const handleAddLetterheadProfile = (input: {
    name: string;
    imageUrl: string;
    fileName: string;
  }) => {
    const result = addLetterheadProfile(letterheadProfiles, input);
    if (result.error || !result.created) {
      setNotice({ text: result.error ?? 'Could not add letterhead.', kind: 'error' });
      return;
    }
    setLetterheadProfiles(result.profiles);
    setNotice({
      text: `Added "${result.created.name}". Now configure its Signature & Official Seal.`,
      kind: 'info',
    });
  };

  const handleRenameLetterheadProfile = (id: string, name: string) => {
    setLetterheadProfiles((prev) =>
      updateLetterheadProfile(prev, id, (p) => ({ ...p, name }))
    );
  };

  const handleReplaceLetterheadBackground = (
    id: string,
    imageUrl: string,
    fileName: string
  ) => {
    setLetterheadProfiles((prev) =>
      updateLetterheadProfile(prev, id, (p) => ({
        ...p,
        letterhead: { mode: 'custom', imageUrl, fileName },
      }))
    );
    if (doc.letterheadProfileId === id) {
      setDoc((prev) => ({
        ...prev,
        letterhead: { mode: 'custom', imageUrl, fileName },
      }));
      setHasUnsavedChanges(true);
    }
    setNotice({ text: `Updated background image: ${fileName}`, kind: 'info' });
  };

  const handleUpdateProfileSignature = (
    id: string,
    rawUrl: string,
    processedUrl: string
  ) => {
    setLetterheadProfiles((prev) =>
      updateLetterheadProfile(prev, id, (p) => ({
        ...p,
        signature: {
          ...p.signature,
          enabled: true,
          rawDataUrl: rawUrl,
          processedDataUrl: processedUrl,
        },
      }))
    );
    if (doc.letterheadProfileId === id) {
      setDoc((prev) => ({
        ...prev,
        signature: {
          ...prev.signature,
          enabled: true,
          rawDataUrl: rawUrl,
          processedDataUrl: processedUrl,
        },
      }));
      setHasUnsavedChanges(true);
    }
    setNotice({ text: 'Signature uploaded for this letterhead.', kind: 'info' });
  };

  const handleClearProfileSignature = (id: string) => {
    setLetterheadProfiles((prev) =>
      updateLetterheadProfile(prev, id, (p) => ({
        ...p,
        signature: {
          ...p.signature,
          rawDataUrl: null,
          processedDataUrl: null,
        },
      }))
    );
    if (doc.letterheadProfileId === id) {
      setDoc((prev) => ({
        ...prev,
        signature: {
          ...prev.signature,
          rawDataUrl: null,
          processedDataUrl: null,
        },
      }));
      setHasUnsavedChanges(true);
    }
    setNotice({ text: 'Signature image removed.', kind: 'info' });
  };

  const handleUpdateProfileSealUpload = (
    id: string,
    rawUrl: string,
    processedUrl: string
  ) => {
    setLetterheadProfiles((prev) =>
      updateLetterheadProfile(prev, id, (p) => ({
        ...p,
        seal: {
          ...p.seal,
          enabled: true,
          mode: 'uploaded',
          uploadedRawUrl: rawUrl,
          uploadedProcessedUrl: processedUrl,
        },
      }))
    );
    if (doc.letterheadProfileId === id) {
      setDoc((prev) => ({
        ...prev,
        seal: {
          ...prev.seal,
          enabled: true,
          mode: 'uploaded',
          uploadedRawUrl: rawUrl,
          uploadedProcessedUrl: processedUrl,
        },
      }));
      setHasUnsavedChanges(true);
    }
    setNotice({ text: 'Official school seal uploaded for this letterhead.', kind: 'info' });
  };

  const handleResetProfileSealToCustom = (id: string) => {
    setLetterheadProfiles((prev) =>
      updateLetterheadProfile(prev, id, (p) => ({
        ...p,
        seal: {
          ...p.seal,
          enabled: true,
          mode: 'generated',
        },
      }))
    );
    if (doc.letterheadProfileId === id) {
      setDoc((prev) => ({
        ...prev,
        seal: {
          ...prev.seal,
          enabled: true,
          mode: 'generated',
        },
      }));
      setHasUnsavedChanges(true);
    }
    setNotice({ text: 'Switched back to custom text school seal.', kind: 'info' });
  };

  const handleDeleteLetterheadProfile = (id: string) => {
    const res = deleteLetterheadProfile(letterheadProfiles, id);
    if (!res.removed) {
      setNotice({ text: res.error ?? 'Cannot remove last letterhead.', kind: 'error' });
      return;
    }
    setLetterheadProfiles(res.profiles);
    if (doc.letterheadProfileId === id && res.profiles[0]) {
      setDoc((prev) => applyLetterheadProfileToDoc(prev, res.profiles[0]));
      setHasUnsavedChanges(true);
    }
    setNotice({ text: 'Letterhead profile removed.', kind: 'info' });
  };

  const handleConfigureSignSealForProfile = (profile: LetterheadProfile) => {
    let targetDoc = doc;
    if (view !== 'editor') {
      targetDoc = createBlankOrTemplatedLetter('blank-letter');
    }
    setDoc(applyLetterheadProfileToDoc(targetDoc, profile));
    setHasUnsavedChanges(true);
    setActiveTab('signature-seal');
    setMobilePane('edit');
    setView('editor');
  };

  const handleApplyTemplate = (tpl: LetterTemplate) => {
    updateActiveDoc((prev) => ({
      ...prev,
      templateId: tpl.id,
      refNumber: tpl.refNumber,
      recipientBlock: tpl.recipientBlock,
      subjectHeading: tpl.subjectHeading,
      extraHeadings: [],
      layout: undefined,
      salutation: tpl.salutation,
      bodyContent: tpl.bodyContent,
      typography: {
        ...prev.typography,
        headingAlign: tpl.headingAlign,
        headingUnderline: tpl.headingUnderline,
      },
      signature: {
        ...prev.signature,
        closingPhrase: tpl.closingPhrase,
        signatoryName: tpl.signatoryName,
        signatoryRole: tpl.signatoryRole,
      },
    }));
    setActiveTab('content');
    setNotice({ text: `Loaded template: ${tpl.name}`, kind: 'info' });
  };

  const handleResetDocument = () => {
    const fresh = createBlankOrTemplatedLetter('blank-letter');
    const next = activeProfile ? applyLetterheadProfileToDoc(fresh, activeProfile) : fresh;
    setDoc({ ...next, id: doc.id });
    setHasUnsavedChanges(true);
    setNotice({ text: 'Reset letter text to clean official format.', kind: 'info' });
  };

  const handleDownloadPdf = async () => {
    setIsExporting(true);
    try {
      const fileName = await downloadLetterPdf(doc);
      setNotice({ text: `Downloaded ${fileName}`, kind: 'info' });
    } catch {
      setNotice({ text: 'Could not generate PDF. Please try again.', kind: 'error' });
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadPng = async () => {
    setIsExporting(true);
    try {
      const fileName = await downloadLetterPng(doc);
      setNotice({ text: `Downloaded ${fileName}`, kind: 'info' });
    } catch {
      setNotice({ text: 'Could not export PNG image. Please try again.', kind: 'error' });
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveDrawnSignature = (dataUrl: string) => {
    updateActiveDoc((prev) => ({
      ...prev,
      signature: {
        ...prev.signature,
        enabled: true,
        rawDataUrl: dataUrl,
        processedDataUrl: dataUrl,
      },
    }));
    setNotice({ text: 'Signature saved to active letterhead.', kind: 'info' });
  };

  const handleNavigateTemplates = () => {
    setView('dashboard');
    window.setTimeout(() => {
      document.getElementById('letter-templates')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const toFormatTarget = (
    target: Exclude<LetterPreviewBlockTarget, 'seal'>
  ): FormatTarget =>
    target.startsWith('bodyPage:') ? 'bodyContent' : (target as FormatTarget);

  const handleSelectBlockFromPreview = (target: LetterPreviewBlockTarget) => {
    if (target === 'seal') return;
    setActiveFormatTarget(toFormatTarget(target));
  };

  const handleEditFieldFromPreview = (target: LetterPreviewBlockTarget) => {
    setMobilePane('edit');
    const normalizedTarget = target.startsWith('bodyPage:') ? 'bodyContent' : target;
    if (normalizedTarget !== 'seal') {
      setActiveFormatTarget(toFormatTarget(normalizedTarget));
    }
    if (normalizedTarget === 'signature' || normalizedTarget === 'seal') {
      setActiveTab('signature-seal');
      window.requestAnimationFrame(() => {
        const sectionSelector =
          normalizedTarget === 'signature'
            ? '[aria-labelledby="section-signature"] button'
            : '[aria-labelledby="section-seal"] button';
        document.querySelector<HTMLElement>(sectionSelector)?.focus();
      });
      return;
    }

    setActiveTab('content');
    const idMap: Record<string, string> = {
      refNumber: 'ref-number',
      date: 'letter-date',
      recipient: 'recipient-block',
      subjectHeading: 'subject-heading',
      bodyContent: 'body-content',
    };
    const elementId = normalizedTarget.startsWith('extra:')
      ? `extra-heading-input-${normalizedTarget.slice(6)}`
      : idMap[normalizedTarget];
    if (elementId) {
      window.requestAnimationFrame(() => {
        const el = document.getElementById(elementId);
        if (el) {
          el.scrollIntoView({ block: 'center' });
          el.focus();
        }
      });
    }
  };

  const globalKeyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  globalKeyHandlerRef.current = (e: KeyboardEvent) => {
    // Allow Enter key to toggle focused checkboxes throughout the entire application
    if (
      e.key === 'Enter' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      e.target instanceof HTMLInputElement &&
      e.target.type === 'checkbox'
    ) {
      e.preventDefault();
      e.target.click();
      return;
    }

    const action = resolveGlobalShortcut({
      key: e.key,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      altKey: e.altKey,
      shiftKey: e.shiftKey,
      isEditableTarget: isEditableElement(e.target),
    });
    if (!action) return;

    if (action === 'toggle-shortcuts-help') {
      e.preventDefault();
      setIsShortcutsOpen((prev) => !prev);
      return;
    }

    if (action === 'escape') {
      if (isShortcutsOpen) {
        e.preventDefault();
        setIsShortcutsOpen(false);
      } else if (isSignaturePadOpen) {
        e.preventDefault();
        setIsSignaturePadOpen(false);
      }
      return;
    }

    if (action === 'add-letter') {
      if (isSignaturePadOpen) return;
      e.preventDefault();
      setIsShortcutsOpen(false);
      handleAddLetter();
      return;
    }

    if (action === 'focus-search') {
      if (view === 'dashboard' && !isShortcutsOpen && !isSignaturePadOpen) {
        e.preventDefault();
        document.getElementById('dashboard-search-input')?.focus();
      }
      return;
    }

    if (action === 'select-all') {
      if (isShortcutsOpen || isSignaturePadOpen) return;
      if (view === 'dashboard') {
        e.preventDefault();
        setDashboardSelectAllSignal((s) => s + 1);
      } else if (view === 'editor') {
        e.preventDefault();
        setMobilePane('preview');
        setPreviewSelectAllSignal((s) => s + 1);
      }
      return;
    }

    if (action === 'undo') {
      if (isShortcutsOpen || isSignaturePadOpen) return;
      if (view === 'editor' && docUndoStackRef.current.length > 0) {
        e.preventDefault();
        const prevDoc = docUndoStackRef.current[docUndoStackRef.current.length - 1];
        docUndoStackRef.current = docUndoStackRef.current.slice(0, -1);
        commitDoc(prevDoc);
        setLetterheadProfiles((curr) => syncDocToLetterheadProfile(curr, prevDoc));
        setHasUnsavedChanges(true);
        setNotice({ text: 'Undid last change.', kind: 'info' });
      } else if (view === 'dashboard' && libraryUndoStackRef.current.length > 0) {
        e.preventDefault();
        const prevRecords = libraryUndoStackRef.current[libraryUndoStackRef.current.length - 1];
        libraryUndoStackRef.current = libraryUndoStackRef.current.slice(0, -1);
        setSavedLetters(prevRecords);
        setNotice({ text: 'Restored deleted letter(s).', kind: 'info' });
      }
      return;
    }

    if (action === 'tab-1' || action === 'tab-2' || action === 'tab-3') {
      if (isSignaturePadOpen) return;
      e.preventDefault();
      setIsShortcutsOpen(false);
      if (view === 'editor') {
        const targetTab: StudioTab =
          action === 'tab-1'
            ? 'content'
            : action === 'tab-2'
            ? 'signature-seal'
            : 'templates';
        setActiveTab(targetTab);
        setMobilePane('edit');
      } else {
        if (action === 'tab-1') setView('dashboard');
        else if (action === 'tab-2') setView('letterheads');
        else handleNavigateTemplates();
      }
      return;
    }

    if (view !== 'editor' || isSignaturePadOpen || isShortcutsOpen) return;

    if (action === 'save-letter') {
      e.preventDefault();
      handleSaveLetter();
    } else if (action === 'download-pdf') {
      if (!isExporting) {
        e.preventDefault();
        void handleDownloadPdf();
      }
    } else if (action === 'print-letter') {
      e.preventDefault();
      window.print();
    } else if (action === 'next-page') {
      e.preventDefault();
      const bodyTextarea = document.getElementById('body-content') as HTMLTextAreaElement | null;
      const isBodyFocused = bodyTextarea && document.activeElement === bodyTextarea;
      if (isBodyFocused) {
        const start = bodyTextarea.selectionStart ?? doc.bodyContent.length;
        const end = bodyTextarea.selectionEnd ?? doc.bodyContent.length;
        const before = doc.bodyContent.slice(0, start);
        const after = doc.bodyContent.slice(end);
        const prefix = before.endsWith('\n') || before.length === 0 ? '' : '\n';
        const suffix = after.startsWith('\n') ? '' : '\n';
        const insertion = `${prefix}${PAGE_BREAK_MARKER}${suffix}`;
        const nextBody = `${before}${insertion}${after}`;
        updateActiveDoc((prev) => ({ ...prev, bodyContent: nextBody }));
        const nextCursor = start + insertion.length;
        window.requestAnimationFrame(() => {
          bodyTextarea.focus();
          bodyTextarea.setSelectionRange(nextCursor, nextCursor);
        });
      } else {
        updateActiveDoc((prev) => {
          const trimmedEnd = prev.bodyContent.replace(/\s+$/, '');
          const separator = trimmedEnd.length > 0 ? '\n\n' : '';
          return {
            ...prev,
            bodyContent: `${trimmedEnd}${separator}${PAGE_BREAK_MARKER}\n`,
          };
        });
      }
      setNotice({ text: 'Inserted page break.', kind: 'info' });
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => globalKeyHandlerRef.current(e);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F6F8] text-slate-900 lg:h-screen lg:overflow-hidden">
      <TopBar
        view={view}
        activeTab={activeTab}
        hasUnsavedChanges={hasUnsavedChanges}
        letterheadCount={letterheadProfiles.length}
        maxLetterheads={MAX_LETTERHEAD_PROFILES}
        onNavigateDashboard={() => setView('dashboard')}
        onNavigateLetterheads={() => setView('letterheads')}
        onNavigateTemplates={handleNavigateTemplates}
        onAddLetter={() => handleAddLetter()}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setMobilePane('edit');
        }}
        onSaveLetter={handleSaveLetter}
        onDownloadPdf={() => void handleDownloadPdf()}
        onDownloadPng={() => void handleDownloadPng()}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        isExporting={isExporting}
      />

      {view === 'editor' && (
        <TopFormattingRibbon
          doc={doc}
          onChange={updateActiveDoc}
          activeTarget={activeFormatTarget}
          onSelectTarget={setActiveFormatTarget}
          activeSignatoryField={activeSignatoryField}
          showFormattingMarks={showFormattingMarks}
          onToggleFormattingMarks={() => setShowFormattingMarks((v) => !v)}
          onOpenLinkEditor={() => {
            setActiveTab('content');
            setMobilePane('edit');
            setActiveFormatTarget('bodyContent');
            setOpenLinkSignal((s) => s + 1);
          }}
        />
      )}

      {/* Mobile Workspace Switcher when outside Editor */}
      {view !== 'editor' && (
        <div className="no-print flex items-center gap-1 border-b border-slate-200 bg-white px-4 py-2 md:hidden">
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className={`flex-1 rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
              view === 'dashboard'
                ? 'bg-slate-100 text-slate-900'
                : 'text-slate-600'
            }`}
          >
            Saved Letters
          </button>
          <button
            type="button"
            onClick={() => setView('letterheads')}
            className={`flex-1 rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
              view === 'letterheads'
                ? 'bg-slate-100 text-slate-900'
                : 'text-slate-600'
            }`}
          >
            Letterheads ({letterheadProfiles.length}/{MAX_LETTERHEAD_PROFILES})
          </button>
        </div>
      )}

      {view === 'dashboard' ? (
        <LettersDashboard
          records={savedLetters}
          exportingId={exportingRecordId}
          selectAllSignal={dashboardSelectAllSignal}
          onAddLetter={() => handleAddLetter()}
          onStartFromTemplate={handleStartFromTemplate}
          onEditLetter={handleEditLetter}
          onDownloadPdf={(record) => void handleDownloadSavedPdf(record)}
          onDuplicateLetter={handleDuplicateLetter}
          onDeleteLetter={handleDeleteLetter}
          onDeleteLetters={handleDeleteLetters}
        />
      ) : view === 'letterheads' ? (
        <LetterheadsView
          profiles={letterheadProfiles}
          onAddProfile={handleAddLetterheadProfile}
          onRenameProfile={handleRenameLetterheadProfile}
          onReplaceBackground={handleReplaceLetterheadBackground}
          onUpdateSignature={handleUpdateProfileSignature}
          onClearSignature={handleClearProfileSignature}
          onUpdateSealUpload={handleUpdateProfileSealUpload}
          onResetSealToCustom={handleResetProfileSealToCustom}
          onConfigureSignSeal={handleConfigureSignSealForProfile}
          onUseForNewLetter={(profile) => handleAddLetter(profile)}
          onDeleteProfile={handleDeleteLetterheadProfile}
        />
      ) : (
        <>
          {/* Mobile Navigation & Edit / Preview Switcher */}
          <div className="no-print flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2 lg:hidden">
            <button
              type="button"
              onClick={() => setView('dashboard')}
              aria-label="Back to All Letters"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              All
            </button>

            <div className="grid flex-1 grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMobilePane('edit')}
                className={`rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
                  mobilePane === 'edit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Edit Letter
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('preview')}
                className={`rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
                  mobilePane === 'preview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Preview A4
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              disabled={isExporting}
              aria-label="Export PNG"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              PNG
            </button>
          </div>

          {/* Main Split Workspace */}
          <main className="flex min-h-0 flex-1 flex-col lg:flex-row lg:overflow-hidden">
            {/* Left Composer Sidebar */}
            <aside
              aria-label="Letter composer controls"
              className={`no-print w-full shrink-0 flex-col border-r border-slate-200 bg-white lg:flex lg:h-full lg:min-h-0 lg:overflow-hidden lg:w-[440px] xl:w-[470px] ${
                mobilePane === 'edit' ? 'flex' : 'hidden'
              }`}
            >
              {/* Active Letterhead Profile Switcher */}
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2">
                <Layers className="h-3.5 w-3.5 shrink-0 text-[#0A5C94]" aria-hidden="true" />
                <label htmlFor="active-letterhead-select" className="sr-only">
                  Active School Letterhead
                </label>
                <select
                  id="active-letterhead-select"
                  aria-label="Active School Letterhead"
                  value={activeProfile?.id ?? ''}
                  onChange={(e) => handleSelectLetterheadProfile(e.target.value)}
                  className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 focus:border-[#0A5C94] focus:outline-none"
                >
                  {letterheadProfiles.map((p, idx) => (
                    <option key={p.id} value={p.id}>
                      {idx + 1}. {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setView('letterheads')}
                  className="shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0A5C94] hover:bg-blue-50 cursor-pointer whitespace-nowrap"
                >
                  Manage ({letterheadProfiles.length}/{MAX_LETTERHEAD_PROFILES})
                </button>
              </div>

              {/* Compact Section Tabs */}
              <div className="border-b border-slate-200 px-4 py-2.5">
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('content')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'content'
                        ? 'bg-white text-slate-900 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />
                    Content
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('signature-seal')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'signature-seal'
                        ? 'bg-white text-slate-900 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Stamp className="h-3.5 w-3.5" aria-hidden="true" />
                    Sign & Seal
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('templates')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'templates'
                        ? 'bg-white text-slate-900 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    Templates
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-5">
                {activeTab === 'content' && (
                  <ContentPanel
                    doc={doc}
                    onChange={updateActiveDoc}
                    activeTarget={activeFormatTarget}
                    onSelectTarget={setActiveFormatTarget}
                    onChangeActiveSignatoryField={setActiveSignatoryField}
                    openLinkSignal={openLinkSignal}
                  />
                )}
                {activeTab === 'signature-seal' && (
                  <SignatureSealPanel
                    doc={doc}
                    onChange={updateActiveDoc}
                    onOpenSignaturePad={() => setIsSignaturePadOpen(true)}
                    activeLetterheadName={activeProfile?.name}
                    onOpenLetterheadsManager={() => setView('letterheads')}
                  />
                )}
                {activeTab === 'templates' && (
                  <TemplatesSetupPanel
                    doc={doc}
                    letterheadProfiles={letterheadProfiles}
                    onChange={updateActiveDoc}
                    onApplyTemplate={handleApplyTemplate}
                    onSelectLetterheadProfile={handleSelectLetterheadProfile}
                    onOpenLetterheadsManager={() => setView('letterheads')}
                    onResetDocument={handleResetDocument}
                  />
                )}
              </div>
            </aside>

            {/* Right Live A4 Preview Canvas */}
            <section
              aria-label="Live A4 letterhead preview"
              className={`min-h-0 flex-1 lg:flex lg:h-full lg:flex-col lg:overflow-hidden ${
                mobilePane === 'preview' ? 'flex flex-col min-h-[75vh]' : 'hidden'
              }`}
            >
              <LetterPreview
                doc={doc}
                onChange={updateActiveDoc}
                activeTarget={activeFormatTarget}
                onSelectBlock={handleSelectBlockFromPreview}
                onEditField={handleEditFieldFromPreview}
                onNotify={(text) => setNotice({ text, kind: 'info' })}
                selectAllSignal={previewSelectAllSignal}
                showFormattingMarks={showFormattingMarks}
              />
            </section>
          </main>
        </>
      )}

      {/* Signature Drawing Modal */}
      <SignaturePadModal
        isOpen={isSignaturePadOpen}
        onClose={() => setIsSignaturePadOpen(false)}
        onSave={handleSaveDrawnSignature}
      />

      {/* Keyboard Shortcuts Reference Modal */}
      <KeyboardShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      {/* Non-intrusive Feedback Banner */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-lg ${
            notice.kind === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-slate-200 bg-white text-slate-900'
          }`}
        >
          <PenTool className="h-3.5 w-3.5 text-[#0A5C94]" aria-hidden="true" />
          <span>{notice.text}</span>
        </div>
      )}
    </div>
  );
}
