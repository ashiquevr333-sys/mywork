import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDocument } from '../data/templates';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  alignBlockHorizontalBox,
  applyTargetTextAlignment,
  clampPageMargins,
  getActiveBlockHorizontalBounds,
  getRulerTicks,
  getTargetTextAlignment,
  mmToPercentX,
  percentToMmX,
  snapHorizontalPosition,
  snapVerticalPosition,
  updateMarginsFromRulerDrag,
} from './rulerLayout';

test('mmToPercentX and percentToMmX convert accurately across A4 width', () => {
  assert.equal(mmToPercentX(0), 0);
  assert.equal(mmToPercentX(105), 50);
  assert.equal(mmToPercentX(210), 100);
  assert.equal(percentToMmX(50), 105);
  assert.equal(percentToMmX(10), 21);
});

test('clampPageMargins enforces safe printable area width and height', () => {
  const clamped = clampPageMargins({
    topMm: 2,
    bottomMm: 200,
    leftMm: 90,
    rightMm: 90,
  });
  assert.ok(A4_WIDTH_MM - clamped.leftMm - clamped.rightMm >= 60);
  assert.ok(A4_HEIGHT_MM - clamped.topMm - clamped.bottomMm >= 70);
  assert.ok(clamped.topMm >= 8);
});

test('updateMarginsFromRulerDrag updates single edge without corrupting opposite margin', () => {
  const start = { topMm: 40, bottomMm: 28, leftMm: 20, rightMm: 20 };

  const afterLeft = updateMarginsFromRulerDrag(start, 'left', 32);
  assert.equal(afterLeft.leftMm, 32);
  assert.equal(afterLeft.rightMm, 20);

  const afterRight = updateMarginsFromRulerDrag(start, 'right', 180);
  assert.equal(afterRight.rightMm, 30);
  assert.equal(afterRight.leftMm, 20);

  const afterTop = updateMarginsFromRulerDrag(start, 'top', 52);
  assert.equal(afterTop.topMm, 52);
  assert.equal(afterTop.bottomMm, 28);
});

test('snapHorizontalPosition snaps left, center, or right edge to nearby guides', () => {
  const candidates = [20, 105, 190];

  const leftSnap = snapHorizontalPosition(21.5, 80, candidates, 2.5);
  assert.equal(leftSnap.xMm, 20);
  assert.equal(leftSnap.guideXMm, 20);

  const centerSnap = snapHorizontalPosition(66, 80, candidates, 2.5);
  // center is 66 + 40 = 106 -> snaps to 105 => xMm = 65
  assert.equal(centerSnap.xMm, 65);
  assert.equal(centerSnap.guideXMm, 105);

  const rightSnap = snapHorizontalPosition(108.5, 80, candidates, 2.5);
  // right is 188.5 -> snaps to 190 => xMm = 110
  assert.equal(rightSnap.xMm, 110);
  assert.equal(rightSnap.guideXMm, 190);

  const noSnap = snapHorizontalPosition(45, 50, candidates, 2.5);
  assert.equal(noSnap.xMm, 45);
  assert.equal(noSnap.guideXMm, null);
});

test('snapVerticalPosition snaps to nearby vertical target within tolerance', () => {
  const snapped = snapVerticalPosition(56.5, [40, 55, 148.5], 2.5);
  assert.equal(snapped.yMm, 55);
  assert.equal(snapped.guideYMm, 55);
});

test('alignBlockHorizontalBox aligns left, center, right, and fill-margins cleanly', () => {
  const margins = { topMm: 40, bottomMm: 28, leftMm: 20, rightMm: 20 };

  const filled = alignBlockHorizontalBox(40, margins, 'fill-margins');
  assert.equal(filled.xPercent, mmToPercentX(20));
  assert.equal(filled.widthPercent, mmToPercentX(170));

  const centered = alignBlockHorizontalBox(50, margins, 'center');
  assert.equal(centered.xPercent, 25);
  assert.equal(centered.widthPercent, 50);

  const rightAligned = alignBlockHorizontalBox(40, margins, 'right');
  assert.equal(rightAligned.xPercent + rightAligned.widthPercent, mmToPercentX(190));
});

test('applyTargetTextAlignment and getTargetTextAlignment update selected block typography', () => {
  const doc = createInitialDocument('parent-circular');
  const updatedSubject = applyTargetTextAlignment(doc, 'subjectHeading', 'center');
  assert.equal(getTargetTextAlignment(updatedSubject, 'subjectHeading'), 'center');
  assert.equal(getTargetTextAlignment(updatedSubject, 'bodyContent'), doc.typography.bodyAlign);

  const updatedBody = applyTargetTextAlignment(updatedSubject, null, 'justify');
  assert.equal(updatedBody.typography.bodyAlign, 'justify');
});

test('getRulerTicks produces labeled cm ticks across A4 width and height', () => {
  const hTicks = getRulerTicks(A4_WIDTH_MM);
  const majors = hTicks.filter((t) => t.kind === 'major');
  assert.equal(majors.length, 22);
  assert.equal(majors[0].label, '0');
  assert.equal(majors[21].label, '21');

  const bounds = getActiveBlockHorizontalBounds(createInitialDocument('parent-circular'), 'bodyContent');
  assert.equal(bounds.isBoxResizable, true);
  assert.ok(bounds.widthPercent > 60);
});
