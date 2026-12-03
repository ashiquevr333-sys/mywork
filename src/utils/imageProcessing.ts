import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { type BoundsOptions, findContentBounds } from './imageBounds';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file as data URL.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image asset.'));
    img.src = src;
  });
}

export async function cropDataUrlToContent(
  dataUrl: string,
  options: BoundsOptions = {}
): Promise<string> {
  const img = await loadImageElement(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, img.width);
  canvas.height = Math.max(1, img.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const bounds = findContentBounds(imageData.data, canvas.width, canvas.height, options);
  if (!bounds) return dataUrl;

  if (
    bounds.x === 0 &&
    bounds.y === 0 &&
    bounds.width === canvas.width &&
    bounds.height === canvas.height
  ) {
    return dataUrl;
  }

  const out = document.createElement('canvas');
  out.width = bounds.width;
  out.height = bounds.height;
  const outCtx = out.getContext('2d');
  if (!outCtx) return dataUrl;

  outCtx.drawImage(
    canvas,
    bounds.x,
    bounds.y,
    bounds.width,
    bounds.height,
    0,
    0,
    bounds.width,
    bounds.height
  );
  return out.toDataURL('image/png');
}

/**
 * Converts white/near-white paper backgrounds into clean transparency
 * while preserving ink contrast for scanned signatures and stamps.
 */
export async function removeLightBackground(dataUrl: string, threshold = 220): Promise<string> {
  const img = await loadImageElement(dataUrl);
  const canvas = document.createElement('canvas');
  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  const softBand = 24;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const alpha = data[i + 3];
    if (alpha === 0) continue;

    const minChannel = Math.min(r, g, b);
    const maxChannel = Math.max(r, g, b);
    const spread = maxChannel - minChannel;
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;

    if (luminance >= threshold && spread < 45) {
      data[i + 3] = 0;
    } else if (luminance >= threshold - softBand && spread < 55) {
      const ratio = (threshold - luminance) / softBand;
      data[i + 3] = Math.round(alpha * Math.max(0, Math.min(1, ratio)));
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

export async function renderPdfFirstPageToDataUrl(
  file: File,
  targetWidth = 1654,
  options: { mimeType?: 'image/jpeg' | 'image/png'; quality?: number } = {}
): Promise<string> {
  const { mimeType = 'image/jpeg', quality = 0.92 } = options;
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  try {
    const page = await pdf.getPage(1);

    const baseViewport = page.getViewport({ scale: 1 });
    const scale = targetWidth / Math.max(1, baseViewport.width);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas context unavailable for PDF rendering.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    return mimeType === 'image/png'
      ? canvas.toDataURL('image/png')
      : canvas.toDataURL('image/jpeg', quality);
  } finally {
    try {
      await loadingTask.destroy();
    } catch {
      // Ignore cleanup error
    }
  }
}

/**
 * Loads a Signature or Official Seal file from PDF, JPG, PNG, WEBP, or SVG.
 * PDFs are rendered and tightly cropped around their ink bounds automatically.
 */
export async function loadSignatureOrSealFile(
  file: File,
  removeWhiteBg: boolean,
  threshold: number
): Promise<{ rawUrl: string; processedUrl: string }> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isSvg = file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

  let rawUrl: string;
  if (isPdf) {
    const pageDataUrl = await renderPdfFirstPageToDataUrl(file, 1400, { mimeType: 'image/png' });
    rawUrl = await cropDataUrlToContent(pageDataUrl, {
      paperLuminance: 242,
      padding: 16,
    });
  } else {
    rawUrl = await readFileAsDataUrl(file);
  }

  if (!removeWhiteBg || isSvg) {
    return { rawUrl, processedUrl: rawUrl };
  }

  const cleaned = await removeLightBackground(rawUrl, threshold);
  const trimmed = await cropDataUrlToContent(cleaned, { minAlpha: 10, padding: 8 });
  return { rawUrl, processedUrl: trimmed };
}
