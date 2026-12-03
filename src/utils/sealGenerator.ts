import type { CustomSealText, SealInkColor } from '../types/letter';

export const SEAL_INK_HEX: Record<SealInkColor, string> = {
  navy: '#1E3A8A',
  royal: '#0A5C94',
  crimson: '#991B1B',
  emerald: '#065F46',
  charcoal: '#1E293B',
};

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateSealSvg(config: CustomSealText): string {
  const ink = SEAL_INK_HEX[config.inkColor] ?? SEAL_INK_HEX.navy;
  const topText = escapeXml((config.topArc || 'ZEEQUE PRESCHOOL NETWORK').trim().toUpperCase());
  const bottomText = escapeXml((config.bottomArc || 'KODUVALLY · KOZHIKODE').trim().toUpperCase());
  const centerTop = escapeXml((config.centerTop || 'OFFICIAL').trim().toUpperCase());
  const centerBottom = escapeXml((config.centerBottom || 'SEAL').trim().toUpperCase());

  if (config.shape === 'oval') {
    return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 220" width="320" height="220">
  <defs>
    <path id="ovalTopArc" d="M 36,112 A 124,74 0 0,1 284,112" />
    <path id="ovalBottomArc" d="M 32,114 A 128,80 0 0,0 288,114" />
  </defs>
  <ellipse cx="160" cy="110" rx="150" ry="100" fill="none" stroke="${ink}" stroke-width="5" />
  <ellipse cx="160" cy="110" rx="141" ry="91" fill="none" stroke="${ink}" stroke-width="1.75" />
  <ellipse cx="160" cy="110" rx="98" ry="54" fill="none" stroke="${ink}" stroke-width="1.75" stroke-dasharray="3 2" />
  <text fill="${ink}" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="14" font-weight="700" letter-spacing="2.2">
    <textPath href="#ovalTopArc" startOffset="50%" text-anchor="middle">${topText}</textPath>
  </text>
  <text fill="${ink}" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="2">
    <textPath href="#ovalBottomArc" startOffset="50%" text-anchor="middle">${bottomText}</textPath>
  </text>
  <text x="160" y="103" text-anchor="middle" fill="${ink}" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="17" font-weight="700" letter-spacing="2.5">${centerTop}</text>
  <line x1="106" y1="112" x2="214" y2="112" stroke="${ink}" stroke-width="1.4" />
  <text x="160" y="131" text-anchor="middle" fill="${ink}" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="13" font-weight="700" letter-spacing="2">${centerBottom}</text>
</svg>`.trim();
  }

  // Circular classic double-ring institutional seal
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300">
  <defs>
    <path id="circleTopArc" d="M 44,150 A 106,106 0 1,1 256,150" />
    <path id="circleBottomArc" d="M 42,158 A 110,110 0 0,0 258,158" />
  </defs>
  <circle cx="150" cy="150" r="142" fill="none" stroke="${ink}" stroke-width="5.5" />
  <circle cx="150" cy="150" r="133" fill="none" stroke="${ink}" stroke-width="1.8" />
  <circle cx="150" cy="150" r="90" fill="none" stroke="${ink}" stroke-width="2" />
  <circle cx="150" cy="150" r="84" fill="none" stroke="${ink}" stroke-width="1" stroke-dasharray="3 2.5" />

  <text fill="${ink}" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="14.5" font-weight="700" letter-spacing="2.2">
    <textPath href="#circleTopArc" startOffset="50%" text-anchor="middle">${topText}</textPath>
  </text>
  <text fill="${ink}" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="12.5" font-weight="700" letter-spacing="2">
    <textPath href="#circleBottomArc" startOffset="50%" text-anchor="middle">${bottomText}</textPath>
  </text>

  <text x="43" y="154" text-anchor="middle" fill="${ink}" font-size="12">★</text>
  <text x="257" y="154" text-anchor="middle" fill="${ink}" font-size="12">★</text>

  <text x="150" y="142" text-anchor="middle" fill="${ink}" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="17" font-weight="700" letter-spacing="2.4">${centerTop}</text>
  <line x1="92" y1="152" x2="208" y2="152" stroke="${ink}" stroke-width="1.5" />
  <text x="150" y="173" text-anchor="middle" fill="${ink}" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="13" font-weight="700" letter-spacing="2">${centerBottom}</text>
</svg>`.trim();
}

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
