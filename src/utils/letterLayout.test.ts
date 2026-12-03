import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDocument } from '../data/templates';
import {
  adjustIndentOnLines,
  applyMultilevelListOnLines,
  buildExportFileName,
  clampPercentage,
  clearListPrefixOnLines,
  clearSingleLetterBlock,
  computeDefaultBlockLayout,
  formatLetterDate,
  getEffectiveLayout,
  insertSymbolAtSelection,
  normalizeLinkHref,
  parseInlineSpans,
  parseRichLines,
  resizeBoxHorizontal,
  setListLevelOnLines,
  sortLinesInText,
  stepFontSizePt,
  stripInlineFormatting,
  toggleExtendedInlineMarker,
  toggleInlineMarkerOnSelection,
  toggleListPrefixOnLines,
  transformTextCase,
} from './letterLayout';

test('formatLetterDate formats ISO dates accurately across all styles', () => {
  assert.equal(formatLetterDate('2026-11-30', 'dd-mm-yyyy'), '30-11-2026');
  assert.equal(formatLetterDate('2026-11-30', 'dd-month-yyyy'), '30 November 2026');
  assert.equal(formatLetterDate('2026-01-05', 'month-dd-yyyy'), 'January 5, 2026');
  assert.equal(formatLetterDate('2026-11-30', 'iso'), '2026-11-30');
});

test('parseInlineSpans extracts bold, italic, and bold+italic spans accurately', () => {
  const spans = parseInlineSpans('Please submit **all documents** before ***Friday*** or *Monday*.');
  assert.deepEqual(spans, [
    { text: 'Please submit ', bold: false, italic: false },
    { text: 'all documents', bold: true, italic: false },
    { text: ' before ', bold: false, italic: false },
    { text: 'Friday', bold: true, italic: true },
    { text: ' or ', bold: false, italic: false },
    { text: 'Monday', bold: false, italic: true },
    { text: '.', bold: false, italic: false },
  ]);
});

test('parseInlineSpans extracts underline, strikethrough, subscript, superscript, highlight, and nested styles', () => {
  const spans = parseInlineSpans(
    'Formula H~2~O and x^2^ with __underline__, ~~strike~~, ==[#FEF08A]important==, and **__bold underline__**.'
  );
  assert.deepEqual(spans, [
    { text: 'Formula H', bold: false, italic: false },
    { text: '2', bold: false, italic: false, subscript: true },
    { text: 'O and x', bold: false, italic: false },
    { text: '2', bold: false, italic: false, superscript: true },
    { text: ' with ', bold: false, italic: false },
    { text: 'underline', bold: false, italic: false, underline: true },
    { text: ', ', bold: false, italic: false },
    { text: 'strike', bold: false, italic: false, strikethrough: true },
    { text: ', ', bold: false, italic: false },
    { text: 'important', bold: false, italic: false, highlightColor: '#FEF08A' },
    { text: ', and ', bold: false, italic: false },
    { text: 'bold underline', bold: true, italic: false, underline: true },
    { text: '.', bold: false, italic: false },
  ]);
});

test('parseInlineSpans extracts markdown links, bare URLs, www, and email addresses', () => {
  const spans = parseInlineSpans(
    'Register at [ZeeQue Portal](https://www.zeque.in/apply) or visit www.zeque.in. Email info@zeque.in!'
  );
  assert.deepEqual(spans, [
    { text: 'Register at ', bold: false, italic: false },
    { text: 'ZeeQue Portal', bold: false, italic: false, href: 'https://www.zeque.in/apply' },
    { text: ' or visit ', bold: false, italic: false },
    { text: 'www.zeque.in', bold: false, italic: false, href: 'https://www.zeque.in' },
    { text: '.', bold: false, italic: false },
    { text: ' Email ', bold: false, italic: false },
    { text: 'info@zeque.in', bold: false, italic: false, href: 'mailto:info@zeque.in' },
    { text: '!', bold: false, italic: false },
  ]);
});

