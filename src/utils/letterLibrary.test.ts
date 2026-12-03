import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBlankOrTemplatedLetter,
  createSeededSavedLetters,
  deleteSavedLetter,
  duplicateSavedLetter,
  filterSavedLetters,
  upsertSavedLetter,
} from './letterLibrary';

test('upsertSavedLetter inserts new letter at top and updates existing letter in place', () => {
  const initial = createSeededSavedLetters();
  const freshDoc = createBlankOrTemplatedLetter('blank-letter');
  freshDoc.subjectHeading = 'STAFF MEETING NOTICE';

  const { records: afterAdd, saved } = upsertSavedLetter(
    initial,
    freshDoc,
    '2026-11-30T10:00:00.000Z'
  );
  assert.equal(afterAdd.length, 3);
  assert.equal(afterAdd[0].id, saved.id);
  assert.equal(afterAdd[0].document.subjectHeading, 'STAFF MEETING NOTICE');

  const updatedDoc = { ...saved.document, subjectHeading: 'STAFF MEETING RESCHEDULED' };
  const { records: afterEdit } = upsertSavedLetter(
    afterAdd,
    updatedDoc,
    '2026-11-30T11:00:00.000Z'
  );
  assert.equal(afterEdit.length, 3);
  assert.equal(afterEdit[0].document.subjectHeading, 'STAFF MEETING RESCHEDULED');
  assert.equal(afterEdit[0].createdAt, '2026-11-30T10:00:00.000Z');
});

test('duplicateSavedLetter clones record with distinct ID and (Copy) suffix', () => {
  const initial = createSeededSavedLetters();
  const duplicated = duplicateSavedLetter(initial, initial[0].id, '2026-11-30T12:00:00.000Z');
  assert.equal(duplicated.length, 3);
  assert.notEqual(duplicated[0].id, initial[0].id);
  assert.match(duplicated[0].document.subjectHeading, /\(Copy\)$/);
});

test('deleteSavedLetter removes target letter without affecting others', () => {
  const initial = createSeededSavedLetters();
  const remaining = deleteSavedLetter(initial, initial[0].id);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, initial[1].id);
});

test('filterSavedLetters filters accurately by search query and category', () => {
  const initial = createSeededSavedLetters();
  assert.equal(filterSavedLetters(initial, 'bonafide', 'All').length, 1);
  assert.equal(filterSavedLetters(initial, '', 'Circular').length, 1);
  assert.equal(filterSavedLetters(initial, 'SPORTS', 'Circular').length, 1);
  assert.equal(filterSavedLetters(initial, 'nonexistent-xyz', 'All').length, 0);
});
