import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGoogleFontCss, buildGoogleFontUrl, resolveFontName } from './googleFonts';

test('resolveFontName maps legacy keys and preserves custom Google Font names', () => {
  assert.equal(resolveFontName('sans'), 'Plus Jakarta Sans');
  assert.equal(resolveFontName('serif'), 'Source Serif 4');
  assert.equal(resolveFontName('lora'), 'Lora');
  assert.equal(resolveFontName('Noto Sans Malayalam'), 'Noto Sans Malayalam');
  assert.equal(resolveFontName('  Cinzel  '), 'Cinzel');
});

test('buildGoogleFontCss produces safe CSS font stacks with proper fallbacks', () => {
  assert.equal(
    buildGoogleFontCss('Playfair Display'),
    "'Playfair Display', Georgia, 'Times New Roman', serif"
  );
  assert.equal(
    buildGoogleFontCss('Poppins'),
    "'Poppins', system-ui, -apple-system, sans-serif"
  );
  assert.equal(buildGoogleFontCss('Dancing Script'), "'Dancing Script', cursive");
});

test('buildGoogleFontUrl builds valid CSS2 stylesheet URLs with or without weights', () => {
  assert.equal(
    buildGoogleFontUrl('Playfair Display'),
    'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700&display=swap'
  );
  assert.equal(
    buildGoogleFontUrl('Chilanka'),
    'https://fonts.googleapis.com/css2?family=Chilanka&display=swap'
  );
  assert.equal(
    buildGoogleFontUrl('Custom Font'),
    'https://fonts.googleapis.com/css2?family=Custom+Font&display=swap'
  );
});
