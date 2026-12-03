import { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';
import { isMacPlatform } from '../utils/keyboardShortcuts';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ShortcutRow {
  keys: string[];
  label: string;
}

export function KeyboardShortcutsModal({ isOpen, onClose }: KeyboardShortcutsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const mod = isMacPlatform() ? '⌘' : 'Ctrl';

  const groups: { title: string; items: ShortcutRow[] }[] = [
    {
      title: 'Workspace & File',
      items: [
        { keys: [mod, 'S'], label: 'Save letter to library' },
        { keys: [mod, 'E'], label: 'Download multi-page PDF' },
        { keys: [mod, 'P'], label: 'Print A4 letter' },
        { keys: ['Alt', 'N'], label: 'Add new letter' },
        { keys: ['Alt', '1 / 2 / 3'], label: 'Switch tabs / views' },
        { keys: ['/'], label: 'Search saved letters' },
        { keys: [mod, 'Z'], label: 'Undo clear / delete' },
        { keys: ['?'], label: 'Show / hide shortcuts' },
      ],
    },
    {
      title: 'Writing & Formatting',
      items: [
        { keys: [mod, 'B'], label: 'Bold selection or block' },
        { keys: [mod, 'I'], label: 'Italicize selection or block' },
        { keys: [mod, 'K'], label: 'Insert PDF hyperlink (Body)' },
        { keys: [mod, 'Shift', '8'], label: 'Toggle bullet list' },
        { keys: [mod, 'Shift', '7'], label: 'Toggle numbered list' },
        { keys: [mod, 'Enter'], label: 'Add Next Page break' },
        { keys: [mod, 'A', '→', 'Backspace'], label: 'Select all & remove text' },
      ],
    },
    {
      title: 'A4 Sheet & Lists',
      items: [
        { keys: ['Tab'], label: 'Focus any button, block, or checkbox' },
        { keys: ['Enter'], label: 'Edit focused block or toggle checkbox' },
        { keys: ['Arrow Keys'], label: 'Move focused block' },
        { keys: ['Shift', 'Arrows'], label: 'Move block faster' },
        { keys: ['[  /  ]'], label: 'Shrink or widen focused box' },
        { keys: [mod, 'A'], label: 'Select all blocks / saved letters' },
        { keys: ['Backspace / Del'], label: 'Remove selected block or all data' },
      ],
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Keyboard className="h-5 w-5 text-[#0A5C94]" aria-hidden="true" />
            <div>
              <h2 id="shortcuts-modal-title" className="font-display text-base font-semibold text-slate-900">
                Keyboard Shortcuts & Navigation
              </h2>
              <p className="text-xs text-slate-500">
                Navigate, format, position blocks, and export without touching the mouse.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 p-6 sm:grid-cols-3">
          {groups.map((group) => (
            <div key={group.title} className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {group.title}
              </h3>
              <ul className="space-y-2">
                {group.items.map((item) => (
                  <li key={item.label} className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-1">
                      {item.keys.map((k, idx) => (
                        <kbd
                          key={idx}
                          className="inline-flex items-center rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-slate-800 shadow-[0_1px_0_rgba(15,23,42,0.08)]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                    <span className="text-xs text-slate-600">{item.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end border-t border-slate-100 bg-slate-50 px-6 py-3 rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#0A5C94] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#084A78] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94]"
          >
            Done (Esc)
          </button>
        </div>
      </div>
    </div>
  );
}
