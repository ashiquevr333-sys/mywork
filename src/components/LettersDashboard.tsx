import { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Download,
  FileEdit,
  FileText,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { LETTER_TEMPLATES } from '../data/templates';
import type { LetterTemplate, SavedLetterRecord } from '../types/letter';
import { formatLetterDate } from '../utils/letterLayout';
import {
  filterSavedLetters,
  formatSavedTimestamp,
  getTemplateCategory,
} from '../utils/letterLibrary';

interface LettersDashboardProps {
  records: SavedLetterRecord[];
  exportingId: string | null;
  selectAllSignal?: number;
  onAddLetter: () => void;
  onStartFromTemplate: (template: LetterTemplate) => void;
  onEditLetter: (record: SavedLetterRecord) => void;
  onDownloadPdf: (record: SavedLetterRecord) => void;
  onDuplicateLetter: (id: string) => void;
  onDeleteLetter: (id: string) => void;
  onDeleteLetters: (ids: string[]) => void;
}

const CATEGORY_FILTERS = ['All', 'Circular', 'Certificate', 'Accounts', 'Admissions', 'Blank'];

export function LettersDashboard({
  records,
  exportingId,
  selectAllSignal = 0,
  onAddLetter,
  onStartFromTemplate,
  onEditLetter,
  onDownloadPdf,
  onDuplicateLetter,
  onDeleteLetter,
  onDeleteLetters,
}: LettersDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const filteredRecords = useMemo(
    () => filterSavedLetters(records, searchQuery, categoryFilter),
    [records, searchQuery, categoryFilter]
  );

  const activeSelectedIds = useMemo(() => {
    const valid = new Set(records.map((r) => r.id));
    return selectedIds.filter((id) => valid.has(id));
  }, [records, selectedIds]);

  const allFilteredSelected =
    filteredRecords.length > 0 &&
    filteredRecords.every((r) => activeSelectedIds.includes(r.id));

  useEffect(() => {
    if (selectAllSignal > 0) {
      setSelectedIds(filteredRecords.map((r) => r.id));
    }
  }, [selectAllSignal]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable) &&
        (target as HTMLInputElement).type !== 'checkbox';
      if (isTextInput) return;

      if (e.key === 'Escape' && activeSelectedIds.length > 0) {
        e.preventDefault();
        setSelectedIds([]);
        return;
      }

      if ((e.key === 'Backspace' || e.key === 'Delete') && activeSelectedIds.length > 0) {
        e.preventDefault();
        onDeleteLetters(activeSelectedIds);
        setSelectedIds([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSelectedIds, onDeleteLetters]);

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredRecords.map((r) => r.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const signedCount = useMemo(
    () =>
      records.filter(
        (r) => r.document.signature.enabled && Boolean(r.document.signature.rawDataUrl)
      ).length,
    [records]
  );

  return (
    <div className="flex-1 overflow-y-auto bg-[#F4F6F8]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8 space-y-8">
        {/* Header & Clean Metadata Summary */}
        <div className="border-b border-slate-200 pb-5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Official School Letters
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-500">
            <span>ZeeQue Preschool Network</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {records.length} {records.length === 1 ? 'Saved Letter' : 'Saved Letters'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{signedCount} Signed</span>
            <span aria-hidden="true">·</span>
            <span>A4 Official Letterhead</span>
          </div>
        </div>

        {/* Search & Category Filter Row */}
        <section aria-label="Saved letters directory" className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="dashboard-search-input"
                type="search"
                aria-label="Search saved letters"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    if (searchQuery) {
                      e.preventDefault();
                      setSearchQuery('');
                    } else {
                      e.currentTarget.blur();
                    }
                  }
                }}
                placeholder="Search by subject heading, reference no., or recipient... (/)"
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0A5C94] focus:outline-none focus:ring-2 focus:ring-[#0A5C94]/20"
              />
            </div>

            <div
              role="group"
              aria-label="Filter letters by type"
              className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
            >
              {CATEGORY_FILTERS.map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {activeSelectedIds.length > 0 && (
            <div
              data-testid="dashboard-bulk-bar"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#0A5C94]/30 bg-blue-50/80 px-4 py-2.5 text-xs"
            >
              <span className="font-semibold text-[#0A5C94]">
                {activeSelectedIds.length}{' '}
                {activeSelectedIds.length === 1 ? 'letter' : 'letters'} selected · Press Backspace or Delete to remove
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="dashboard-delete-selected"
                  onClick={() => {
                    onDeleteLetters(activeSelectedIds);
                    setSelectedIds([]);
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete Selected
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Saved Letters List (Mobile Cards + Desktop Data Table) */}
          {records.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
              <FileText className="mx-auto h-9 w-9 text-slate-300" aria-hidden="true" />
              <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
                No saved letters yet
              </h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                Click Add Letter to compose a circular, certificate, or official correspondence on
                the ZeeQue Preschool Network letterhead.
              </p>
              <button
                type="button"
                onClick={onAddLetter}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#0A5C94] px-4 py-2 text-sm font-semibold text-white hover:bg-[#084A78] cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Letter
              </button>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
              <h2 className="font-display text-base font-semibold text-slate-900">
                No matching letters found
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Try clearing your search query or switching back to All categories.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('All');
                }}
                className="mt-4 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <>
              {/* Mobile List (< 640px) */}
              <div className="space-y-3 sm:hidden">
                {filteredRecords.map((record) => {
                  const d = record.document;
                  const category = getTemplateCategory(d.templateId);
                  const formattedDate = d.showDate
                    ? formatLetterDate(d.dateIso, d.dateFormat)
                    : 'No date';
                  const hasSig = d.signature.enabled && Boolean(d.signature.rawDataUrl);
                  const isConfirmingDelete = confirmDeleteId === record.id;
                  const isExportingThis = exportingId === record.id;

                  return (
                    <article
                      key={record.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-mono-tabular font-semibold text-slate-900">
                          {d.showRefNumber && d.refNumber.trim() ? d.refNumber.trim() : 'No Ref'}
                        </span>
                        <span className="font-mono-tabular">{formattedDate}</span>
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={() => onEditLetter(record)}
                          className="text-left text-sm font-semibold text-slate-900 hover:text-[#0A5C94] cursor-pointer"
                        >
                          {d.subjectHeading.trim() || 'Untitled Letter'}
                        </button>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span>{category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{hasSig ? 'Signature attached' : 'No signature'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{d.seal.enabled ? 'Seal included' : 'No seal'}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                        {isConfirmingDelete ? (
                          <div className="flex w-full items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteLetter(record.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onEditLetter(record)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-[#0A5C94] hover:text-[#0A5C94] cursor-pointer"
                              >
                                <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={isExportingThis}
                                onClick={() => onDownloadPdf(record)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A5C94] hover:bg-blue-50 disabled:opacity-50 cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                {isExportingThis ? 'PDF...' : 'PDF'}
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onDuplicateLetter(record.id)}
                                aria-label={`Duplicate ${d.subjectHeading || 'letter'}`}
                                className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(record.id)}
                                aria-label={`Delete ${d.subjectHeading || 'letter'}`}
                                className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Desktop / Tablet Data Table (>= 640px) */}
              <div className="hidden sm:block overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th scope="col" className="w-10 py-3 pl-4 pr-2">
                          <input
                            type="checkbox"
                            data-testid="dashboard-select-all"
                            aria-label="Select all letters"
                            checked={allFilteredSelected}
                            onChange={toggleSelectAll}
                            className="h-4 w-4 rounded border-slate-300 accent-[#0A5C94] cursor-pointer"
                          />
                        </th>
                        <th scope="col" className="py-3 pl-2 pr-4 whitespace-nowrap">
                          Ref. No. & Date
                        </th>
                        <th scope="col" className="py-3 px-4">
                          Subject Heading & Details
                        </th>
                        <th scope="col" className="py-3 px-4 whitespace-nowrap hidden md:table-cell">
                          Signatory
                        </th>
                        <th scope="col" className="py-3 px-4 whitespace-nowrap">
                          Saved
                        </th>
                        <th scope="col" className="py-3 pl-4 pr-5 text-right whitespace-nowrap">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {filteredRecords.map((record) => {
                        const d = record.document;
                        const category = getTemplateCategory(d.templateId);
                        const formattedDate = d.showDate
                          ? formatLetterDate(d.dateIso, d.dateFormat)
                          : 'No date';
                        const recipientLine =
                          d.recipientBlock
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .slice(0, 2)
                            .join(' ') || 'General Correspondence';
                        const hasSig = d.signature.enabled && Boolean(d.signature.rawDataUrl);
                        const isConfirmingDelete = confirmDeleteId === record.id;
                        const isExportingThis = exportingId === record.id;
                        const isSelected = activeSelectedIds.includes(record.id);

                        return (
                          <tr
                            key={record.id}
                            onKeyDown={(e) => {
                              if (
                                activeSelectedIds.length === 0 &&
                                (e.key === 'Delete' || e.key === 'Backspace') &&
                                !(e.target instanceof HTMLInputElement && e.target.type !== 'checkbox')
                              ) {
                                e.preventDefault();
                                setConfirmDeleteId(record.id);
                              }
                            }}
                            className={`transition-colors ${
                              isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/80'
                            }`}
                          >
                            <td className="py-3.5 pl-4 pr-2 align-top">
                              <input
                                type="checkbox"
                                data-testid="dashboard-select-row"
                                aria-label={`Select ${d.subjectHeading || 'letter'}`}
                                checked={isSelected}
                                onChange={() => toggleSelectOne(record.id)}
                                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#0A5C94] cursor-pointer"
                              />
                            </td>
                            <td className="py-3.5 pl-2 pr-4 align-top whitespace-nowrap">
                              <div className="font-mono-tabular text-xs font-semibold text-slate-900">
                                {d.showRefNumber && d.refNumber.trim() ? d.refNumber.trim() : '—'}
                              </div>
                              <div className="mt-0.5 font-mono-tabular text-xs text-slate-500">
                                {formattedDate}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 align-top max-w-md">
                              <button
                                type="button"
                                onClick={() => onEditLetter(record)}
                                className="text-left font-semibold text-slate-900 hover:text-[#0A5C94] hover:underline cursor-pointer line-clamp-1"
                              >
                                {d.subjectHeading.trim() || 'Untitled Letter'}
                              </button>
                              <p className="mt-0.5 text-xs text-slate-600 line-clamp-1">
                                {recipientLine}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                <span>{category}</span>
                                <span aria-hidden="true">·</span>
                                <span>{hasSig ? 'Signature attached' : 'No signature'}</span>
                                <span aria-hidden="true">·</span>
                                <span>{d.seal.enabled ? 'Seal included' : 'No seal'}</span>
                              </div>
                            </td>

                            <td className="py-3.5 px-4 align-top whitespace-nowrap hidden md:table-cell">
                              <div className="text-xs font-medium text-slate-800">
                                {d.signature.signatoryName || '—'}
                              </div>
                              <div className="mt-0.5 text-xs text-slate-500 max-w-[180px] truncate">
                                {d.signature.signatoryRole || ''}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 align-top whitespace-nowrap font-mono-tabular text-xs text-slate-500">
                              {formatSavedTimestamp(record.updatedAt)}
                            </td>

                            <td className="py-3.5 pl-4 pr-5 align-top text-right whitespace-nowrap">
                              {isConfirmingDelete ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteLetter(record.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                                  >
                                    Confirm Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onEditLetter(record)}
                                    aria-label={`Edit ${d.subjectHeading || 'letter'}`}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-[#0A5C94] hover:text-[#0A5C94] cursor-pointer"
                                  >
                                    <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isExportingThis}
                                    onClick={() => onDownloadPdf(record)}
                                    aria-label={`Download PDF for ${d.subjectHeading || 'letter'}`}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A5C94] hover:bg-blue-50 disabled:opacity-50 cursor-pointer"
                                  >
                                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                    {isExportingThis ? 'PDF...' : 'PDF'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDuplicateLetter(record.id)}
                                    aria-label={`Duplicate ${d.subjectHeading || 'letter'}`}
                                    title="Duplicate letter"
                                    className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                                  >
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(record.id)}
                                    aria-label={`Delete ${d.subjectHeading || 'letter'}`}
                                    title="Delete letter"
                                    className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Quick-Start Templates Directory */}
        <section id="letter-templates" aria-labelledby="templates-heading" className="space-y-4 pt-2">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 id="templates-heading" className="font-display text-base font-semibold text-slate-900">
                Start From an Official Template
              </h2>
              <p className="text-xs text-slate-500">
                Open any format in the composer, customize your details, and click Save Letter.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {LETTER_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onStartFromTemplate(tpl)}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-[#0A5C94] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94]"
              >
                <div>
                  <span className="text-[11px] font-medium text-slate-500">{tpl.category}</span>
                  <h3 className="mt-1 font-display text-sm font-semibold text-slate-900 group-hover:text-[#0A5C94]">
                    {tpl.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">{tpl.description}</p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0A5C94]">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Create Letter
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
