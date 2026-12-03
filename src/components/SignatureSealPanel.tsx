import { useRef, useState } from 'react';
import { Check, PenTool, RotateCcw, Stamp, Trash2, Upload } from 'lucide-react';
import type { LetterDocument, SealInkColor } from '../types/letter';
import { loadSignatureOrSealFile, removeLightBackground } from '../utils/imageProcessing';
import { generateSealSvg, SEAL_INK_HEX, svgToDataUrl } from '../utils/sealGenerator';

interface SignatureSealPanelProps {
  doc: LetterDocument;
  onChange: (updater: (prev: LetterDocument) => LetterDocument) => void;
  onOpenSignaturePad: () => void;
  activeLetterheadName?: string;
  onOpenLetterheadsManager?: () => void;
}

const INK_OPTIONS: { id: SealInkColor; label: string }[] = [
  { id: 'navy', label: 'Navy Blue' },
  { id: 'royal', label: 'ZeeQue Blue' },
  { id: 'crimson', label: 'Crimson' },
  { id: 'emerald', label: 'Emerald' },
  { id: 'charcoal', label: 'Charcoal' },
];

export function SignatureSealPanel({
  doc,
  onChange,
  onOpenSignaturePad,
  activeLetterheadName,
  onOpenLetterheadsManager,
}: SignatureSealPanelProps) {
  const sigInputRef = useRef<HTMLInputElement | null>(null);
  const sealInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleSignatureUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    try {
      const { rawUrl, processedUrl } = await loadSignatureOrSealFile(
        file,
        doc.signature.removeWhiteBg,
        doc.signature.bgThreshold
      );

      onChange((prev) => ({
        ...prev,
        signature: {
          ...prev.signature,
          enabled: true,
          rawDataUrl: rawUrl,
          processedDataUrl: processedUrl,
        },
      }));
    } catch {
      setUploadError('Could not load signature file. Please upload a PDF, PNG, or JPG file.');
    }
  };

  const handleSignatureBgToggle = async (removeWhiteBg: boolean, threshold: number) => {
    const raw = doc.signature.rawDataUrl;
    if (!raw) {
      onChange((prev) => ({
        ...prev,
        signature: { ...prev.signature, removeWhiteBg, bgThreshold: threshold },
      }));
      return;
    }

    const processed = removeWhiteBg ? await removeLightBackground(raw, threshold) : raw;
    onChange((prev) => ({
      ...prev,
      signature: {
        ...prev.signature,
        removeWhiteBg,
        bgThreshold: threshold,
        processedDataUrl: processed,
      },
    }));
  };

  const handleSealUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    try {
      const { rawUrl, processedUrl } = await loadSignatureOrSealFile(
        file,
        doc.seal.removeWhiteBg,
        doc.seal.bgThreshold
      );

      onChange((prev) => ({
        ...prev,
        seal: {
          ...prev.seal,
          enabled: true,
          mode: 'uploaded',
          uploadedRawUrl: rawUrl,
          uploadedProcessedUrl: processedUrl,
        },
      }));
    } catch {
      setUploadError('Could not load seal file. Please upload a PDF, PNG, or JPG file.');
    }
  };

  const handleSealBgToggle = async (removeWhiteBg: boolean, threshold: number) => {
    const raw = doc.seal.uploadedRawUrl;
    if (!raw) {
      onChange((prev) => ({
        ...prev,
        seal: { ...prev.seal, removeWhiteBg, bgThreshold: threshold },
      }));
      return;
    }

    const processed = removeWhiteBg ? await removeLightBackground(raw, threshold) : raw;
    onChange((prev) => ({
      ...prev,
      seal: {
        ...prev.seal,
        removeWhiteBg,
        bgThreshold: threshold,
        uploadedProcessedUrl: processed,
      },
    }));
  };

  const activeSignaturePreview = doc.signature.removeWhiteBg
    ? doc.signature.processedDataUrl || doc.signature.rawDataUrl
    : doc.signature.rawDataUrl;

  const activeSealPreview =
    doc.seal.mode === 'generated'
      ? svgToDataUrl(generateSealSvg(doc.seal.custom))
      : doc.seal.removeWhiteBg
      ? doc.seal.uploadedProcessedUrl || doc.seal.uploadedRawUrl
      : doc.seal.uploadedRawUrl;

  return (
    <div className="space-y-6">
      {activeLetterheadName && (
        <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Saved for letterhead:{' '}
          <span className="font-semibold text-slate-900">{activeLetterheadName}</span>
        </div>
      )}

      {uploadError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {uploadError}
        </div>
      )}

      {/* Section 1: Signature Upload & Draw */}
      <section aria-labelledby="section-signature" className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="section-signature" className="font-display text-sm font-semibold text-slate-900">
              Authorized Signature
            </h2>
            <p className="text-xs text-slate-500">
              Upload a scanned signature or draw directly on screen.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onChange((prev) => {
                  const currentlyVisible = prev.signature.blockVisible !== false;
                  return {
                    ...prev,
                    signature: {
                      ...prev.signature,
                      blockVisible: !currentlyVisible,
                      enabled: !currentlyVisible ? Boolean(prev.signature.rawDataUrl) || prev.signature.enabled : prev.signature.enabled,
                    },
                  };
                })
              }
              className={`rounded-md border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                doc.signature.blockVisible !== false
                  ? 'border-red-200 bg-red-50/70 text-red-700 hover:bg-red-50'
                  : 'border-[#0A5C94] bg-[#0A5C94] text-white hover:bg-[#084A78]'
              }`}
            >
              {doc.signature.blockVisible !== false ? 'Remove Signature' : 'Add Signature'}
            </button>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer" title="Show uploaded/drawn signature image">
              <input
                type="checkbox"
                checked={doc.signature.enabled}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    signature: {
                      ...prev.signature,
                      enabled: e.target.checked,
                      blockVisible: e.target.checked ? true : prev.signature.blockVisible,
                    },
                  }))
                }
                className="rounded border-slate-300 accent-[#0A5C94]"
              />
              Image
            </label>
          </div>
        </div>

        <input
          ref={sigInputRef}
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            void handleSignatureUpload(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => sigInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5 text-[#0A5C94]" aria-hidden="true" />
            Upload (PDF/JPG/PNG)
          </button>

          <button
            type="button"
            onClick={onOpenSignaturePad}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <PenTool className="h-3.5 w-3.5 text-[#0A5C94]" aria-hidden="true" />
            Draw Signature
          </button>
        </div>

        {activeSignaturePreview ? (
          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex h-16 flex-1 items-center justify-center rounded bg-slate-50 p-2">
                <img
                  src={activeSignaturePreview}
                  alt="Uploaded signature preview"
                  className="max-h-12 w-auto object-contain"
                />
              </div>
              <button
                type="button"
                aria-label="Remove uploaded signature"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    signature: {
                      ...prev.signature,
                      rawDataUrl: null,
                      processedDataUrl: null,
                    },
                  }))
                }
                className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                <span>Remove white paper background</span>
                <input
                  type="checkbox"
                  checked={doc.signature.removeWhiteBg}
                  onChange={(e) =>
                    void handleSignatureBgToggle(e.target.checked, doc.signature.bgThreshold)
                  }
                  className="rounded border-slate-300 accent-[#0A5C94]"
                />
              </label>

              {doc.signature.removeWhiteBg && (
                <div className="flex items-center gap-3">
                  <label htmlFor="sig-bg-threshold" className="text-xs text-slate-500 whitespace-nowrap">
                    Cleanup Sensitivity
                  </label>
                  <input
                    id="sig-bg-threshold"
                    type="range"
                    min={150}
                    max={245}
                    value={doc.signature.bgThreshold}
                    onChange={(e) =>
                      void handleSignatureBgToggle(true, Number(e.target.value))
                    }
                    className="w-full accent-[#0A5C94]"
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-center text-xs text-slate-500">
            No signature image added yet. Upload a photo/PNG or click Draw Signature.
          </p>
        )}

        {/* Signature Size & Position */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="sig-width" className="text-xs font-medium text-slate-700 whitespace-nowrap">
              Signature Width
            </label>
            <div className="flex items-center gap-2 flex-1 max-w-[200px]">
              <input
                id="sig-width"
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
              <span className="w-12 text-right text-xs text-slate-600 font-mono-tabular">
                {doc.signature.widthMm}mm
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Tip: Drag signature directly on the A4 letter</span>
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  signature: { ...prev.signature, xPercent: 74, yPercent: 76 },
                }))
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0A5C94] hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset Pos
            </button>
          </div>
        </div>
      </section>

      <hr className="border-slate-200" />

      {/* Section 2: Official School Seal */}
      <section aria-labelledby="section-seal" className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="section-seal" className="font-display text-sm font-semibold text-slate-900">
              Official School Seal / Stamp
            </h2>
            <p className="text-xs text-slate-500">
              Use the customizable school seal or upload your stamp image.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                seal: { ...prev.seal, enabled: !prev.seal.enabled },
              }))
            }
            className={`rounded-md border px-2.5 py-1 text-xs font-semibold cursor-pointer shrink-0 ${
              doc.seal.enabled
                ? 'border-red-200 bg-red-50/70 text-red-700 hover:bg-red-50'
                : 'border-[#0A5C94] bg-[#0A5C94] text-white hover:bg-[#084A78]'
            }`}
          >
            {doc.seal.enabled ? 'Remove Seal' : 'Add Seal'}
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                seal: { ...prev.seal, enabled: true, mode: 'generated' },
              }))
            }
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              doc.seal.mode === 'generated'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Stamp className="h-3.5 w-3.5" aria-hidden="true" />
            Custom School Seal
          </button>
          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                seal: { ...prev.seal, enabled: true, mode: 'uploaded' },
              }))
            }
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              doc.seal.mode === 'uploaded'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Seal Image
          </button>
        </div>

        {doc.seal.mode === 'generated' ? (
          <div className="space-y-3">
            <div className="flex items-center gap-4 rounded-lg border border-slate-200 bg-white p-3">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded bg-slate-50 p-1.5">
                {activeSealPreview && (
                  <img
                    src={activeSealPreview}
                    alt="Generated school seal preview"
                    className="h-full w-full object-contain"
                  />
                )}
              </div>

              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-600">Shape:</span>
                  {(['circle', 'oval'] as const).map((shape) => (
                    <button
                      key={shape}
                      type="button"
                      onClick={() =>
                        onChange((prev) => ({
                          ...prev,
                          seal: {
                            ...prev.seal,
                            custom: { ...prev.seal.custom, shape },
                          },
                        }))
                      }
                      className={`rounded px-2.5 py-1 text-xs font-medium capitalize border cursor-pointer ${
                        doc.seal.custom.shape === shape
                          ? 'border-[#0A5C94] bg-blue-50 text-[#0A5C94]'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {shape}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {INK_OPTIONS.map((ink) => {
                    const selected = doc.seal.custom.inkColor === ink.id;
                    return (
                      <button
                        key={ink.id}
                        type="button"
                        aria-label={`Seal ink color: ${ink.label}`}
                        title={ink.label}
                        onClick={() =>
                          onChange((prev) => ({
                            ...prev,
                            seal: {
                              ...prev.seal,
                              custom: { ...prev.seal.custom, inkColor: ink.id },
                            },
                          }))
                        }
                        style={{ backgroundColor: SEAL_INK_HEX[ink.id] }}
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-white transition-transform cursor-pointer ${
                          selected ? 'ring-2 ring-offset-2 ring-slate-900 scale-105' : ''
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label htmlFor="seal-top-arc" className="mb-1 block text-xs font-medium text-slate-700">
                  Top Ring Text
                </label>
                <input
                  id="seal-top-arc"
                  type="text"
                  value={doc.seal.custom.topArc}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      seal: {
                        ...prev.seal,
                        custom: { ...prev.seal.custom, topArc: e.target.value },
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0A5C94] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="seal-bottom-arc" className="mb-1 block text-xs font-medium text-slate-700">
                  Bottom Ring Text
                </label>
                <input
                  id="seal-bottom-arc"
                  type="text"
                  value={doc.seal.custom.bottomArc}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      seal: {
                        ...prev.seal,
                        custom: { ...prev.seal.custom, bottomArc: e.target.value },
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0A5C94] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="seal-center-top" className="mb-1 block text-xs font-medium text-slate-700">
                  Center Line 1
                </label>
                <input
                  id="seal-center-top"
                  type="text"
                  value={doc.seal.custom.centerTop}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      seal: {
                        ...prev.seal,
                        custom: { ...prev.seal.custom, centerTop: e.target.value },
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0A5C94] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="seal-center-bottom" className="mb-1 block text-xs font-medium text-slate-700">
                  Center Line 2
                </label>
                <input
                  id="seal-center-bottom"
                  type="text"
                  value={doc.seal.custom.centerBottom}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      seal: {
                        ...prev.seal,
                        custom: { ...prev.seal.custom, centerBottom: e.target.value },
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0A5C94] focus:outline-none"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <input
              ref={sealInputRef}
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={(e) => {
                void handleSealUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => sealInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5 text-[#0A5C94]" aria-hidden="true" />
              Upload Seal (PDF / JPG / PNG)
            </button>

            {doc.seal.uploadedRawUrl ? (
              <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex h-16 flex-1 items-center justify-center rounded bg-slate-50 p-1.5">
                    {activeSealPreview && (
                      <img
                        src={activeSealPreview}
                        alt="Uploaded seal preview"
                        className="max-h-14 w-auto object-contain"
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="Remove uploaded seal"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        seal: {
                          ...prev.seal,
                          uploadedRawUrl: null,
                          uploadedProcessedUrl: null,
                        },
                      }))
                    }
                    className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                  <span>Remove white paper background</span>
                  <input
                    type="checkbox"
                    checked={doc.seal.removeWhiteBg}
                    onChange={(e) =>
                      void handleSealBgToggle(e.target.checked, doc.seal.bgThreshold)
                    }
                    className="rounded border-slate-300 accent-[#0A5C94]"
                  />
                </label>

                {doc.seal.removeWhiteBg && (
                  <div className="flex items-center gap-3">
                    <label htmlFor="seal-bg-threshold" className="text-xs text-slate-500 whitespace-nowrap">
                      Cleanup Sensitivity
                    </label>
                    <input
                      id="seal-bg-threshold"
                      type="range"
                      min={150}
                      max={245}
                      value={doc.seal.bgThreshold}
                      onChange={(e) =>
                        void handleSealBgToggle(true, Number(e.target.value))
                      }
                      className="w-full accent-[#0A5C94]"
                    />
                  </div>
                )}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-center text-xs text-slate-500">
                Upload a PDF, PNG, or JPG of your school rubber stamp.
              </p>
            )}
          </div>
        )}

        {/* Seal Size, Tilt & Opacity */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="seal-size" className="text-xs font-medium text-slate-700 whitespace-nowrap">
              Seal Size
            </label>
            <div className="flex items-center gap-2 flex-1 max-w-[200px]">
              <input
                id="seal-size"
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
              <span className="w-12 text-right text-xs text-slate-600 font-mono-tabular">
                {doc.seal.sizeMm}mm
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <label htmlFor="seal-tilt" className="text-xs font-medium text-slate-700 whitespace-nowrap">
              Stamp Tilt
            </label>
            <div className="flex items-center gap-2 flex-1 max-w-[200px]">
              <input
                id="seal-tilt"
                type="range"
                min={-30}
                max={30}
                value={doc.seal.rotationDeg}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    seal: { ...prev.seal, rotationDeg: Number(e.target.value) },
                  }))
                }
                className="w-full accent-[#0A5C94]"
              />
              <span className="w-12 text-right text-xs text-slate-600 font-mono-tabular">
                {doc.seal.rotationDeg}°
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <label htmlFor="seal-opacity" className="text-xs font-medium text-slate-700 whitespace-nowrap">
              Ink Opacity
            </label>
            <div className="flex items-center gap-2 flex-1 max-w-[200px]">
              <input
                id="seal-opacity"
                type="range"
                min={40}
                max={100}
                value={Math.round(doc.seal.opacity * 100)}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    seal: { ...prev.seal, opacity: Number(e.target.value) / 100 },
                  }))
                }
                className="w-full accent-[#0A5C94]"
              />
              <span className="w-12 text-right text-xs text-slate-600 font-mono-tabular">
                {Math.round(doc.seal.opacity * 100)}%
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Drag the seal anywhere on the A4 preview</span>
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  seal: { ...prev.seal, xPercent: 46, yPercent: 78, rotationDeg: -8 },
                }))
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0A5C94] hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset Pos
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
