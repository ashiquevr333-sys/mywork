import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDocument } from '../data/templates';
import { getEffectiveLayout } from './letterLayout';
import {
  countWords,
  PAGE_BREAK_MARKER,
  paginateBodyContent,
  splitManualPageSections,
  type MeasureTextWidthFn,
} from './letterPagination';

const mockMeasureWidth: MeasureTextWidthFn = (_fontCss, sizeMm, bold, _italic, text) =>
  text.length * sizeMm * (bold ? 0.56 : 0.52);

test('splitManualPageSections splits explicit page break markers cleanly', () => {
  const sections = splitManualPageSections(
    `First page text\n${PAGE_BREAK_MARKER}\nSecond page text\n---page---\nThird page`
  );
  assert.deepEqual(sections, ['First page text', 'Second page text', 'Third page']);
});

test('paginateBodyContent automatically flows a 2000-word letter across multiple A4 pages', () => {
  const base = createInitialDocument('blank-letter');
  const paragraph = Array.from({ length: 40 }, () => 'education excellence community').join(' ');
  const twoThousandWords = Array.from({ length: 18 }, (_, i) => `${i + 1}. ${paragraph}`).join('\n\n');
  assert.ok(countWords(twoThousandWords) >= 2000);

  const doc = {
    ...base,
    bodyContent: twoThousandWords,
  };
  const layout = getEffectiveLayout(doc);
  const pages = paginateBodyContent({ doc, layout, measureWidth: mockMeasureWidth });

  assert.ok(pages.length >= 4, `Expected >= 4 pages for 2000+ words, got ${pages.length}`);
  assert.equal(pages[0].includeSalutation, true);
  assert.equal(pages[1].includeSalutation, false);
  assert.equal(pages[1].startYMm, doc.margins.topMm);
  assert.ok(pages[pages.length - 1].lines.length > 0);
});

test('paginateBodyContent honors manual page breaks even for short content', () => {
  const base = createInitialDocument('blank-letter');
  const doc = {
    ...base,
    bodyContent: `Paragraph on page 1\n${PAGE_BREAK_MARKER}\n`,
  };
  const layout = getEffectiveLayout(doc);
  const pages = paginateBodyContent({ doc, layout, measureWidth: mockMeasureWidth });

  assert.equal(pages.length, 2);
  assert.ok(pages[0].lines.length >= 1);
  assert.equal(pages[1].lines.length, 0);
  assert.equal(pages[1].startYMm, doc.margins.topMm);
});

test('paginateBodyContent applies typography.paragraphSpacing after each paragraph', () => {
  const base = createInitialDocument('blank-letter');
  const body = 'First paragraph text\nSecond paragraph text';
  const layout = getEffectiveLayout(base);

  const withoutSpacing = paginateBodyContent({
    doc: { ...base, bodyContent: body, typography: { ...base.typography, paragraphSpacing: 0 } },
    layout,
    measureWidth: mockMeasureWidth,
  });

  const withSpacing = paginateBodyContent({
    doc: { ...base, bodyContent: body, typography: { ...base.typography, paragraphSpacing: 12 } },
    layout,
    measureWidth: mockMeasureWidth,
  });

  assert.equal(withoutSpacing[0].lines.length, 2);
  assert.equal(withSpacing[0].lines.length, 2);
  assert.ok(
    withSpacing[0].lines[0].heightMm > withoutSpacing[0].lines[0].heightMm,
    'Paragraph spacing should add height after the last line of each paragraph'
  );
});

test('paginateBodyContent honors custom layout.bodyPages coordinates and width on Page 2', () => {
  const base = createInitialDocument('blank-letter');
  const doc = {
    ...base,
    bodyContent: `Page one intro paragraph.\n${PAGE_BREAK_MARKER}\nThis is a longer second page paragraph that should wrap differently when Page 2 width shrinks.`,
  };
  const baseLayout = getEffectiveLayout(doc);
  const defaultPages = paginateBodyContent({
    doc,
    layout: baseLayout,
    measureWidth: mockMeasureWidth,
  });
  assert.equal(defaultPages.length, 2);

  const customLayout = getEffectiveLayout({
    ...doc,
    layout: {
      ...baseLayout,
      bodyPages: {
        1: { xPercent: 18, yPercent: 26, widthPercent: 45 },
      },
    },
  });
  const customPages = paginateBodyContent({
    doc,
    layout: customLayout,
    measureWidth: mockMeasureWidth,
  });

  assert.equal(customPages[0].xPercent, baseLayout.bodyContent.xPercent);
  assert.equal(customPages[1].xPercent, 18);
  assert.equal(customPages[1].widthPercent, 45);
  assert.ok(Math.abs(customPages[1].startYMm - 297 * 0.26) < 0.01);
  assert.ok(
    customPages[1].lines.length > defaultPages[1].lines.length,
    'Narrower Page 2 box width should wrap Page 2 text into more lines'
  );
});
