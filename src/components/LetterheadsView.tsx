import { useRef, useState } from 'react';
import {
  FileText,
  PenTool,
  Plus,
  RotateCcw,
  Stamp,
  Trash2,
  Upload,
} from 'lucide-react';
import type { LetterheadProfile } from '../types/letter';
import {
  loadSignatureOrSealFile,
  readFileAsDataUrl,
  renderPdfFirstPageToDataUrl,
} from '../utils/imageProcessing';
import { MAX_LETTERHEAD_PROFILES } from '../utils/letterheadProfiles';
import { generateSealSvg, svgToDataUrl } from '../utils/sealGenerator';

interface LetterheadsViewProps {
  profiles: LetterheadProfile[];
  onAddProfile: (input: { name: string; imageUrl: string; fileName: string }) => void;
  onRenameProfile: (id: string, name: string) => void;
  onReplaceBackground: (id: string, imageUrl: string, fileName: string) => void;
  onUpdateSignature: (id: string, rawUrl: string, processedUrl: string) => void;
  onClearSignature: (id: string) => void;
  onUpdateSealUpload: (id: string, rawUrl: string, processedUrl: string) => void;
  onResetSealToCustom: (id: string) => void;
  onConfigureSignSeal: (profile: LetterheadProfile) => void;
  onUseForNewLetter: (profile: LetterheadProfile) => void;
  onDeleteProfile: (id: string) => void;
}

