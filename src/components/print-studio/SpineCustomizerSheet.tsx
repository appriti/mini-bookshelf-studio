import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookImage,
  Check,
  ChevronLeft,
  ChevronRight,
  Link2,
  Palette,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type {
  BackCoverStyle,
  Book,
  CoverMode,
  CoverPattern,
  SpineLayout,
  SpineStyle,
  ThicknessTier,
} from '../../types/book';
import { BACK_COVER_STYLE_LABELS, resolveBackCover } from '../../utils/backCover';
import { getEffectiveTier, PLAIN_TIER_LABELS, TIER_DIMENSIONS } from '../../utils/bookGeometry';
import { extractPaletteFromImageUrl } from '../../utils/extractPalette';
import { FlatWrapPreview } from './FlatWrapPreview';

type CustomizerTab = 'spine' | 'back' | 'front';

interface SpineCustomizerSheetProps {
  book: Book | null;
  open: boolean;
  onClose: () => void;
  sheetBooks?: Book[];
  onSelectBook?: (bookId: string) => void;
  onRemoveFromSheet?: (bookId: string) => void;
  onBookInspected?: (bookId: string) => void;
}

const SPINE_STYLES: Array<{ id: SpineStyle; label: string; sample: string }> = [
  { id: 'classic-serif', label: 'Classic Serif', sample: 'Literary & timeless' },
  { id: 'modern-bold', label: 'Modern Bold', sample: 'Crisp uppercase' },
  { id: 'minimalist-clean', label: 'Minimalist Clean', sample: 'Airy & quiet' },
];

const SPINE_LAYOUTS: Array<{ id: SpineLayout; label: string; sample: string }> = [
  { id: 'normal', label: 'Normal', sample: 'Fixed type' },
  { id: 'fit', label: 'Fit', sample: 'Auto-sized' },
  { id: 'stacked', label: 'Stacked', sample: 'Even 2-line' },
];

const COVER_MODES: Array<{ id: CoverMode; label: string; icon: typeof BookImage }> = [
  { id: 'publisher', label: 'Publisher', icon: BookImage },
  { id: 'custom', label: 'Upload Photo', icon: Upload },
  { id: 'studio', label: 'Studio Cloth', icon: Sparkles },
];

const STUDIO_MOTIFS: Array<{ id: CoverPattern; label: string }> = [
  { id: 'botanical', label: 'Botanical' },
  { id: 'celestial', label: 'Celestial' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'arch', label: 'Arch' },
  { id: 'waves', label: 'Waves' },
  { id: 'emblem', label: 'Emblem' },
];

const EDITOR_TABS: Array<{ id: CustomizerTab; label: string }> = [
  { id: 'back', label: 'Back Cover' },
  { id: 'spine', label: 'Spine & Size' },
  { id: 'front', label: 'Front Cover' },
];

