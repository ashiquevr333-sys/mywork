import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';

const PRESET_COLORS = [
  { hex: '#0F172A', name: 'Ink Black' },
  { hex: '#1E293B', name: 'Slate Dark' },
  { hex: '#0A5C94', name: 'ZeeQue Blue' },
  { hex: '#1E3A8A', name: 'Navy Blue' },
  { hex: '#991B1B', name: 'Crimson' },
  { hex: '#065F46', name: 'Emerald' },
  { hex: '#7C2D12', name: 'Maroon' },
  { hex: '#475569', name: 'Muted Slate' },
];

interface ColorPickerControlProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  compact?: boolean;
}

export function ColorPickerControl({
  label,
  value,
  onChange,
  compact = false,
}: ColorPickerControlProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => {
      popoverRef.current?.querySelector<HTMLButtonElement>('[data-color-swatch="true"]')?.focus();
    });
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        requestAnimationFrame(() => triggerRef.current?.focus());
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const toggleOpen = () => {
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const popW = 224;
      const popH = 160;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const left = Math.max(8, Math.min(rect.right - popW, vw - popW - 8));
      const top =
        rect.bottom + 6 + popH > vh && rect.top - popH - 6 > 8
          ? rect.top - popH - 6
          : rect.bottom + 6;
      setCoords({ top, left });
    }
    setOpen((v) => !v);
  };

  const normalized = value?.startsWith('#') ? value : '#0F172A';

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        title={label}
        onClick={toggleOpen}
        className={`inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer ${
          compact ? 'px-1.5 py-1 text-xs' : 'px-2 py-1 text-xs'
        }`}
      >
        <span
          aria-hidden="true"
          style={{ backgroundColor: normalized }}
          className="h-3.5 w-3.5 rounded-full border border-slate-300 shrink-0"
        />
        {!compact && <span className="text-[11px] font-medium">Color</span>}
      </button>

      {open && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={`${label} palette`}
          style={{ top: coords.top, left: coords.left }}
          className="fixed z-50 w-56 rounded-xl border border-slate-200 bg-white p-3 shadow-xl space-y-2.5"
        >
          <p className="text-[11px] font-semibold text-slate-700">{label}</p>

          <div className="grid grid-cols-4 gap-2">
            {PRESET_COLORS.map((swatch) => {
              const selected = normalized.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  data-color-swatch="true"
                  title={swatch.name}
                  aria-label={`${swatch.name} (${swatch.hex})`}
                  onClick={() => {
                    onChange(swatch.hex);
                    setOpen(false);
                    requestAnimationFrame(() => triggerRef.current?.focus());
                  }}
                  onKeyDown={(e) => {
                    const swatches = Array.from(
                      popoverRef.current?.querySelectorAll<HTMLButtonElement>('[data-color-swatch="true"]') ?? []
                    );
                    const idx = swatches.indexOf(e.currentTarget);
                    if (idx === -1) return;
                    if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      swatches[(idx + 1) % swatches.length]?.focus();
                    } else if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      swatches[(idx - 1 + swatches.length) % swatches.length]?.focus();
                    } else if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      swatches[(idx + 4) % swatches.length]?.focus();
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      swatches[(idx - 4 + swatches.length) % swatches.length]?.focus();
                    }
                  }}
                  style={{ backgroundColor: swatch.hex }}
                  className={`flex h-7 w-full items-center justify-center rounded-md text-white cursor-pointer ${
                    selected ? 'ring-2 ring-offset-1 ring-slate-900' : 'hover:opacity-90'
                  }`}
                >
                  {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 border-t border-slate-100 pt-2">
            <label htmlFor={`custom-color-${label.replace(/\s+/g, '-')}`} className="text-[11px] text-slate-500">
              Custom
            </label>
            <input
              id={`custom-color-${label.replace(/\s+/g, '-')}`}
              type="color"
              aria-label={`Custom ${label}`}
              value={normalized.length === 7 ? normalized : '#0F172A'}
              onChange={(e) => onChange(e.target.value)}
              className="h-7 w-10 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
            />
            <span className="font-mono-tabular text-[11px] text-slate-600 uppercase">
              {normalized}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