export function LetterheadsView({
  profiles,
  onAddProfile,
  onRenameProfile,
  onReplaceBackground,
  onUpdateSignature,
  onClearSignature,
  onUpdateSealUpload,
  onResetSealToCustom,
  onConfigureSignSeal,
  onUseForNewLetter,
  onDeleteProfile,
}: LetterheadsViewProps) {
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const sigInputRef = useRef<HTMLInputElement | null>(null);
  const sealInputRef = useRef<HTMLInputElement | null>(null);

  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [sigTargetId, setSigTargetId] = useState<string | null>(null);
  const [sealTargetId, setSealTargetId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const canAddMore = profiles.length < MAX_LETTERHEAD_PROFILES;

  const parseUploadedBackground = async (file: File): Promise<string> => {
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      return renderPdfFirstPageToDataUrl(file);
    }
    return readFileAsDataUrl(file);
  };

  const handleAddFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setIsLoadingFile(true);
    try {
      const imageUrl = await parseUploadedBackground(file);
      const fallbackName =
        newName.trim() ||
        file.name.replace(/\.[^/.]+$/, '') ||
        `School Letterhead ${profiles.length + 1}`;
      onAddProfile({
        name: fallbackName,
        imageUrl,
        fileName: file.name,
      });
      setNewName('');
    } catch {
      setErrorMsg('Could not load that letterhead file. Please upload a PDF, PNG, JPG, or WEBP.');
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleReplaceFile = async (file: File | undefined) => {
    const targetId = replaceTargetId;
    setReplaceTargetId(null);
    if (!file || !targetId) return;
    setErrorMsg(null);
    setIsLoadingFile(true);
    try {
      const imageUrl = await parseUploadedBackground(file);
      onReplaceBackground(targetId, imageUrl, file.name);
    } catch {
      setErrorMsg('Could not replace letterhead background. Please choose a valid PDF, PNG, or JPG.');
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleUploadSignatureForProfile = async (file: File | undefined) => {
    const targetId = sigTargetId;
    setSigTargetId(null);
    if (!file || !targetId) return;
    const profile = profiles.find((p) => p.id === targetId);
    if (!profile) return;

    setErrorMsg(null);
    setIsLoadingFile(true);
    try {
      const { rawUrl, processedUrl } = await loadSignatureOrSealFile(
        file,
        profile.signature.removeWhiteBg,
        profile.signature.bgThreshold
      );
      onUpdateSignature(targetId, rawUrl, processedUrl);
    } catch {
      setErrorMsg('Could not load signature file. Please upload a PDF, PNG, or JPG.');
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleUploadSealForProfile = async (file: File | undefined) => {
    const targetId = sealTargetId;
    setSealTargetId(null);
    if (!file || !targetId) return;
    const profile = profiles.find((p) => p.id === targetId);
    if (!profile) return;

    setErrorMsg(null);
    setIsLoadingFile(true);
    try {
      const { rawUrl, processedUrl } = await loadSignatureOrSealFile(
        file,
        profile.seal.removeWhiteBg,
        profile.seal.bgThreshold
      );
      onUpdateSealUpload(targetId, rawUrl, processedUrl);
    } catch {
      setErrorMsg('Could not load official seal file. Please upload a PDF, PNG, or JPG.');
    } finally {
      setIsLoadingFile(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F4F6F8]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8 space-y-6">
        {/* Header */}
        <div className="border-b border-slate-200 pb-5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            School Letterheads
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-500">
            <span className="font-mono-tabular font-semibold text-slate-700">
              {profiles.length} of {MAX_LETTERHEAD_PROFILES} Letterheads
            </span>
            <span aria-hidden="true">·</span>
            <span>Upload Background, Signature & Official Seal (PDF, JPG, PNG) per letterhead</span>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
          >
            {errorMsg}
          </div>
        )}

        {/* Shared Hidden File Inputs for Card Direct Uploads (PDF, PNG, JPG, WEBP, SVG) */}
        <input
          ref={replaceInputRef}
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            void handleReplaceFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <input
          ref={sigInputRef}
          data-testid="card-signature-file-input"
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            void handleUploadSignatureForProfile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <input
          ref={sealInputRef}
          data-testid="card-seal-file-input"
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            void handleUploadSealForProfile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {/* Add Letterhead Slot Card (up to 5) */}
        <section
          aria-labelledby="add-letterhead-heading"
          className="rounded-xl border border-slate-200 bg-white p-5"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-1">
              <h2
                id="add-letterhead-heading"
                className="font-display text-base font-semibold text-slate-900"
              >
                {canAddMore
                  ? `Add School Letterhead Background (Slot ${profiles.length + 1} of ${MAX_LETTERHEAD_PROFILES})`
                  : `All ${MAX_LETTERHEAD_PROFILES} Letterhead Slots Used`}
              </h2>
              <p className="text-xs text-slate-500">
                {canAddMore
                  ? 'Upload up to 5 PDF or image letterheads, each with its own Signature and Official School Seal.'
                  : 'Remove an existing letterhead below if you want to upload a different background.'}
              </p>
            </div>

            {canAddMore && (
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                <div>
                  <label
                    htmlFor="new-letterhead-name"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Letterhead Name
                  </label>
                  <input
                    id="new-letterhead-name"
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addInputRef.current?.click();
                      }
                    }}
                    placeholder={`e.g., Branch Campus ${profiles.length + 1}`}
                    className="w-full sm:w-52 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0A5C94] focus:outline-none focus:ring-2 focus:ring-[#0A5C94]/20"
                  />
                </div>

                <input
                  ref={addInputRef}
                  id="add-letterhead-file"
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    void handleAddFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isLoadingFile}
                    onClick={() => addInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0A5C94] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#084A78] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {isLoadingFile ? 'Loading...' : 'Upload Background'}
                  </button>
                  <button
                    type="button"
                    data-testid="add-blank-a4-btn"
                    disabled={isLoadingFile}
                    onClick={() => {
                      const cleanName = newName.trim() || `Blank A4 Letterhead ${profiles.length + 1}`;
                      onAddProfile({
                        name: cleanName,
                        imageUrl: '',
                        fileName: 'Blank A4 Paper',
                      });
                      setNewName('');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileText className="h-4 w-4 text-[#0A5C94]" aria-hidden="true" />
                    Blank A4 Paper
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Configured Letterheads Grid */}
        <section
          aria-label="Configured letterheads"
          className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
        >
          {profiles.map((profile, idx) => {
            const sigPreview = profile.signature.removeWhiteBg
              ? profile.signature.processedDataUrl || profile.signature.rawDataUrl
              : profile.signature.rawDataUrl;

            const sealPreview = !profile.seal.enabled
              ? null
              : profile.seal.mode === 'generated'
              ? svgToDataUrl(generateSealSvg(profile.seal.custom))
              : profile.seal.removeWhiteBg
              ? profile.seal.uploadedProcessedUrl || profile.seal.uploadedRawUrl
              : profile.seal.uploadedRawUrl;

            const isConfirmingDelete = confirmDeleteId === profile.id;

            return (
              <article
                key={profile.id}
                data-testid={`letterhead-card-${idx + 1}`}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 space-y-4"
              >
                {/* Card Header */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-[#0A5C94]">
                      Letterhead {idx + 1} of {MAX_LETTERHEAD_PROFILES}
                    </span>

                    {profiles.length > 1 &&
                      (isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProfile(profile.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Remove ${profile.name}`}
                          onClick={() => setConfirmDeleteId(profile.id)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ))}
                  </div>

                  <div>
                    <label htmlFor={`lh-name-${profile.id}`} className="sr-only">
                      Letterhead {idx + 1} Name
                    </label>
                    <input
                      id={`lh-name-${profile.id}`}
                      type="text"
                      value={profile.name}
                      onChange={(e) => onRenameProfile(profile.id, e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-semibold text-slate-900 focus:border-[#0A5C94] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Background + Separate Signature & Seal Preview + Direct Upload Controls */}
                <div className="flex items-start gap-3.5">
                  <div className="w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white aspect-[210/297]">
                    {profile.letterhead.imageUrl ? (
                      <img
                        src={profile.letterhead.imageUrl}
                        alt={`${profile.name} background`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-white p-2 text-center">
                        <FileText className="h-5 w-5 text-slate-300" aria-hidden="true" />
                        <span className="text-[10px] font-medium text-slate-400">Blank A4</span>
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                      <FileText className="h-3.5 w-3.5 text-[#0A5C94] shrink-0" aria-hidden="true" />
                      <span className="truncate">{profile.letterhead.fileName}</span>
                    </div>

                    {/* Separate Signature Block with Direct PDF/JPG/PNG Upload */}
                    <div className="rounded-lg bg-slate-50 p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                          <PenTool className="h-3 w-3 text-[#0A5C94]" aria-hidden="true" />
                          Signature
                        </span>
                        <span className="text-[11px] text-slate-500 truncate">
                          {profile.signature.signatoryName || 'Unassigned'}
                        </span>
                      </div>

                      <div className="flex h-9 items-center justify-center rounded bg-white px-2">
                        {profile.signature.enabled && sigPreview ? (
                          <img
                            src={sigPreview}
                            alt={`Signature for ${profile.name}`}
                            className="max-h-7 w-auto object-contain"
                          />
                        ) : (
                          <span className="text-[11px] text-slate-400">No signature image</span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          disabled={isLoadingFile}
                          aria-label={`Upload signature for ${profile.name}`}
                          onClick={() => {
                            setSigTargetId(profile.id);
                            sigInputRef.current?.click();
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#0A5C94] hover:text-[#0A5C94] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <Upload className="h-3 w-3 text-[#0A5C94]" aria-hidden="true" />
                          Add PDF / JPG / PNG
                        </button>
                        {sigPreview && (
                          <button
                            type="button"
                            aria-label={`Remove signature for ${profile.name}`}
                            onClick={() => onClearSignature(profile.id)}
                            className="rounded border border-slate-200 bg-white p-1 text-slate-400 hover:border-red-200 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Separate Official School Seal Block with Direct PDF/JPG/PNG Upload */}
                    <div className="rounded-lg bg-slate-50 p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                          <Stamp className="h-3 w-3 text-[#0A5C94]" aria-hidden="true" />
                          Official Seal
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {!profile.seal.enabled
                            ? 'Off'
                            : profile.seal.mode === 'generated'
                            ? 'Custom Seal'
                            : 'Uploaded Seal'}
                        </span>
                      </div>

                      <div className="flex h-10 items-center justify-center rounded bg-white px-2">
                        {sealPreview ? (
                          <img
                            src={sealPreview}
                            alt={`Official seal for ${profile.name}`}
                            className="max-h-9 w-auto object-contain"
                          />
                        ) : (
                          <span className="text-[11px] text-slate-400">No seal enabled</span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          disabled={isLoadingFile}
                          aria-label={`Upload official seal for ${profile.name}`}
                          onClick={() => {
                            setSealTargetId(profile.id);
                            sealInputRef.current?.click();
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#0A5C94] hover:text-[#0A5C94] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <Upload className="h-3 w-3 text-[#0A5C94]" aria-hidden="true" />
                          Add PDF / JPG / PNG
                        </button>
                        {profile.seal.mode === 'uploaded' && (
                          <button
                            type="button"
                            title="Use custom text seal"
                            aria-label={`Reset to custom seal for ${profile.name}`}
                            onClick={() => onResetSealToCustom(profile.id)}
                            className="rounded border border-slate-200 bg-white p-1 text-slate-400 hover:border-[#0A5C94] hover:text-[#0A5C94] cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isLoadingFile}
                      onClick={() => {
                        setReplaceTargetId(profile.id);
                        replaceInputRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#0A5C94]" aria-hidden="true" />
                      Change BG
                    </button>

                    <button
                      type="button"
                      onClick={() => onConfigureSignSeal(profile)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-[#0A5C94] hover:text-[#0A5C94] cursor-pointer whitespace-nowrap"
                    >
                      <Stamp className="h-3.5 w-3.5 text-[#0A5C94]" aria-hidden="true" />
                      Sign & Seal
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onUseForNewLetter(profile)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0A5C94] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#084A78] cursor-pointer whitespace-nowrap"
                  >
                    Write Letter
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </div>
  );
}
