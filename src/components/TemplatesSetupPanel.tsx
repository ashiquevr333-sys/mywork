import { useRef, useState } from 'react';
import { FileText, RotateCcw, Upload } from 'lucide-react';
import { LETTER_TEMPLATES, OFFICIAL_LETTERHEAD_URL } from '../data/templates';
import type { LetterDocument, LetterheadProfile, LetterTemplate } from '../types/letter';
import { readFileAsDataUrl, renderPdfFirstPageToDataUrl } from '../utils/imageProcessing';
import { MAX_LETTERHEAD_PROFILES } from '../utils/letterheadProfiles';

interface TemplatesSetupPanelProps {
  doc: LetterDocument;
  letterheadProfiles: LetterheadProfile[];
  onChange: (updater: (prev: LetterDocument) => LetterDocument) => void;
  onApplyTemplate: (template: LetterTemplate) => void;
  onSelectLetterheadProfile: (profileId: string) => void;
  onOpenLetterheadsManager: () => void;
  onResetDocument: () => void;
}

export function TemplatesSetupPanel({
  doc,
  letterheadProfiles,
  onChange,
  onApplyTemplate,
  onSelectLetterheadProfile,
  onOpenLetterheadsManager,
  onResetDocument,
}: TemplatesSetupPanelProps) {
  const letterheadInputRef = useRef<HTMLInputElement | null>(null);
  const [isLoadingPdf, setIsLoadingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLetterheadUpload = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setIsLoadingPdf(true);

    try {
      let imageUrl: string;
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        imageUrl = await renderPdfFirstPageToDataUrl(file);
      } else {
        imageUrl = await readFileAsDataUrl(file);
      }

      onChange((prev) => ({
        ...prev,
        letterhead: {
          mode: 'custom',
          imageUrl,
          fileName: file.name,
        },
      }));
    } catch {
      setErrorMsg('Unable to load that letterhead file. Please choose a PDF, PNG, or JPG.');
    } finally {
      setIsLoadingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section 1: School Letter Templates */}
      <section aria-labelledby="section-templates" className="space-y-3">
        <div>
          <h2 id="section-templates" className="font-display text-sm font-semibold text-slate-900">
            Ready-to-Use School Templates
          </h2>
          <p className="text-xs text-slate-500">
            Load a template without losing your uploaded signature or seal.
          </p>
        </div>

        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {LETTER_TEMPLATES.map((tpl) => {
            const isCurrent = doc.templateId === tpl.id;
            return (
              <div
                key={tpl.id}
                className="flex items-start justify-between gap-3 p-3 transition-colors hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{tpl.category}</span>
                    {isCurrent && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#0A5C94]">Selected</span>
                      </>
                    )}
                  </div>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900">{tpl.name}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{tpl.description}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onApplyTemplate(tpl)}
                  className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-[#0A5C94] hover:text-[#0A5C94] cursor-pointer whitespace-nowrap"
                >
                  Use
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <hr className="border-slate-200" />

      {/* Section 2: Letterhead Source */}
      <section aria-labelledby="section-letterhead" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-letterhead" className="font-display text-sm font-semibold text-slate-900">
            School Letterhead Background ({letterheadProfiles.length}/{MAX_LETTERHEAD_PROFILES})
          </h2>
          <button
            type="button"
            onClick={onOpenLetterheadsManager}
            className="text-xs font-semibold text-[#0A5C94] hover:underline cursor-pointer whitespace-nowrap"
          >
            Manage 5 Letterheads
          </button>
        </div>

        {letterheadProfiles.length > 0 && (
          <div className="grid grid-cols-1 gap-1.5">
            {letterheadProfiles.map((profile, idx) => {
              const isSelected = doc.letterheadProfileId === profile.id;
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => onSelectLetterheadProfile(profile.id)}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#0A5C94] bg-blue-50/70 text-[#0A5C94] font-semibold'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">
                    {idx + 1}. {profile.name}
                  </span>
                  <span className="shrink-0 text-[11px] font-normal text-slate-500">
                    {isSelected ? 'Active' : 'Use'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {errorMsg}
          </div>
        )}

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3">
          <div className="flex items-center gap-2.5">
            <FileText className="h-4 w-4 shrink-0 text-[#0A5C94]" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900">
                {doc.letterhead.fileName}
              </p>
              <p className="text-xs text-slate-500">
                {doc.letterhead.mode === 'official'
                  ? 'ZeeQue Preschool Network A4 Letterhead'
                  : 'Custom uploaded letterhead'}
              </p>
            </div>
          </div>

          <input
            ref={letterheadInputRef}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              void handleLetterheadUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isLoadingPdf}
              onClick={() => letterheadInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 text-[#0A5C94]" aria-hidden="true" />
              {isLoadingPdf ? 'Rendering PDF...' : 'Upload Different Letterhead (PDF/Image)'}
            </button>

            {doc.letterhead.imageUrl && (
              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    letterhead: {
                      mode: 'custom',
                      imageUrl: '',
                      fileName: 'Blank A4 Paper',
                    },
                    margins: { topMm: 22, bottomMm: 24, leftMm: 20, rightMm: 20 },
                  }))
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5 text-[#0A5C94]" aria-hidden="true" />
                Use Blank A4 Paper
              </button>
            )}

            {doc.letterhead.mode === 'custom' && (
              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    letterhead: {
                      mode: 'official',
                      imageUrl: OFFICIAL_LETTERHEAD_URL,
                      fileName: 'ZeeQue Preschool Network Official Letterhead.pdf',
                    },
                  }))
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0A5C94] hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Restore ZeeQue Letterhead
              </button>
            )}
          </div>
        </div>
      </section>

      <hr className="border-slate-200" />

      {/* Section 3: A4 Safe Print Margins */}
      <section aria-labelledby="section-margins" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="section-margins" className="font-display text-sm font-semibold text-slate-900">
            Letterhead Safe Margins
          </h2>
          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                margins: { topMm: 46, bottomMm: 38, leftMm: 20, rightMm: 20 },
              }))
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-[#0A5C94] hover:underline cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Default Margins
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {(
            [
              { key: 'topMm', label: 'Top Clearance', min: 20, max: 80 },
              { key: 'bottomMm', label: 'Bottom Clearance', min: 20, max: 70 },
              { key: 'leftMm', label: 'Left Margin', min: 10, max: 40 },
              { key: 'rightMm', label: 'Right Margin', min: 10, max: 40 },
            ] as const
          ).map((item) => (
            <div key={item.key}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <label htmlFor={`margin-${item.key}`} className="font-medium text-slate-700">
                  {item.label}
                </label>
                <span className="text-slate-500 font-mono-tabular">{doc.margins[item.key]}mm</span>
              </div>
              <input
                id={`margin-${item.key}`}
                type="range"
                min={item.min}
                max={item.max}
                value={doc.margins[item.key]}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    margins: {
                      ...prev.margins,
                      [item.key]: Number(e.target.value),
                    },
                  }))
                }
                className="w-full accent-[#0A5C94]"
              />
            </div>
          ))}
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={onResetDocument}
            className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
          >
            Reset Entire Draft to Default
          </button>
        </div>
      </section>
    </div>
  );
}
