import { useState } from 'react';
import { ArrowLeft, Check, Download, Keyboard, Plus, Save, Share2 } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export type StudioTab = 'content' | 'signature-seal' | 'templates';
export type AppView = 'dashboard' | 'letterheads' | 'editor';

interface TopBarProps {
  view: AppView;
  activeTab: StudioTab;
  hasUnsavedChanges: boolean;
  letterheadCount: number;
  maxLetterheads: number;
  onNavigateDashboard: () => void;
  onNavigateLetterheads: () => void;
  onNavigateTemplates: () => void;
  onAddLetter: () => void;
  onSelectTab: (tab: StudioTab) => void;
  onSaveLetter: () => void;
  onDownloadPdf: () => void;
  onDownloadPng: () => void;
  onOpenShortcuts: () => void;
  isExporting: boolean;
}

export function TopBar({
  view,
  activeTab,
  hasUnsavedChanges,
  letterheadCount,
  maxLetterheads,
  onNavigateDashboard,
  onNavigateLetterheads,
  onNavigateTemplates,
  onAddLetter,
  onSelectTab,
  onSaveLetter,
  onDownloadPdf,
  onDownloadPng,
  onOpenShortcuts,
  isExporting,
}: TopBarProps) {
  const [linkCopied, setLinkCopied] = useState(false);

  const handleShareApp = async () => {
    const shareUrl = new URL('./', window.location.href).href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'ZeeQue Letter Studio',
          text: 'Create official A4 letters, circulars, and certificates directly in your browser.',
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard if user cancels or share fails
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const editorTabs: { id: StudioTab; label: string; shortcut: string }[] = [
    { id: 'content', label: 'Compose', shortcut: 'Alt+1' },
    { id: 'signature-seal', label: 'Signature & Seal', shortcut: 'Alt+2' },
    { id: 'templates', label: 'Templates', shortcut: 'Alt+3' },
  ];

  return (
    <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-6 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
      {/* Zone 1: Single-line Brand Wordmark */}
      <a
        href="#top"
        onClick={(e) => {
          e.preventDefault();
          onNavigateDashboard();
        }}
        className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] rounded"
      >
        ZeeQue Letter Studio
      </a>

      {/* Zone 2: Context-aware single-line Navigation */}
      {view !== 'editor' ? (
        <nav aria-label="Workspace navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            title="Saved Letters (Alt+1)"
            onClick={onNavigateDashboard}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] rounded-t ${
              view === 'dashboard'
                ? 'border-[#0A5C94] text-[#0A5C94] font-semibold'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Saved Letters
          </button>
          <button
            type="button"
            title="Manage Letterheads (Alt+2)"
            onClick={onNavigateLetterheads}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] rounded-t ${
              view === 'letterheads'
                ? 'border-[#0A5C94] text-[#0A5C94] font-semibold'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Letterheads ({letterheadCount}/{maxLetterheads})
          </button>
          <button
            type="button"
            title="Templates (Alt+3)"
            onClick={onNavigateTemplates}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] rounded-t"
          >
            Templates
          </button>
        </nav>
      ) : (
        <nav aria-label="Editor sections" className="hidden md:flex items-center gap-5 text-sm font-medium">
          <button
            type="button"
            onClick={onNavigateDashboard}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] rounded-t"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All Letters
          </button>
          <span className="h-4 w-px bg-slate-200" aria-hidden="true" />
          {editorTabs.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={`${item.label} (${item.shortcut})`}
                onClick={() => onSelectTab(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] rounded-t ${
                  isActive
                    ? 'border-[#0A5C94] text-[#0A5C94] font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onDownloadPng}
            disabled={isExporting}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] rounded-t"
          >
            Export PNG
          </button>
        </nav>
      )}

      {/* Zone 3: Primary Action(s) */}
      <div className="flex items-center gap-2 shrink-0">
        <PWAInstallButton />

        {view !== 'editor' && (
          <button
            type="button"
            data-testid="share-app-link-btn"
            aria-label="Share or copy web app link"
            title="Copy Web App Link"
            onClick={() => void handleShareApp()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94]"
          >
            {linkCopied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                <span className="hidden sm:inline text-emerald-700">Link Copied</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5 text-[#0A5C94]" aria-hidden="true" />
                <span className="hidden sm:inline">Share Link</span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          data-testid="shortcuts-help-btn"
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
          onClick={onOpenShortcuts}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94]"
        >
          <Keyboard className="h-4 w-4" aria-hidden="true" />
        </button>

        {view !== 'editor' ? (
          <button
            type="button"
            title="Add Letter (Alt+N)"
            onClick={onAddLetter}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0A5C94] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#084A78] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] focus-visible:ring-offset-2"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Letter
          </button>
        ) : (
          <>
            <button
              type="button"
              title="Save Letter (Ctrl/Cmd+S)"
              onClick={onSaveLetter}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] ${
                hasUnsavedChanges
                  ? 'border-[#0A5C94] bg-blue-50 text-[#0A5C94] hover:bg-blue-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {hasUnsavedChanges ? (
                <Save className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              )}
              {hasUnsavedChanges ? 'Save Letter' : 'Saved'}
            </button>

            <button
              type="button"
              title="Download PDF (Ctrl/Cmd+E)"
              onClick={onDownloadPdf}
              disabled={isExporting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0A5C94] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#084A78] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A5C94] focus-visible:ring-offset-2"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {isExporting ? 'Preparing...' : 'Download PDF'}
            </button>
          </>
        )}
      </div>
    </header>
  );
}

