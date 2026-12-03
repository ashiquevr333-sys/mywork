import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialDocument } from '../data/templates';
import {
  addLetterheadProfile,
  applyLetterheadProfileToDoc,
  createDefaultLetterheadProfiles,
  deleteLetterheadProfile,
  MAX_LETTERHEAD_PROFILES,
  syncDocToLetterheadProfile,
  updateLetterheadProfile,
} from './letterheadProfiles';

test('createDefaultLetterheadProfiles starts with 1 official ZeeQue letterhead', () => {
  const profiles = createDefaultLetterheadProfiles('2026-11-29T09:00:00.000Z');
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].letterhead.mode, 'official');
  assert.equal(profiles[0].seal.custom.topArc, 'ZEEQUE PRESCHOOL NETWORK');
});

test('addLetterheadProfile allows up to 5 letterheads and enforces limit of 5', () => {
  let profiles = createDefaultLetterheadProfiles();

  for (let i = 2; i <= MAX_LETTERHEAD_PROFILES; i++) {
    const res = addLetterheadProfile(profiles, {
      name: `Branch ${i}`,
      imageUrl: `data:image/png;base64,branch${i}`,
      fileName: `branch-${i}.png`,
    });
    assert.ok(res.created, `Slot ${i} should succeed`);
    assert.equal(res.error, undefined);
    profiles = res.profiles;
  }

  assert.equal(profiles.length, 5);

  const sixth = addLetterheadProfile(profiles, {
    name: 'Branch 6',
    imageUrl: 'data:image/png;base64,branch6',
    fileName: 'branch-6.png',
  });
  assert.equal(sixth.created, null);
  assert.equal(sixth.profiles.length, 5);
  assert.ok(sixth.error);
});

test('each letterhead keeps separate signature and official school seal', () => {
  const initial = createDefaultLetterheadProfiles();
  const added = addLetterheadProfile(initial, {
    name: 'Koduvally Campus',
    imageUrl: 'data:image/png;base64,koduvally',
    fileName: 'koduvally.png',
  });
  assert.ok(added.created);

  let profiles = added.profiles;
  const lh1 = profiles[0];
  const lh2 = added.created;

  // Give LH1 signature & seal
  profiles = updateLetterheadProfile(profiles, lh1.id, (p) => ({
    ...p,
    signature: {
      ...p.signature,
      rawDataUrl: 'data:image/png;base64,sig1',
      processedDataUrl: 'data:image/png;base64,sig1',
      signatoryName: 'Principal One',
    },
    seal: {
      ...p.seal,
      custom: { ...p.seal.custom, topArc: 'MAIN HEADQUARTERS', inkColor: 'navy' },
    },
  }));

  // Give LH2 completely separate signature & seal
  profiles = updateLetterheadProfile(profiles, lh2.id, (p) => ({
    ...p,
    signature: {
      ...p.signature,
      rawDataUrl: 'data:image/png;base64,sig2',
      processedDataUrl: 'data:image/png;base64,sig2',
      signatoryName: 'Campus Director Two',
    },
    seal: {
      ...p.seal,
      custom: { ...p.seal.custom, topArc: 'KODUVALLY CAMPUS', inkColor: 'crimson' },
    },
  }));

  let doc = createInitialDocument('parent-circular');
  doc = applyLetterheadProfileToDoc(doc, profiles[0]);
  assert.equal(doc.signature.signatoryName, 'Principal One');
  assert.equal(doc.signature.rawDataUrl, 'data:image/png;base64,sig1');
  assert.equal(doc.seal.custom.inkColor, 'navy');
  assert.equal(doc.letterhead.fileName, 'ZeeQue Preschool Network Official Letterhead.pdf');

  // Switch to LH2: text stays intact while background, signature, and seal swap cleanly
  doc = applyLetterheadProfileToDoc(doc, profiles[1]);
  assert.equal(doc.subjectHeading, 'CIRCULAR: ANNUAL SPORTS & CULTURAL DAY 2026');
  assert.equal(doc.signature.signatoryName, 'Campus Director Two');
  assert.equal(doc.signature.rawDataUrl, 'data:image/png;base64,sig2');
  assert.equal(doc.seal.custom.inkColor, 'crimson');
  assert.equal(doc.seal.custom.topArc, 'KODUVALLY CAMPUS');
  assert.equal(doc.letterhead.fileName, 'koduvally.png');
});

test('syncDocToLetterheadProfile persists edits only to the active letterhead profile', () => {
  const initial = createDefaultLetterheadProfiles();
  const added = addLetterheadProfile(initial, {
    name: 'Academy Wing',
    imageUrl: 'data:image/png;base64,wing',
    fileName: 'wing.png',
  });
  let profiles = added.profiles;
  const wingId = added.created!.id;

  let doc = applyLetterheadProfileToDoc(createInitialDocument(), profiles[1]);
  doc = {
    ...doc,
    signature: {
      ...doc.signature,
      signatoryName: 'Wing Head',
      rawDataUrl: 'data:image/png;base64,wingsig',
    },
  };

  profiles = syncDocToLetterheadProfile(profiles, doc);
  assert.equal(profiles.find((p) => p.id === wingId)?.signature.signatoryName, 'Wing Head');
  assert.equal(profiles[0].signature.rawDataUrl, null);
});

test('deleteLetterheadProfile blocks deleting the last remaining letterhead', () => {
  const profiles = createDefaultLetterheadProfiles();
  const res = deleteLetterheadProfile(profiles, profiles[0].id);
  assert.equal(res.removed, false);
  assert.equal(res.profiles.length, 1);
  assert.ok(res.error);
});

test('addLetterheadProfile supports Blank A4 Paper without background image', () => {
  const profiles = createDefaultLetterheadProfiles();
  const res = addLetterheadProfile(profiles, {
    name: 'General Office A4',
    imageUrl: '',
    fileName: 'Blank A4 Paper',
  });
  assert.ok(res.created);
  assert.equal(res.created.letterhead.imageUrl, '');
  assert.equal(res.created.margins.topMm, 22);
  assert.equal(res.created.margins.bottomMm, 24);
  assert.equal(res.created.seal.custom.topArc, 'GENERAL OFFICE A4');
});