test('normalizeLinkHref rejects unsafe protocols and normalizes valid links', () => {
  assert.equal(normalizeLinkHref('javascript:alert(1)'), undefined);
  assert.equal(normalizeLinkHref('www.zeque.in'), 'https://www.zeque.in');
  assert.equal(normalizeLinkHref('zeque.in/admissions'), 'https://zeque.in/admissions');
  assert.equal(normalizeLinkHref('https://zeque.in'), 'https://zeque.in');
  assert.equal(normalizeLinkHref('zqnetwork@zeque.in'), 'mailto:zqnetwork@zeque.in');
});

test('parseRichLines distinguishes empty, bullet, numbered, and paragraph lines', () => {
  const parsed = parseRichLines('Intro line\n\n- First item\n2. **Second** item');
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].kind, 'paragraph');
  assert.equal(parsed[1].kind, 'empty');
  assert.equal(parsed[2].kind, 'bullet');
  assert.equal(parsed[2].prefix, '•');
  assert.equal(parsed[3].kind, 'numbered');
  assert.equal(parsed[3].prefix, '2.');
  assert.equal(parsed[3].spans[0].bold, true);
});

test('clampPercentage keeps overlay coordinates safely within page bounds', () => {
  assert.equal(clampPercentage(-10, 5, 95), 5);
  assert.equal(clampPercentage(120, 5, 95), 95);
  assert.equal(clampPercentage(42.34, 5, 95), 42.3);
});

test('buildExportFileName sanitizes headings into clean file names', () => {
  assert.equal(
    buildExportFileName('Annual Day Circular / 2026!', '2026-11-30', 'pdf'),
    'zeeque-annual-day-circular-2026-2026-11-30.pdf'
  );
});

test('toggleListPrefixOnLines adds and removes bullet and numbered lists cleanly', () => {
  const input = 'Line A\nLine B';
  const bulleted = toggleListPrefixOnLines(input, 0, input.length, 'bullet');
  assert.equal(bulleted.text, '- Line A\n- Line B');

  const numbered = toggleListPrefixOnLines(bulleted.text, 0, bulleted.text.length, 'numbered');
  assert.equal(numbered.text, '1. Line A\n2. Line B');

  const unnumbered = toggleListPrefixOnLines(numbered.text, 0, numbered.text.length, 'numbered');
  assert.equal(unnumbered.text, 'Line A\nLine B');
});

test('toggleInlineMarkerOnSelection wraps and unwraps bold and italic markers', () => {
  const wrappedBold = toggleInlineMarkerOnSelection('Hello December', 6, 14, '**');
  assert.equal(wrappedBold.text, 'Hello **December**');
  const unwrappedBold = toggleInlineMarkerOnSelection(
    wrappedBold.text,
    wrappedBold.selectionStart,
    wrappedBold.selectionEnd,
    '**'
  );
  assert.equal(unwrappedBold.text, 'Hello December');

  const wrappedItalic = toggleInlineMarkerOnSelection('Hello December', 6, 14, '*');
  assert.equal(wrappedItalic.text, 'Hello *December*');
});

test('toggleExtendedInlineMarker wraps and unwraps underline, strikethrough, sub/sup, and highlight', () => {
  const under = toggleExtendedInlineMarker('Annual Day Notice', 7, 10, '__', '__');
  assert.equal(under.text, 'Annual __Day__ Notice');
  const unUnder = toggleExtendedInlineMarker(under.text, under.selectionStart, under.selectionEnd, '__', '__');
  assert.equal(unUnder.text, 'Annual Day Notice');

  const hi = toggleExtendedInlineMarker('Annual Day Notice', 0, 6, '==[#FEF08A]', '==');
  assert.equal(hi.text, '==[#FEF08A]Annual== Day Notice');
  const unHi = toggleExtendedInlineMarker(hi.text, hi.selectionStart, hi.selectionEnd, '==[#FEF08A]', '==');
  assert.equal(unHi.text, 'Annual Day Notice');

  const sub = toggleExtendedInlineMarker('H2O', 1, 2, '~', '~');
  assert.equal(sub.text, 'H~2~O');
  const sup = toggleExtendedInlineMarker('x2', 1, 2, '^', '^');
  assert.equal(sup.text, 'x^2^');
});

