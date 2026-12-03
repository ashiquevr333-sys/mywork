import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, Type } from 'lucide-react';
import {
  buildGoogleFontCss,
  ensureGoogleFontLoaded,
  GOOGLE_FONT_CATALOG,
  preloadCuratedFontsBatch,
  resolveFontName,
  type GoogleFontCategory,
} from '../utils/googleFonts';

interface GoogleFontPickerProps {
  label: string;
  value: string;
  onChange: (fontName: string) => void;
  onApplyToAll?: (fontName: string) => void;
  compact?: boolean;
}

const CATEGORIES: ('All' | GoogleFontCategory)[] = [
  'All',
  'Sans-Serif',
  'Serif',
  'Malayalam',
  'Display',
  'Script',
];

export function GoogleFontPicker({
  label,
  value,
  onChange,
  onApplyToAll,
  compact = false,
}: GoogleFontPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | GoogleFontCategory>('All');
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 12,
    width: 320,
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedValue = resolveFontName(value);

  useEffect(() => {
    void ensureGoogleFontLoaded(resolvedValue);
  }, [resolvedValue]);

  useLayoutEffect(() => {
    if (!isOpen) return;

    const updatePosition = () => {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const popW = Math.min(340, vw - 24);
      const estimatedH = 380;

      const left = Math.max(12, Math.min(rect.left, vw - popW - 12));
      const spaceBelow = vh - rect.bottom - 12;
      const spaceAbove = rect.top - 12;

      let top = rect.bottom + 6;
      if (spaceBelow < estimatedH && spaceAbove > spaceBelow) {
        top = Math.max(12, rect.top - Math.min(estimatedH, spaceAbove) - 6);
      } else if (top + estimatedH > vh - 12) {
        top = Math.max(12, vh - estimatedH - 12);
      }

      setCoords({ top, left, width: popW });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    preloadCuratedFontsBatch(GOOGLE_FONT_CATALOG);
    requestAnimationFrame(() => searchInputRef.current?.focus());

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        requestAnimationFrame(() => triggerRef.current?.focus());
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const filteredFonts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return GOOGLE_FONT_CATALOG.filter((font) => {
      const matchCategory = category === 'All' || font.category === category;
      const matchQuery =
        !query ||
        font.name.toLowerCase().includes(query) ||
        font.category.toLowerCase().includes(query);
      return matchCategory && matchQuery;
    });
  }, [search, category]);

  const customQuery = search.trim();
  const hasExactCatalogMatch = GOOGLE_FONT_CATALOG.some(
    (f) => f.name.toLowerCase() === customQuery.toLowerCase()
  );

  const selectFont = (fontName: string) => {
    const clean = resolveFontName(fontName);
    void ensureGoogleFontLoaded(clean);
    onChange(clean);
    setIsOpen(false);
    setSearch('');
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((o) => !o)}
        className={`inline-flex items-center justify-between gap-1.5 rounded border border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] ${
          compact ? 'px-2 py-1 text-xs max-w-[160px]' : 'px-2.5 py-1.5 text-xs max-w-[200px]'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <Type className="h-3 w-3 shrink-0 text-[#0A5C94]" aria-hidden="true" />
          <span
            style={{ fontFamily: buildGoogleFontCss(resolvedValue) }}
            className="truncate font-medium"
          >
            {resolvedValue}
          </span>
        </span>
        <ChevronDown className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={`${label} selector`}
          style={{ top: coords.top, left: coords.left, width: coords.width }}
          className="fixed z-50 rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          {/* Search or Custom Google Font Input */}
          <div className="border-b border-slate-200 p-2.5 space-y-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && customQuery) {
                    e.preventDefault();
                    selectFont(customQuery);
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    const firstOption = popoverRef.current?.querySelector<HTMLButtonElement>('[data-font-option="true"]');
                    firstOption?.focus();
                  }
                }}
                placeholder="Search or type any Google Font..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-[#0A5C94] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Category Tabs */}
            <div className="flex flex-wrap gap-1">
              {CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0A5C94] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Google Font Option */}
          {customQuery && !hasExactCatalogMatch && (
            <div className="border-b border-slate-200 bg-blue-50/50 p-2">
              <button
                type="button"
                onClick={() => selectFont(customQuery)}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[#0A5C94] hover:bg-blue-50 cursor-pointer"
              >
                <span>Load Google Font: &ldquo;{customQuery}&rdquo;</span>
                <span className="text-[11px] font-semibold">Apply</span>
              </button>
            </div>
          )}

          {/* Font List */}
          <div className="max-h-56 overflow-y-auto p-1.5 divide-y divide-slate-100">
            {filteredFonts.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500">
                Press Enter or click above to load &ldquo;{customQuery}&rdquo; directly from Google Fonts.
              </p>
            ) : (
              filteredFonts.map((font) => {
                const isSelected = resolvedValue.toLowerCase() === font.name.toLowerCase();
                return (
                  <button
                    key={font.name}
                    type="button"
                    data-font-option="true"
                    onClick={() => selectFont(font.name)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        const prev = e.currentTarget.previousElementSibling as HTMLElement | null;
                        if (prev) prev.focus();
                        else searchInputRef.current?.focus();
                      }
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0A5C94]/10 text-[#0A5C94]'
                        : 'text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        style={{ fontFamily: buildGoogleFontCss(font.name) }}
                        className="truncate text-sm leading-tight"
                      >
                        {font.name}
                      </p>
                      <p className="text-[11px] text-slate-500">{font.category}</p>
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  </button>
                );
              })
            )}
          </div>

          {onApplyToAll && (
            <div className="border-t border-slate-200 bg-slate-50 px-3 py-2">
              <button
                type="button"
                onClick={() => {
                  onApplyToAll(resolvedValue);
                  setIsOpen(false);
                }}
                className="w-full text-center text-xs font-medium text-[#0A5C94] hover:underline cursor-pointer"
              >
                Use &ldquo;{resolvedValue}&rdquo; for all sections
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
