import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDocument } from '../data/templates';
import {
  clearAllLetterBlocks,
  clearSingleLetterBlock,
} from './letterLayout';
import {
  resolveGlobalShortcut,
  resolveRichTextShortcut,
} from './keyboardShortcuts';

test('resolveGlobalShortcut handles primary modifier shortcuts inside and outside text fields', () => {
  assert.equal(
    resolveGlobalShortcut({ key: 's', ctrlKey: true, isEditableTarget: true }),
    'save-letter'
  );
  assert.equal(
    resolveGlobalShortcut({ key: 'e', metaKey: true, isEditableTarget: true }),
    'download-pdf'
  );
  assert.equal(
    resolveGlobalShortcut({ key: 'p', ctrlKey: true, isEditableTarget: false }),
    'print-letter'
  );
  assert.equal(
    resolveGlobalShortcut({ key: 'Enter', ctrlKey: true, isEditableTarget: true }),
    'next-page'
  );
  assert.equal(
    resolveGlobalShortcut({ key: 'n', altKey: true, isEditableTarget: true }),
    'add-letter'
  );
  assert.equal(
    resolveGlobalShortcut({ key: '2', altKey: true, isEditableTarget: true }),
    'tab-2'
  );
  assert.equal(
    resolveGlobalShortcut({ key: 'a', ctrlKey: true, isEditableTarget: false }),
    'select-all'
  );
  assert.equal(
    resolveGlobalShortcut({ key: 'a', ctrlKey: true, isEditableTarget: true }),
    null
  );
  assert.equal(
    resolveGlobalShortcut({ key: 'z', ctrlKey: true, isEditableTarget: false }),
    'undo'
  );
  assert.equal(
    resolveGlobalShortcut({ key: 'z', ctrlKey: true, isEditableTarget: true }),
    null
  );
});

test('resolveGlobalShortcut ignores single-key shortcuts when typing inside inputs', () => {
  assert.equal(
    resolveGlobalShortcut({ key: '/', isEditableTarget: true }),
    null
  );
  assert.equal(
    resolveGlobalShortcut({ key: '?', isEditableTarget: true }),
    null
  );
  assert.equal(
    resolveGlobalShortcut({ key: 'n', isEditableTarget: true }),
    null
  );

  assert.equal(
    resolveGlobalShortcut({ key: '/', isEditableTarget: false }),
    'focus-search'
  );
  assert.equal(
    resolveGlobalShortcut({ key: '?', shiftKey: true, isEditableTarget: false }),
    'toggle-shortcuts-help'
  );
  assert.equal(
    resolveGlobalShortcut({ key: 'Escape', isEditableTarget: true }),
    'escape'
  );
});

test('resolveRichTextShortcut resolves bold, italic, link, bullet, and numbered list shortcuts', () => {
  assert.equal(resolveRichTextShortcut({ key: 'b', ctrlKey: true }), 'bold');
  assert.equal(resolveRichTextShortcut({ key: 'i', metaKey: true }), 'italic');
  assert.equal(resolveRichTextShortcut({ key: 'k', ctrlKey: true }), 'link');
  assert.equal(
    resolveRichTextShortcut({ key: '*', ctrlKey: true, shiftKey: true }),
    'bullet-list'
  );
  assert.equal(
    resolveRichTextShortcut({ key: '7', ctrlKey: true, shiftKey: true }),
    'numbered-list'
  );
  assert.equal(resolveRichTextShortcut({ key: 'b', ctrlKey: false }), null);
});

test('clearAllLetterBlocks and clearSingleLetterBlock remove data cleanly', () => {
  const doc = createInitialDocument('parent-circular');
  const withoutBody = clearSingleLetterBlock(doc, 'bodyContent');
  assert.equal(withoutBody.bodyContent, '');
  assert.equal(withoutBody.salutation, '');
  assert.ok(withoutBody.subjectHeading.length > 0);

  const withoutSeal = clearSingleLetterBlock(doc, 'seal');
  assert.equal(withoutSeal.seal.enabled, false);

  const clearedAll = clearAllLetterBlocks(doc);
  assert.equal(clearedAll.refNumber, '');
  assert.equal(clearedAll.showRefNumber, false);
  assert.equal(clearedAll.showDate, false);
  assert.equal(clearedAll.recipientBlock, '');
  assert.equal(clearedAll.subjectHeading, '');
  assert.equal(clearedAll.bodyContent, '');
  assert.equal(clearedAll.signature.blockVisible, false);
  assert.equal(clearedAll.seal.enabled, false);
  assert.equal(clearedAll.letterhead.imageUrl, doc.letterhead.imageUrl);
});