test('transformTextCase converts selected or full text across all 5 case modes', () => {
  const sample = 'dear parents. welcome TO zeeque!';
  assert.equal(transformTextCase(sample, 0, 0, 'upper').text, 'DEAR PARENTS. WELCOME TO ZEEQUE!');
  assert.equal(transformTextCase(sample, 0, 0, 'lower').text, 'dear parents. welcome to zeeque!');
  assert.equal(transformTextCase(sample, 0, 0, 'title').text, 'Dear Parents. Welcome To Zeeque!');
  assert.equal(transformTextCase(sample, 0, 0, 'sentence').text, 'Dear parents. Welcome to zeeque!');
  assert.equal(transformTextCase('Hello World', 0, 5, 'toggle').text, 'hELLO World');
});

test('stripInlineFormatting removes inline formatting markers from selection or full text', () => {
  const rich = 'Please **__read__** ~~old~~ ==[#FEF08A]notice== for H~2~O and x^2^.';
  assert.equal(
    stripInlineFormatting(rich, 0, 0).text,
    'Please read old notice for H2O and x2.'
  );
  assert.equal(
    stripInlineFormatting('Keep **bold** and ~~strike~~', 18, 28).text,
    'Keep **bold** and strike'
  );
});

test('stepFontSizePt steps font sizes cleanly up and down with bounds', () => {
  assert.equal(stepFontSizePt(11, 1), 11.5);
  assert.equal(stepFontSizePt(12, 1), 13);
  assert.equal(stepFontSizePt(11, -1), 10.5);
  assert.equal(stepFontSizePt(6, -1), 6);
  assert.equal(stepFontSizePt(36, 1), 36);
});

test('resizeBoxHorizontal shrinks and widens box cleanly from left and right edges', () => {
  const shrunk = resizeBoxHorizontal(10, 80, 'right', 26);
  assert.deepEqual(shrunk, { xPercent: 10, widthPercent: 16 });

  const widened = resizeBoxHorizontal(10, 16, 'right', 72);
  assert.deepEqual(widened, { xPercent: 10, widthPercent: 62 });

  const shrunkLeft = resizeBoxHorizontal(10, 62, 'left', 32);
  assert.deepEqual(shrunkLeft, { xPercent: 32, widthPercent: 40 });

  const minClamped = resizeBoxHorizontal(10, 80, 'right', 11);
  assert.deepEqual(minClamped, { xPercent: 10, widthPercent: 8 });
});

test('computeDefaultBlockLayout computes non-overlapping default block positions', () => {
  const layout = computeDefaultBlockLayout({
    margins: { topMm: 46, bottomMm: 38, leftMm: 20, rightMm: 20 },
    recipientBlock: 'To,\nAll Parents',
    subjectHeading: 'CIRCULAR 2026',
    extraHeadings: [],
    typography: {
      fontFamily: 'Plus Jakarta Sans',
      recipientFontFamily: 'Plus Jakarta Sans',
      headingFontFamily: 'Plus Jakarta Sans',
      headingFontSizePt: 12,
      fontSizePt: 11,
      lineHeight: 1.6,
      headingAlign: 'left',
      headingUnderline: true,
      bodyAlign: 'left',
    },
  });
  assert.ok(layout.refNumber.yPercent < layout.recipient.yPercent);
  assert.ok(layout.recipient.yPercent < layout.subjectHeading.yPercent);
  assert.ok(layout.subjectHeading.yPercent < layout.bodyContent.yPercent);
});

test('toggleListPrefixOnLines supports custom bullet glyphs and numbering formats', () => {
  const input = 'Apple\nBanana';
  const checkBullets = toggleListPrefixOnLines(input, 0, input.length, 'bullet', '✓');
  assert.equal(checkBullets.text, '✓ Apple\n✓ Banana');

  const upperAlpha = toggleListPrefixOnLines(
    checkBullets.text,
    0,
    checkBullets.text.length,
    'numbered',
    '-',
    'upper-alpha'
  );
  assert.equal(upperAlpha.text, 'A) Apple\nB) Banana');

  const parsed = parseRichLines('  ◦ Sub item\n    ii) Roman sub');
  assert.equal(parsed[0].kind, 'bullet');
  assert.equal(parsed[0].prefix, '◦');
  assert.equal(parsed[0].indentLevel, 1);
  assert.equal(parsed[1].kind, 'numbered');
  assert.equal(parsed[1].prefix, 'ii)');
  assert.equal(parsed[1].indentLevel, 2);
});

