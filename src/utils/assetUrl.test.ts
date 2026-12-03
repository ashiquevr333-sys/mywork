import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAppAssetUrl } from './assetUrl';

test('normalizeAppAssetUrl converts legacy root-relative letterhead path for GitHub Pages subpath safety', () => {
  assert.equal(normalizeAppAssetUrl('/assets/zeeque-letterhead.png'), './assets/zeeque-letterhead.png');
  assert.equal(normalizeAppAssetUrl('./assets/zeeque-letterhead.png'), './assets/zeeque-letterhead.png');
  assert.equal(normalizeAppAssetUrl('data:image/png;base64,abc'), 'data:image/png;base64,abc');
  assert.equal(normalizeAppAssetUrl(''), '');
});
