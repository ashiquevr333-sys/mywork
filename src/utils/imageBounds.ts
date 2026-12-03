export interface CropBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BoundsOptions {
  minAlpha?: number;
  /** Pixels brighter than this (and low color saturation) are treated as blank paper */
  paperLuminance?: number;
  padding?: number;
}

/**
 * Computes the tight bounding box around ink/non-transparent content in an RGBA buffer.
 * Returns null if no content pixels are found.
 */
export function findContentBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options: BoundsOptions = {}
): CropBounds | null {
  const minAlpha = options.minAlpha ?? 12;
  const paperLuminance = options.paperLuminance;
  const padding = options.padding ?? 8;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      if (a < minAlpha) continue;

      if (paperLuminance !== undefined) {
        const minC = Math.min(r, g, b);
        const maxC = Math.max(r, g, b);
        const spread = maxC - minC;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum >= paperLuminance && spread < 40) {
          continue;
        }
      }

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  const x0 = Math.max(0, minX - padding);
  const y0 = Math.max(0, minY - padding);
  const x1 = Math.min(width - 1, maxX + padding);
  const y1 = Math.min(height - 1, maxY + padding);

  return {
    x: x0,
    y: y0,
    width: x1 - x0 + 1,
    height: y1 - y0 + 1,
  };
}
