import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSealSvg, SEAL_INK_HEX, svgToDataUrl } from './sealGenerator';

test('generateSealSvg renders circular seal with uppercase text and XML escaping', () => {
  const svg = generateSealSvg({
    topArc: 'ZeeQue Preschool & Care',
    bottomArc: 'Koduvally',
    centerTop: 'Principal',
    centerBottom: 'Office Seal',
    inkColor: 'navy',
    shape: 'circle',
  });

  assert.match(svg, /ZEEQUE PRESCHOOL &amp; CARE/);
  assert.match(svg, /KODUVALLY/);
  assert.match(svg, /PRINCIPAL/);
  assert.match(svg, new RegExp(SEAL_INK_HEX.navy));
  assert.match(svg, /<circle/);
});

test('generateSealSvg supports oval shape and alternate ink colors', () => {
  const svg = generateSealSvg({
    topArc: 'ZeeQue Network',
    bottomArc: 'Kozhikode',
    centerTop: 'Verified',
    centerBottom: '2026',
    inkColor: 'crimson',
    shape: 'oval',
  });

  assert.match(svg, /<ellipse/);
  assert.match(svg, new RegExp(SEAL_INK_HEX.crimson));
  assert.ok(svgToDataUrl(svg).startsWith('data:image/svg+xml;charset=utf-8,'));
});