export const SpineCustomizerSheet: React.FC<SpineCustomizerSheetProps> = ({
  book,
  open,
  onClose,
  sheetBooks,
  onSelectBook,
  onRemoveFromSheet,
  onBookInspected,
}) => {
  const {
    customizeSpine,
    uploadCoverFile,
    fetchPublisherCover,
    pushToast,
    dismissAllToasts,
    markBookChecked,
    checkedBookIds,
    bookSizeMode,
    defaultBackCoverStyle,
  } = useStudio();

  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const titleId = useId();
  const baseTabId = useId();
  const noteInputId = useId();
  const isOpen = Boolean(open && book);

  const [activeTab, setActiveTab] = useState<CustomizerTab>('spine');
  const [urlDraft, setUrlDraft] = useState('');
  const [backTextDraft, setBackTextDraft] = useState('');
  const [isSampling, setIsSampling] = useState(false);
  const [isRecheckingPublisher, setIsRecheckingPublisher] = useState(false);
  const [recheckFeedback, setRecheckFeedback] = useState<'idle' | 'done'>('idle');
  const recheckTimerRef = useRef<number | null>(null);
  const recheckSeqRef = useRef(0);

  // Sync native <dialog> open/close state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dismissAllToasts();
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [dismissAllToasts, isOpen]);

  // Reset returnValue on native close & sync state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      if (isOpen) onClose();
    };

    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('close', handleClose);
    };
  }, [isOpen, onClose]);

  // Progressive fallback for browsers without native dialog closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  // Reset tab to Spine & Size whenever sheet newly opens
  useEffect(() => {
    if (open) {
      setActiveTab('spine');
    }
  }, [open]);

  // Clear re-check status and pending timers on book change, close, or unmount
  useEffect(() => {
    recheckSeqRef.current += 1;
    setIsRecheckingPublisher(false);
    setRecheckFeedback('idle');
    if (recheckTimerRef.current !== null) {
      window.clearTimeout(recheckTimerRef.current);
      recheckTimerRef.current = null;
    }
    return () => {
      recheckSeqRef.current += 1;
      if (recheckTimerRef.current !== null) {
        window.clearTimeout(recheckTimerRef.current);
        recheckTimerRef.current = null;
      }
    };
  }, [book?.id, open]);

  // Sync draft note & mark book Checked when viewing/stepping onto a book
  useEffect(() => {
    if (!open || !book) return;
    setBackTextDraft(book.backCoverText ?? '');
    markBookChecked(book.id);
    onBookInspected?.(book.id);
  }, [book?.id, book?.backCoverText, markBookChecked, onBookInspected, open]);

  const commitDirtyBackText = async () => {
    if (!book) return;
    const trimmed = backTextDraft.trim();
    const saved = (book.backCoverText ?? '').trim();
    if (trimmed !== saved) {
      await customizeSpine(book.id, { backCoverText: trimmed || null });
    }
  };

  const handleDone = async () => {
    await commitDirtyBackText();
    onClose();
  };

  const sheetList = sheetBooks ?? [];
  const currentSheetIdx = book ? sheetList.findIndex((b) => b.id === book.id) : -1;
  const canStepSheet = sheetList.length > 1 && currentSheetIdx >= 0 && Boolean(onSelectBook);

  const handleStep = async (delta: -1 | 1) => {
    if (!canStepSheet || !onSelectBook) return;
    await commitDirtyBackText();
    const nextIdx = (currentSheetIdx + delta + sheetList.length) % sheetList.length;
    onSelectBook(sheetList[nextIdx].id);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % EDITOR_TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + EDITOR_TABS.length) % EDITOR_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = EDITOR_TABS.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    setActiveTab(EDITOR_TABS[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  };

  const applyExtractedPalette = async (imageUrl: string, successText: string) => {
    if (!book) return;
    setIsSampling(true);
    try {
      const extracted = await extractPaletteFromImageUrl(imageUrl);
      if (extracted) {
        await customizeSpine(book.id, {
          paletteSwatches: extracted,
          spineColor: extracted[0],
        });
      }
      pushToast(successText, 'sage');
    } finally {
      setIsSampling(false);
    }
  };

  const handleSelectCoverMode = async (mode: CoverMode) => {
    if (!book) return;
    if (mode === 'publisher') {
      setIsSampling(true);
      try {
        await fetchPublisherCover(book.id);
        markBookChecked(book.id);
      } finally {
        setIsSampling(false);
      }
      return;
    }
    await customizeSpine(book.id, { coverMode: mode });
  };

  const handleRecheckPublisherCover = async () => {
    if (!book || isRecheckingPublisher) return;
    const targetBookId = book.id;
    const seq = ++recheckSeqRef.current;
    if (recheckTimerRef.current !== null) {
      window.clearTimeout(recheckTimerRef.current);
      recheckTimerRef.current = null;
    }
    setIsRecheckingPublisher(true);
    setRecheckFeedback('idle');
    try {
      await Promise.all([
        fetchPublisherCover(targetBookId),
        new Promise<void>((resolve) => window.setTimeout(resolve, 650)),
      ]);
      markBookChecked(targetBookId);
      if (recheckSeqRef.current !== seq) return;
      setIsRecheckingPublisher(false);
      setRecheckFeedback('done');
      pushToast('Checked publisher cover', 'sage');
      recheckTimerRef.current = window.setTimeout(() => {
        if (recheckSeqRef.current === seq) {
          setRecheckFeedback('idle');
        }
        recheckTimerRef.current = null;
      }, 1800);
    } finally {
      if (recheckSeqRef.current === seq) {
        setIsRecheckingPublisher(false);
      }
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!book) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setIsSampling(true);
    try {
      await uploadCoverFile(book.id, file);
      markBookChecked(book.id);
    } finally {
      setIsSampling(false);
    }
    e.target.value = '';
  };

  const handleApplyUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!book) return;
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    await customizeSpine(book.id, {
      coverMode: 'custom',
      customCoverUrl: trimmed,
    });
    setUrlDraft('');
    await applyExtractedPalette(trimmed, 'Applied custom cover URL');
  };

  const handleClearUpload = async () => {
    if (!book) return;
    await customizeSpine(book.id, {
      coverMode: 'studio',
      customCoverUrl: undefined,
    });
    pushToast('Switched back to Studio Cloth cover');
  };

  const effectiveTier = book ? getEffectiveTier(book.thicknessTier, bookSizeMode) : 'standard';
  const activeRequestedBack = book ? (book.backCoverStyle ?? defaultBackCoverStyle) : defaultBackCoverStyle;
  const resolvedBack = book ? resolveBackCover(book, defaultBackCoverStyle) : null;
  const activeCoverMode: CoverMode = book?.coverMode ?? 'studio';
  const tiers: ThicknessTier[] = ['thin', 'standard', 'brick'];
  const isOnSheet = Boolean(book && sheetList.some((b) => b.id === book.id) && onRemoveFromSheet);

  const closedByProp = { closedby: 'any' } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="fullscreen-dialog"
      {...closedByProp}
    >
      {book ? (
        <>
          {/* Compact Top Bar (~54px) */}
          <header
            className="flex h-[54px] shrink-0 items-center justify-between gap-2 border-b px-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <button
              type="button"
              onClick={handleDone}
              aria-label="Back"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[#F2E2DA]/60 active:scale-95"
              style={{ color: 'var(--ink-primary)' }}
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="min-w-0 flex-1 text-center">
              <h1
                id={titleId}
                className="font-serif-editorial truncate text-[15px] font-semibold leading-tight"
                style={{ color: 'var(--ink-primary)' }}
              >
                {book.title}
              </h1>
              <p
                className="truncate text-[11px] leading-tight"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {book.author} · {PLAIN_TIER_LABELS[effectiveTier]}
              </p>
            </div>

            <button
              type="button"
              onClick={handleDone}
              className="min-h-[38px] shrink-0 rounded-full px-4 text-xs font-semibold text-white transition-transform active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Save
            </button>
          </header>

          {/* Slim Interactive Flat Wrap Stage */}
          <div
            className="shrink-0 border-b px-4 py-2.5 space-y-2"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            {canStepSheet && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleStep(-1)}
                  aria-label="Previous book on sheet"
                  className="inline-flex min-h-[32px] items-center gap-0.5 rounded-full border px-2.5 text-[11px] font-semibold transition-colors hover:bg-[#F2E2DA]/50 active:scale-[0.98]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Prev</span>
                </button>

                <div className="flex items-center gap-1.5 text-[11.5px]">
                  <span className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                    Book {currentSheetIdx + 1} of {sheetList.length}
                  </span>
                  {checkedBookIds.includes(book.id) && (
                    <span
                      className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: 'var(--accent-sage-soft)',
                        color: 'var(--accent-sage-ink)',
                      }}
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={2.8} aria-hidden="true" />
                      <span>Checked</span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleStep(1)}
                  aria-label="Next book on sheet"
                  className="inline-flex min-h-[32px] items-center gap-0.5 rounded-full border px-2.5 text-[11px] font-semibold transition-colors hover:bg-[#F2E2DA]/50 active:scale-[0.98]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <FlatWrapPreview
              book={book}
              showBleedGuide
              compact
              activePanel={activeTab}
              onSelectPanel={setActiveTab}
            />
          </div>

          {/* Pinned Segmented Tab Bar */}
          <div
            className="shrink-0 border-b px-4 py-2"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div
              role="tablist"
              aria-label="Wrap customization sections"
              className="grid grid-cols-3 gap-1 rounded-2xl border p-1"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {EDITOR_TABS.map((tab, idx) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[idx] = el;
                    }}
                    id={`${baseTabId}-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    tabIndex={active ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className="relative min-h-[40px] rounded-xl px-2 text-xs font-semibold transition-all"
                    style={{
                      backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                      color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                      boxShadow: active ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
                    }}
                  >
                    <span>{tab.label}</span>
                    {active && (
                      <span
                        className="absolute bottom-1 left-3 right-3 h-[2px] rounded-full"
                        style={{ backgroundColor: 'var(--accent-primary)' }}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Generous Scrollable Controls Panel */}
          <div
            className="studio-scroller flex-1 min-h-0 overflow-y-auto px-4 py-4"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            <div className="space-y-4">

          {/* Tab 1: Back Cover */}
          <div
            role="tabpanel"
            aria-labelledby={`${baseTabId}-tab-back`}
            hidden={activeTab !== 'back'}
          >
            <div className="space-y-3.5">
              <div className="flex items-baseline justify-between">
                <h2
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Back Cover Style
                </h2>
                <span className="font-mono-stamp text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  {book.backCoverStyle
                    ? 'Custom choice'
                    : `Default: ${BACK_COVER_STYLE_LABELS[defaultBackCoverStyle]}`}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: null, label: 'Default', sub: BACK_COVER_STYLE_LABELS[defaultBackCoverStyle] },
                    { id: 'quote' as BackCoverStyle, label: 'Quote', sub: 'Note / blurb' },
                    { id: 'bookplate' as BackCoverStyle, label: 'Bookplate', sub: 'Ex Libris' },
                    { id: 'minimal' as BackCoverStyle, label: 'Minimal', sub: 'Colophon' },
                  ] as const
                ).map((opt) => {
                  const active = (book.backCoverStyle ?? null) === opt.id;
                  return (
                    <button
                      key={opt.id ?? 'default'}
                      type="button"
                      aria-pressed={active}
                      onClick={() => customizeSpine(book.id, { backCoverStyle: opt.id })}
                      className="min-h-[48px] rounded-xl border px-1.5 py-1.5 text-center transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                        borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                      }}
                    >
                      <p className="text-[11px] font-semibold leading-tight" style={{ color: 'var(--ink-primary)' }}>
                        {opt.label}
                      </p>
                      <p className="mt-0.5 text-[9.5px] leading-tight" style={{ color: 'var(--ink-secondary)' }}>
                        {opt.sub}
                      </p>
                    </button>
                  );
                })}
              </div>

              {activeRequestedBack === 'quote' ? (
                <div
                  className="rounded-2xl border p-3 space-y-2.5"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  {!book.backCoverText && resolvedBack?.text && (
                    <div
                      className="rounded-xl border p-2.5 space-y-1.5"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[11px] font-semibold"
                          style={{ color: 'var(--ink-secondary)' }}
                        >
                          Currently printing ({resolvedBack.source === 'quote' ? 'saved quote' : 'reading note'}):
                        </span>
                        <button
                          type="button"
                          onClick={() => setBackTextDraft(resolvedBack.text.slice(0, 180))}
                          className="inline-flex min-h-[44px] items-center px-2 text-[11px] font-semibold underline underline-offset-2"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          Copy to edit
                        </button>
                      </div>
                      <p
                        className="font-serif-editorial text-[13.5px] italic leading-relaxed"
                        style={{ color: 'var(--ink-primary)' }}
                      >
                        &ldquo;{resolvedBack.text}&rdquo;
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={noteInputId}
                      className="text-xs font-semibold"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      Back Cover Quote or Note
                    </label>
                    {resolvedBack?.usedBookplateFallback && (
                      <span className="text-[10.5px]" style={{ color: 'var(--accent-primary)' }}>
                        Uses Bookplate until note added
                      </span>
                    )}
                  </div>

                  <textarea
                    id={noteInputId}
                    rows={3}
                    maxLength={180}
                    value={backTextDraft}
                    onChange={(e) => setBackTextDraft(e.target.value)}
                    placeholder="Type or edit a favorite quote or reading memory to print on the back cover..."
                    className="w-full resize-none rounded-xl border px-3 py-2.5 text-[13.5px] leading-relaxed"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-primary)',
                    }}
                  />

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                      {backTextDraft.trim().length}/180 chars
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(book.backCoverText || backTextDraft.trim()) && (
                        <button
                          type="button"
                          onClick={async () => {
                            setBackTextDraft('');
                            await customizeSpine(book.id, { backCoverText: null });
                            pushToast('Cleared custom back cover note');
                          }}
                          className="min-h-[44px] rounded-xl border px-3.5 text-xs font-medium"
                          style={{
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          Clear
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={backTextDraft.trim() === (book.backCoverText ?? '').trim()}
                        onClick={async () => {
                          const trimmed = backTextDraft.trim();
                          await customizeSpine(book.id, { backCoverText: trimmed || null });
                          pushToast(
                            trimmed ? 'Updated back cover note' : 'Cleared custom back cover note',
                            'sage'
                          );
                        }}
                        className="min-h-[44px] rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-40"
                        style={{ backgroundColor: 'var(--ink-primary)' }}
                      >
                        Apply Note
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className="rounded-2xl border p-3 text-xs leading-relaxed"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  {activeRequestedBack === 'bookplate'
                    ? 'Prints a framed Ex Libris bookplate with finish month, star rating, and barcode.'
                    : 'Prints a quiet minimalist colophon and barcode matching your spine color.'}
                </div>
              )}
            </div>
          </div>

          {/* Tab 2: Spine & Size */}
          <div
            role="tabpanel"
            aria-labelledby={`${baseTabId}-tab-spine`}
            hidden={activeTab !== 'spine'}
          >
            <div className="space-y-4">
              <section className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <h2
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Spine Color
                  </h2>
                  <span
                    className="font-mono-stamp text-[10px]"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {book.spineColor.toUpperCase()}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {book.paletteSwatches.map((swatch) => {
                    const active = book.spineColor.toLowerCase() === swatch.toLowerCase();
                    return (
                      <button
                        key={swatch}
                        type="button"
                        onClick={() => customizeSpine(book.id, { spineColor: swatch })}
                        aria-label={`Select spine color ${swatch}`}
                        aria-pressed={active}
                        className="relative flex h-11 w-11 items-center justify-center rounded-full border-2 transition-transform active:scale-95"
                        style={{
                          backgroundColor: swatch,
                          borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                        }}
                      >
                        {active && (
                          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/95 text-[#241F1C]">
                            <Check className="h-3 w-3" strokeWidth={2.8} aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    );
                  })}

                  <label
                    className="relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-dashed transition-colors hover:bg-[#F2E2DA]/40"
                    style={{
                      borderColor: 'var(--ink-secondary)',
                      backgroundColor: 'var(--bg-canvas)',
                      color: 'var(--ink-secondary)',
                    }}
                    aria-label="Custom spine color"
                  >
                    <Palette className="h-4 w-4" aria-hidden="true" />
                    <input
                      type="color"
                      value={book.spineColor}
                      onChange={(e) => customizeSpine(book.id, { spineColor: e.target.value })}
                      aria-label="Pick custom spine color"
                      className="sr-only"
                    />
                  </label>
                </div>
              </section>

              <section className="space-y-2">
                <h2
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Spine Typography
                </h2>
                <div className="grid grid-cols-3 gap-2">
                  {SPINE_STYLES.map((style) => {
                    const active = book.spineStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => customizeSpine(book.id, { spineStyle: style.id })}
                        className="min-h-[54px] rounded-xl border p-2 text-left transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                          borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                        }}
                      >
                        <p
                          className={`text-xs ${
                            style.id === 'classic-serif'
                              ? 'font-serif-editorial font-semibold'
                              : style.id === 'modern-bold'
                                ? 'font-sans-ui font-bold uppercase'
                                : 'font-sans-ui font-medium'
                          }`}
                          style={{ color: 'var(--ink-primary)' }}
                        >
                          {style.label}
                        </p>
                        <p className="mt-0.5 text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                          {style.sample}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-2">
                <h2
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Spine Text Fit
                </h2>
                <div className="grid grid-cols-3 gap-2">
                  {SPINE_LAYOUTS.map((layout) => {
                    const active = (book.spineLayout ?? 'fit') === layout.id;
                    return (
                      <button
                        key={layout.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => customizeSpine(book.id, { spineLayout: layout.id })}
                        className="min-h-[50px] rounded-xl border p-2 text-left transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                          borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                        }}
                      >
                        <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                          {layout.label}
                        </p>
                        <p className="mt-0.5 text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                          {layout.sample}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <h2
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Matching Blank Size
                  </h2>
                  <span className="font-mono-stamp text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                    {bookSizeMode === 'standard-only' ? 'All Same Size' : `${book.pageCount} pages`}
                  </span>
                </div>
                {bookSizeMode === 'standard-only' ? (
                  <div
                    className="rounded-xl border px-3 py-2.5 text-xs"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    Locked to <strong style={{ color: 'var(--ink-primary)' }}>Regular (same size)</strong>.
                    Change Book Sizes in Workshop → Settings if you use Thin or Thick blanks.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {tiers.map((tierId) => {
                      const spec = TIER_DIMENSIONS[tierId];
                      const active = effectiveTier === tierId;
                      const feelLabel =
                        tierId === 'thin'
                          ? 'Thin feel'
                          : tierId === 'brick'
                            ? 'Chunky feel'
                            : 'Regular feel';
                      return (
                        <button
                          key={tierId}
                          type="button"
                          aria-pressed={active}
                          onClick={() => customizeSpine(book.id, { thicknessTier: tierId })}
                          className="min-h-[58px] rounded-xl border p-2 text-center transition-colors"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                            borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                          }}
                        >
                          <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                            {PLAIN_TIER_LABELS[tierId]}
                          </p>
                          <p className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                            {feelLabel}
                          </p>
                          <p className="text-[9.5px]" style={{ color: 'var(--ink-secondary)' }}>
                            {spec.pageRange}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Tab 3: Front Cover */}
          <div
            role="tabpanel"
            aria-labelledby={`${baseTabId}-tab-front`}
            hidden={activeTab !== 'front'}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Front Cover Artwork
                </h2>
                {isSampling && (
                  <span className="font-mono-stamp text-[10.5px]" style={{ color: 'var(--accent-primary)' }}>
                    Matching spine colors...
                  </span>
                )}
              </div>

              <div
                className="grid grid-cols-3 gap-1 rounded-xl border p-1"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                {COVER_MODES.map((mode) => {
                  const Icon = mode.icon;
                  const active = activeCoverMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectCoverMode(mode.id)}
                      className="flex min-h-[44px] items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-all"
                      style={{
                        backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                        color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                        boxShadow: active ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
                      }}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              {activeCoverMode === 'publisher' && (
                <div
                  className="rounded-2xl border px-3 py-3 text-xs leading-relaxed space-y-2.5"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <p>
                    Auto-fetches the publisher edition by ISBN ({book.isbn || 'none'}) and falls back
                    smoothly to Studio Cloth if an edition isn&apos;t indexed.
                  </p>
                  <button
                    type="button"
                    disabled={isRecheckingPublisher}
                    onClick={handleRecheckPublisherCover}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-all active:scale-[0.98] disabled:opacity-80"
                    style={
                      recheckFeedback === 'done'
                        ? {
                            backgroundColor: 'var(--accent-sage-soft)',
                            borderColor: 'var(--accent-sage)',
                            color: 'var(--accent-sage-ink)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--ink-primary)',
                          }
                    }
                  >
                    {recheckFeedback === 'done' ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <RefreshCw
                        className={
                          isRecheckingPublisher ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'
                        }
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {isRecheckingPublisher
                        ? 'Checking Publisher...'
                        : recheckFeedback === 'done'
                          ? 'Publisher Checked'
                          : 'Re-check Publisher Cover'}
                    </span>
                  </button>
                </div>
              )}

              {activeCoverMode === 'custom' && (
                <div
                  className="rounded-2xl border p-3 space-y-2.5"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="sr-only"
                  />

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors hover:bg-[#FFFDF9]"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{book.customCoverUrl ? 'Replace Cover Photo' : 'Upload Cover Photo'}</span>
                    </button>

                    {book.customCoverUrl && (
                      <button
                        type="button"
                        onClick={handleClearUpload}
                        aria-label="Remove uploaded cover"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors hover:bg-[#F2E2DA]/50"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <form onSubmit={handleApplyUrl} className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <Link2
                        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                        style={{ color: 'var(--ink-secondary)' }}
                        aria-hidden="true"
                      />
                      <input
                        type="url"
                        aria-label="Paste cover image URL"
                        value={urlDraft}
                        onChange={(e) => setUrlDraft(e.target.value)}
                        placeholder="Or paste cover image URL..."
                        className="min-h-[44px] w-full rounded-xl border pl-8 pr-2.5 text-xs"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--ink-primary)',
                        }}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!urlDraft.trim()}
                      className="min-h-[44px] shrink-0 rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-40"
                      style={{ backgroundColor: 'var(--ink-primary)' }}
                    >
                      Apply
                    </button>
                  </form>
                </div>
              )}

              {activeCoverMode === 'studio' && (
                <div className="space-y-2">
                  <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                    Choose a linen motif for your Studio Cloth cover:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {STUDIO_MOTIFS.map((motif) => {
                      const active = book.coverPattern === motif.id;
                      return (
                        <button
                          key={motif.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => customizeSpine(book.id, { coverPattern: motif.id })}
                          className="min-h-[44px] rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                            borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                            color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                          }}
                        >
                          {motif.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {isOnSheet && onRemoveFromSheet && (
            <div
              className="mt-5 border-t pt-3 flex justify-center"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <button
                type="button"
                onClick={() => {
                  const removedId = book.id;
                  const remaining = sheetList.filter((b) => b.id !== removedId);
                  onRemoveFromSheet(removedId);
                  if (remaining.length > 0 && onSelectBook) {
                    onSelectBook(remaining[0].id);
                  } else {
                    onClose();
                  }
                }}
                className="min-h-[44px] rounded-xl px-4 text-xs font-medium transition-colors hover:bg-[#F6F2E9]"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Remove from Sheet
              </button>
            </div>
          )}
            </div>
          </div>
        </>
      ) : (
        <span id={titleId} className="sr-only">
          Customize Wrap
        </span>
      )}
    </dialog>
  );
};
