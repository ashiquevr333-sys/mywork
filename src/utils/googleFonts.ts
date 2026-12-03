export type GoogleFontCategory =
  | 'Sans-Serif'
  | 'Serif'
  | 'Malayalam'
  | 'Display'
  | 'Script';

export interface GoogleFontEntry {
  name: string;
  category: GoogleFontCategory;
  fallback: 'sans-serif' | 'serif' | 'cursive';
  /** Weight query for Google Fonts CSS2 API (omitted for single-weight fonts) */
  wght?: string;
}

export const GOOGLE_FONT_CATALOG: GoogleFontEntry[] = [
  // Sans-Serif
  { name: 'Plus Jakarta Sans', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'DM Sans', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Poppins', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Montserrat', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Lato', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;700' },
  { name: 'Open Sans', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Roboto', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;500;700' },
  { name: 'Nunito', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Manrope', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Outfit', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Work Sans', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Raleway', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Inter', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Public Sans', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Quicksand', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Barlow', category: 'Sans-Serif', fallback: 'sans-serif', wght: '400;600;700' },

  // Serif
  { name: 'Source Serif 4', category: 'Serif', fallback: 'serif', wght: '400;600;700' },
  { name: 'Lora', category: 'Serif', fallback: 'serif', wght: '400;600;700' },
  { name: 'Merriweather', category: 'Serif', fallback: 'serif', wght: '400;700' },
  { name: 'Playfair Display', category: 'Serif', fallback: 'serif', wght: '400;600;700' },
  { name: 'PT Serif', category: 'Serif', fallback: 'serif', wght: '400;700' },
  { name: 'EB Garamond', category: 'Serif', fallback: 'serif', wght: '400;600;700' },
  { name: 'Crimson Pro', category: 'Serif', fallback: 'serif', wght: '400;600;700' },
  { name: 'Libre Baskerville', category: 'Serif', fallback: 'serif', wght: '400;700' },
  { name: 'Cormorant Garamond', category: 'Serif', fallback: 'serif', wght: '400;600;700' },
  { name: 'Cinzel', category: 'Serif', fallback: 'serif', wght: '400;600;700' },
  { name: 'Bitter', category: 'Serif', fallback: 'serif', wght: '400;600;700' },

  // Malayalam
  { name: 'Noto Sans Malayalam', category: 'Malayalam', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Noto Serif Malayalam', category: 'Malayalam', fallback: 'serif', wght: '400;600;700' },
  { name: 'Manjari', category: 'Malayalam', fallback: 'sans-serif', wght: '400;700' },
  { name: 'Anek Malayalam', category: 'Malayalam', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Gayathri', category: 'Malayalam', fallback: 'sans-serif', wght: '400;700' },
  { name: 'Chilanka', category: 'Malayalam', fallback: 'sans-serif' },

  // Display
  { name: 'Oswald', category: 'Display', fallback: 'sans-serif', wght: '400;600;700' },
  { name: 'Roboto Slab', category: 'Display', fallback: 'serif', wght: '400;600;700' },
  { name: 'Arvo', category: 'Display', fallback: 'serif', wght: '400;700' },
  { name: 'DM Serif Display', category: 'Display', fallback: 'serif' },
  { name: 'Archivo', category: 'Display', fallback: 'sans-serif', wght: '400;600;700' },

  // Script / Formal Handwriting
  { name: 'Dancing Script', category: 'Script', fallback: 'cursive', wght: '400;600;700' },
  { name: 'Great Vibes', category: 'Script', fallback: 'cursive' },
  { name: 'Satisfy', category: 'Script', fallback: 'cursive' },
  { name: 'Caveat', category: 'Script', fallback: 'cursive', wght: '400;600;700' },
  { name: 'Pacifico', category: 'Script', fallback: 'cursive' },
];

const LEGACY_FONT_MAP: Record<string, string> = {
  sans: 'Plus Jakarta Sans',
  serif: 'Source Serif 4',
  lora: 'Lora',
};

const loadedFontSet = new Set<string>([
  'Plus Jakarta Sans',
  'DM Sans',
  'Source Serif 4',
  'Lora',
  'JetBrains Mono',
]);

export function resolveFontName(family: string | undefined): string {
  const trimmed = (family || '').trim();
  if (!trimmed) return 'Plus Jakarta Sans';
  return LEGACY_FONT_MAP[trimmed] ?? trimmed;
}

export function buildGoogleFontCss(family: string | undefined): string {
  const resolved = resolveFontName(family);
  const safeName = resolved.replace(/["'\\]/g, '');
  const entry = GOOGLE_FONT_CATALOG.find(
    (f) => f.name.toLowerCase() === safeName.toLowerCase()
  );
  const fallback =
    entry?.fallback === 'serif'
      ? "Georgia, 'Times New Roman', serif"
      : entry?.fallback === 'cursive'
      ? 'cursive'
      : 'system-ui, -apple-system, sans-serif';

  return `'${safeName}', ${fallback}`;
}

export function buildGoogleFontUrl(fontName: string): string {
  const clean = resolveFontName(fontName);
  const entry = GOOGLE_FONT_CATALOG.find(
    (f) => f.name.toLowerCase() === clean.toLowerCase()
  );
  const familySlug = encodeURIComponent(clean).replace(/%20/g, '+');
  const axis = entry?.wght ? `:wght@${entry.wght}` : '';
  return `https://fonts.googleapis.com/css2?family=${familySlug}${axis}&display=swap`;
}

export async function ensureGoogleFontLoaded(fontName: string): Promise<void> {
  if (typeof document === 'undefined') return;
  const resolved = resolveFontName(fontName);
  if (!resolved) return;

  if (!loadedFontSet.has(resolved)) {
    const linkId = `gfont-${resolved.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href = buildGoogleFontUrl(resolved);
      document.head.appendChild(link);
    }
    loadedFontSet.add(resolved);
  }

  if (document.fonts?.load) {
    try {
      await Promise.race([
        Promise.all([
          document.fonts.load(`400 16px "${resolved}"`),
          document.fonts.load(`700 16px "${resolved}"`),
        ]),
        new Promise((resolve) => setTimeout(resolve, 1800)),
      ]);
    } catch {
      // Proceed gracefully if offline or custom font name unavailable
    }
  }
}

export function preloadCuratedFontsBatch(fonts: GoogleFontEntry[]): void {
  if (typeof document === 'undefined' || fonts.length === 0) return;
  const batchId = 'gfont-curated-batch';
  if (document.getElementById(batchId)) return;

  const families = fonts
    .filter((f) => !loadedFontSet.has(f.name))
    .map((f) => {
      const slug = encodeURIComponent(f.name).replace(/%20/g, '+');
      return f.wght ? `family=${slug}:wght@${f.wght}` : `family=${slug}`;
    });

  if (families.length === 0) return;

  const link = document.createElement('link');
  link.id = batchId;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?${families.join('&')}&display=swap`;
  document.head.appendChild(link);

  for (const f of fonts) {
    loadedFontSet.add(f.name);
  }
}
