export type GlobalShortcutAction =
  | 'save-letter'
  | 'download-pdf'
  | 'print-letter'
  | 'add-letter'
  | 'next-page'
  | 'tab-1'
  | 'tab-2'
  | 'tab-3'
  | 'focus-search'
  | 'toggle-shortcuts-help'
  | 'select-all'
  | 'undo'
  | 'escape';

export interface ShortcutKeyEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isEditableTarget?: boolean;
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (tag === 'INPUT') {
    const inputType = ((target as HTMLInputElement).type || 'text').toLowerCase();
    const nonTextTypes = new Set([
      'checkbox',
      'radio',
      'button',
      'submit',
      'reset',
      'file',
      'range',
      'color',
    ]);
    return !nonTextTypes.has(inputType);
  }
  return target.isContentEditable;
}

export function resolveGlobalShortcut(
  event: ShortcutKeyEventLike
): GlobalShortcutAction | null {
  const mod = Boolean(event.ctrlKey || event.metaKey);
  const alt = Boolean(event.altKey);
  const shift = Boolean(event.shiftKey);
  const keyLower = event.key.toLowerCase();

  if (event.key === 'Escape') {
    return 'escape';
  }

  // Primary modifier shortcuts work even while typing in inputs/textareas
  if (mod && !alt) {
    if (keyLower === 's' && !shift) return 'save-letter';
    if (keyLower === 'e' && !shift) return 'download-pdf';
    if (keyLower === 'p' && !shift) return 'print-letter';
    if (event.key === 'Enter' && !shift) return 'next-page';

    // Non-input canvas / table Select All and Undo
    if (!event.isEditableTarget && !shift) {
      if (keyLower === 'a') return 'select-all';
      if (keyLower === 'z') return 'undo';
    }
  }

  // Alt + 1/2/3 switches tabs or views; Alt + N creates a new letter
  if (alt && !mod) {
    if (keyLower === 'n') return 'add-letter';
    if (event.key === '1') return 'tab-1';
    if (event.key === '2') return 'tab-2';
    if (event.key === '3') return 'tab-3';
  }

  // Non-editable single-key shortcuts
  if (!event.isEditableTarget && !mod && !alt) {
    if (event.key === '/' && !shift) return 'focus-search';
    if (event.key === '?') return 'toggle-shortcuts-help';
    if (keyLower === 'n' && !shift) return 'add-letter';
  }

  return null;
}

export type RichTextShortcutAction =
  | 'bold'
  | 'italic'
  | 'link'
  | 'bullet-list'
  | 'numbered-list';

export function resolveRichTextShortcut(
  event: ShortcutKeyEventLike
): RichTextShortcutAction | null {
  const mod = Boolean(event.ctrlKey || event.metaKey);
  if (!mod || event.altKey) return null;

  const keyLower = event.key.toLowerCase();
  const shift = Boolean(event.shiftKey);

  if (keyLower === 'b' && !shift) return 'bold';
  if (keyLower === 'i' && !shift) return 'italic';
  if (keyLower === 'k' && !shift) return 'link';
  if (shift && (event.key === '8' || event.key === '*')) return 'bullet-list';
  if (shift && (event.key === '7' || event.key === '&')) return 'numbered-list';

  return null;
}

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
}