test('adjustIndentOnLines, applyMultilevelListOnLines, and sortLinesInText work cleanly', () => {
  const indented = adjustIndentOnLines('Top item\nChild item', 9, 19, 1);
  assert.equal(indented.text, 'Top item\n  Child item');

  const multilevel = applyMultilevelListOnLines(indented.text, 0, indented.text.length, 'numbered');
  assert.equal(multilevel.text, '1. Top item\n  a) Child item');

  const outdented = adjustIndentOnLines(multilevel.text, 12, multilevel.text.length, -1);
  assert.equal(outdented.text, '1. Top item\na) Child item');

  const sorted = sortLinesInText('2. Zebra\n1. Mango\n3. Apple', 0, 26, 'asc');
  assert.equal(sorted.text, '1. Apple\n2. Mango\n3. Zebra');
});

test('getEffectiveLayout preserves bodyPages and clearSingleLetterBlock clears bodyPage targets', () => {
  const base = createInitialDocument('blank-letter');
  const defaults = getEffectiveLayout(base);
  const withBodyPages = {
    ...base,
    layout: {
      ...defaults,
      bodyPages: {
        1: { xPercent: 15, yPercent: 25, widthPercent: 70 },
      },
    },
  };
  const resolved = getEffectiveLayout(withBodyPages);
  assert.deepEqual(resolved.bodyPages?.[1], { xPercent: 15, yPercent: 25, widthPercent: 70 });

  const cleared = clearSingleLetterBlock(withBodyPages, 'bodyPage:1');
  assert.equal(cleared.bodyContent, '');
  assert.equal(cleared.salutation, '');
});

test('insertSymbolAtSelection inserts and replaces text at cursor and supports ★/❖ bullets', () => {
  const inserted = insertSymbolAtSelection('Fee: 5000', 5, 5, '₹');
  assert.equal(inserted.text, 'Fee: ₹5000');
  assert.equal(inserted.selectionStart, 6);
  assert.equal(inserted.selectionEnd, 6);

  const replaced = insertSymbolAtSelection('Status: [ok]', 8, 12, '✓');
  assert.equal(replaced.text, 'Status: ✓');
  assert.equal(replaced.selectionStart, 9);

  const parsed = parseRichLines('★ Highlight item\n❖ Sub item');
  assert.equal(parsed[0].kind, 'bullet');
  assert.equal(parsed[0].prefix, '★');
  assert.equal(parsed[1].kind, 'bullet');
  assert.equal(parsed[1].prefix, '❖');
});

test('clearListPrefixOnLines, setListLevelOnLines, and custom defined bullets work cleanly', () => {
  const customApplied = toggleListPrefixOnLines('Alpha\nBeta', 0, 10, 'bullet', '➤');
  assert.equal(customApplied.text, '➤ Alpha\n➤ Beta');

  const parsedCustom = parseRichLines('➤ Alpha\n📌 Pinned note\n— Regular dash sentence');
  assert.equal(parsedCustom[0].kind, 'bullet');
  assert.equal(parsedCustom[0].prefix, '➤');
  assert.equal(parsedCustom[1].kind, 'bullet');
  assert.equal(parsedCustom[1].prefix, '📌');
  assert.equal(parsedCustom[2].kind, 'paragraph');

  const leveled = setListLevelOnLines(customApplied.text, 8, customApplied.text.length, 2);
  assert.equal(leveled.text, '➤ Alpha\n    ▪ Beta');

  const cleared = clearListPrefixOnLines(leveled.text, 0, leveled.text.length);
  assert.equal(cleared.text, 'Alpha\nBeta');
});
