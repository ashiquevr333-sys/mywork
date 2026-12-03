import assert from 'node:assert/strict';
import test from 'node:test';
import { findContentBounds } from './imageBounds';

function makeRgba(width: number, height: number, fill: [number, number, number, number]) {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    buf[i * 4] = fill[0];
    buf[i * 4 + 1] = fill[1];
    buf[i * 4 + 2] = fill[2];
    buf[i * 4 + 3] = fill[3];
  }
  return buf;
}

function setPixel(
  buf: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
  rgba: [number, number, number, number]
) {
  const idx = (y * width + x) * 4;
  buf[idx] = rgba[0];
  buf[idx + 1] = rgba[1];
  buf[idx + 2] = rgba[2];
  buf[idx + 3] = rgba[3];
}

test('findContentBounds crops transparent margins with clamped padding', () => {
  const buf = makeRgba(20, 20, [0, 0, 0, 0]);
  setPixel(buf, 20, 6, 8, [10, 20, 90, 255]);
  setPixel(buf, 20, 12, 11, [10, 20, 90, 255]);

  const bounds = findContentBounds(buf, 20, 20, { padding: 2 });
  assert.deepEqual(bounds, { x: 4, y: 6, width: 11, height: 8 });
});

test('findContentBounds ignores white paper background when paperLuminance is set', () => {
  const buf = makeRgba(20, 20, [255, 255, 255, 255]);
  setPixel(buf, 20, 5, 5, [15, 45, 120, 255]);
  setPixel(buf, 20, 8, 9, [15, 45, 120, 255]);

  const bounds = findContentBounds(buf, 20, 20, { paperLuminance: 240, padding: 1 });
  assert.deepEqual(bounds, { x: 4, y: 4, width: 6, height: 7 });
});

test('findContentBounds returns null for completely blank image', () => {
  const buf = makeRgba(10, 10, [255, 255, 255, 255]);
  assert.equal(findContentBounds(buf, 10, 10, { paperLuminance: 240 }), null);
});
