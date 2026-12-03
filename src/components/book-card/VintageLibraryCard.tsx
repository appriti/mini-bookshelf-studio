import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Nfc, SlidersHorizontal, Star, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { BackCoverStyle, Book } from '../../types/book';
import { getEffectiveTier, PLAIN_TIER_LABELS, TIER_DIMENSIONS } from '../../utils/bookGeometry';
import { getSpineInkColor } from '../../utils/colorContrast';
import { readNfcCraftSession } from '../../utils/nfcCraftSession';
import {
  buildTagUrl,
  getNextAvailableTagId,
  getWebNfcCapability,
  isNfcInvalidStateError,
  startNfcForegroundGuard,
  writeUrlToNfcTag,
  type WebNfcCapability,
} from '../../utils/webNfc';
import { BookCoverArt } from '../common/BookCoverArt';
import { NfcWriteSheet, type NfcWriteState } from '../common/NfcWriteSheet';
import { SpineTitleText } from '../common/SpineTitleText';
import { BottomSheet } from '../layout/BottomSheet';
import { SpineCustomizerSheet } from '../print-studio/SpineCustomizerSheet';
import { QuotesScratchpad } from './QuotesScratchpad';

interface VintageLibraryCardProps {
  book: Book;
  openedFromTagId?: string;
}

const PLAIN_BACK_STYLE_LABELS: Record<BackCoverStyle, string> = {
  quote: 'Favorite Quote',
  bookplate: 'Library Bookplate',
  minimal: 'Minimal Back',
};

function formatStarsSummary(rating: number): string {
  const full = Math.floor(rating);
  const hasHalf = rating % 1 >= 0.5;
  let stars = '';
  for (let i = 0; i < 5; i += 1) {
    if (i < full) stars += '★';
    else if (i === full && hasHalf) stars += '½';
    else stars += '☆';
  }
  return `${stars} ${rating.toFixed(1)}`;
}

export const VintageLibraryCard: React.FC<VintageLibraryCardProps> = ({
  book,
  openedFromTagId,
}) => {
  const navigate = useNavigate();
  const {
    books,
    updateBook,
    deleteBook,
    stageSingleBookForCraft,
    setCraftStep,
    claimNfcTag,
    nfcBindings,
    pushToast,
    bookSizeMode,
    nfcEnabled,
    defaultBackCoverStyle,
  } = useStudio();

  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [repairOpen, setRepairOpen] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [tagDraft, setTagDraft] = useState(book.nfcTagId || '042');

  const abortControllerRef = useRef<AbortController | null>(null);
  const guardControllerRef = useRef<AbortController | null>(null);
  const guardTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [writeState, setWriteState] = useState<NfcWriteState>('idle');
  const [writeError, setWriteError] = useState<string | null>(null);
  const [writeSheetOpen, setWriteSheetOpen] = useState(false);
  const [pendingTagId, setPendingTagId] = useState('001');
  const [sheetCapability, setSheetCapability] = useState<WebNfcCapability>(() =>
    getWebNfcCapability()
  );

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      guardControllerRef.current?.abort();
      if (guardTimerRef.current) {
        window.clearTimeout(guardTimerRef.current);
      }
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const printedCount = books.filter((b) => b.status === 'printed').length;
  const recentCraftSession = readNfcCraftSession();
  const hasRecentCraftBatch =
    nfcEnabled && (printedCount > 0 || Boolean(recentCraftSession?.active));

  const targetDefaultTagId = getNextAvailableTagId(nfcBindings, book.nfcTagId);

  const effectiveTier = getEffectiveTier(book.thicknessTier, bookSizeMode);
  const tier = TIER_DIMENSIONS[effectiveTier];
  const plainBlankName =
    bookSizeMode === 'standard-only' ? 'Regular (same size)' : PLAIN_TIER_LABELS[effectiveTier];
  const blankStampLabel =
    bookSizeMode === 'standard-only'
      ? 'Regular (same size)'
      : `${PLAIN_TIER_LABELS[effectiveTier]} blank`;

  const spineInk = getSpineInkColor(book.spineColor);
  const effectiveStatus = !nfcEnabled && book.status === 'printed' ? 'shelved' : book.status;

  const topStatusPill =
    effectiveStatus === 'shelved'
      ? {
          label: 'Shelved ✓',
          backgroundColor: 'var(--accent-sage)',
          color: '#FFFDF9',
        }
      : effectiveStatus === 'printed'
        ? {
            label: 'Printed · Ready to Wrap',
            backgroundColor: 'var(--accent-sage-soft)',
            color: 'var(--accent-sage-ink)',
          }
        : {
            label: 'Waiting for Cover',
            backgroundColor: 'var(--accent-soft)',
            color: 'var(--accent-primary)',
          };

  const resolvedBackStyle: BackCoverStyle = book.backCoverStyle || defaultBackCoverStyle;
  const backStyleLabel = PLAIN_BACK_STYLE_LABELS[resolvedBackStyle];

  const ratingChoices = [3.0, 3.5, 4.0, 4.5, 5.0];

  const handleStageAndOpenCraft = () => {
    stageSingleBookForCraft(book.id);
    navigate('/print');
  };

  const handleWrapAndPair = () => {
    setCraftStep(4);
    navigate('/print');
  };

  const handleRepairTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tagDraft.replace(/[^0-9A-Za-z]/g, '').padStart(3, '0');
    await claimNfcTag(cleaned, book.id);
    setRepairOpen(false);
  };

  const stopTempForegroundGuard = () => {
    if (guardTimerRef.current) {
      window.clearTimeout(guardTimerRef.current);
      guardTimerRef.current = null;
    }
    if (guardControllerRef.current) {
      guardControllerRef.current.abort();
      guardControllerRef.current = null;
    }
  };

  const handleCancelWrite = () => {
    abortControllerRef.current?.abort();
    stopTempForegroundGuard();
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setWriteState('idle');
    setWriteError(null);
    setWriteSheetOpen(false);
  };

  const beginPhysicalTagWrite = async (targetTagId: string) => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    stopTempForegroundGuard();

    const cap = getWebNfcCapability();
    setSheetCapability(cap);
    setPendingTagId(targetTagId);
    setWriteError(null);
    setWriteSheetOpen(true);

    if (cap !== 'supported') {
      setWriteState('idle');
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setWriteState('writing');

    const guardCtrl = new AbortController();
    guardControllerRef.current = guardCtrl;

    try {
      await startNfcForegroundGuard(guardCtrl.signal);
      if (controller.signal.aborted) return;

      const tagUrl = buildTagUrl(targetTagId);
      try {
        await writeUrlToNfcTag(tagUrl, controller.signal);
      } catch (writeErr) {
        if (isNfcInvalidStateError(writeErr)) {
          stopTempForegroundGuard();
          await writeUrlToNfcTag(tagUrl, controller.signal);
          const postGuardCtrl = new AbortController();
          guardControllerRef.current = postGuardCtrl;
          void startNfcForegroundGuard(postGuardCtrl.signal);
        } else {
          throw writeErr;
        }
      }

      if (controller.signal.aborted) return;
      await claimNfcTag(targetTagId, book.id);
      setWriteState('success');
      guardTimerRef.current = window.setTimeout(() => {
        stopTempForegroundGuard();
      }, 3000);
      closeTimerRef.current = window.setTimeout(() => {
        setWriteSheetOpen(false);
        setWriteState('idle');
        setWriteError(null);
      }, 650);
    } catch (err) {
      stopTempForegroundGuard();
      const isAbort =
        controller.signal.aborted ||
        (err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name?: string }).name === 'AbortError');
      if (isAbort) {
        setWriteState('idle');
        setWriteError(null);
        setWriteSheetOpen(false);
        return;
      }
      setWriteState('error');
      setWriteError(err instanceof Error ? err.message : 'Could not write NFC tag');
    }
  };

  const stepRating = (delta: -0.5 | 0.5) => {
    const next = Math.max(0.5, Math.min(5.0, Math.round((book.rating + delta) * 2) / 2));
    if (next !== book.rating) {
      updateBook(book.id, { rating: next });
    }
  };

  return (
    <div className="min-h-full flex flex-col">
      {/* Sticky Top Bar */}
      <header
        className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 py-2.5 border-b backdrop-blur-sm"
        style={{
          backgroundColor: 'rgba(246, 242, 233, 0.94)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {hasRecentCraftBatch ? (
          <button
            type="button"
            onClick={() => {
              setCraftStep(4);
              navigate('/print?step=4');
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[#FFFDF9]"
            style={{
              backgroundColor: 'var(--accent-sage-soft)',
              borderColor: 'var(--accent-sage)',
              color: 'var(--accent-sage-ink)',
            }}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>
              Craft Lane{printedCount > 0 ? ` (${printedCount})` : ''}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => navigate('/shelf')}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Bookcase</span>
          </button>
        )}

        <span
          className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
          style={{
            backgroundColor: topStatusPill.backgroundColor,
            color: topStatusPill.color,
          }}
        >
          {topStatusPill.label}
        </span>
      </header>

      {/* Main Journal-First Body */}
      <div className="flex-1 px-4 py-4 space-y-4">
        {openedFromTagId && hasRecentCraftBatch && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5"
            style={{
              backgroundColor: 'var(--accent-sage-soft)',
              borderColor: 'var(--accent-sage)',
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2
                className="h-4 w-4 shrink-0"
                style={{ color: 'var(--accent-sage-ink)' }}
                aria-hidden="true"
              />
              <span
                className="font-mono-stamp text-xs font-semibold"
                style={{ color: 'var(--accent-sage-ink)' }}
              >
                Tag #{openedFromTagId} scanned ✓
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCraftStep(4);
                navigate('/print?step=4');
              }}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-white transition-transform active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent-sage)' }}
            >
              <span>Next Book in Craft Lane</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
        {/* Vintage Catalog Card + 3D Hero */}
        <article
          className="rounded-3xl border overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            boxShadow: '0 8px 24px rgba(36, 31, 28, 0.06)',
          }}
        >
          {/* 3D Tilted Miniature Book Preview */}
          <div
            className="book-3d-stage flex justify-center py-6 px-4"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(255,253,249,1) 0%, rgba(246,242,233,0.85) 100%)',
            }}
          >
            <div className="book-3d-object">
              {/* Angled left convex spine */}
              <div
                className="book-3d-spine book-spine-convex flex flex-col items-center justify-between py-2.5"
                style={{
                  width: `${Math.round(tier.spinePx * 0.72)}px`,
                  height: '154px',
                  backgroundColor: book.spineColor,
                  color: spineInk,
                }}
              >
                <span className="w-2/3 h-px opacity-40" style={{ backgroundColor: spineInk }} />
                <div className="flex-1 flex items-center justify-center overflow-hidden my-1">
                  <SpineTitleText
                    title={book.title}
                    spineStyle={book.spineStyle}
                    spineLayout={book.spineLayout ?? 'fit'}
                    tier={effectiveTier}
                    maxLengthPx={108}
                    baseFontSizePx={9}
                  />
                </div>
                <span className="font-mono-stamp text-[7px] opacity-80">
                  {String(book.finishYear).slice(-2)}
                </span>
              </div>

              {/* Front Cover */}
              <div className="relative h-[154px] w-[106px] overflow-hidden rounded-r-md shadow-md">
                <BookCoverArt
                  title={book.title}
                  author={book.author}
                  paletteSwatches={book.paletteSwatches}
                  coverAccent={book.coverAccent}
                  coverPattern={book.coverPattern}
                  coverMode={book.coverMode}
                  publisherCoverUrl={book.publisherCoverUrl}
                  customCoverUrl={book.customCoverUrl}
                  className="h-full w-full"
                />
                <div className="book-3d-pages" aria-hidden="true" />
              </div>
            </div>
          </div>

          {/* Title, Author, Pages/Genre & Mono Stamp */}
          <div className="px-5 pb-5 pt-2 text-center space-y-1.5">
            <h1
              className="font-serif-editorial text-[22px] font-semibold leading-tight"
              style={{ color: 'var(--ink-primary)' }}
            >
              {book.title}
            </h1>
            <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
              {book.author} · {book.pageCount} pp · {book.genre}
            </p>
            <p className="font-mono-stamp text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
              Finished {book.finishDate}
              {book.isKindleUnlimited ? ' · Kindle Unlimited' : ''} · {blankStampLabel}
            </p>
          </div>
        </article>

        {/* My Rating Card */}
        <section
          className="rounded-2xl border p-4 space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
                My Rating
              </h2>
              <p
                className="font-serif-editorial mt-0.5 text-lg font-semibold"
                style={{ color: 'var(--accent-primary)' }}
              >
                {formatStarsSummary(book.rating)}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => stepRating(-0.5)}
                aria-label="Decrease rating by half star"
                className="min-h-[44px] min-w-[48px] rounded-xl border px-2.5 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              >
                −0.5
              </button>
              <button
                type="button"
                onClick={() => stepRating(0.5)}
                aria-label="Increase rating by half star"
                className="min-h-[44px] min-w-[48px] rounded-xl border px-2.5 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              >
                +0.5
              </button>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {ratingChoices.map((val) => {
              const active = book.rating === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => updateBook(book.id, { rating: val })}
                  aria-pressed={active}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-1.5 text-xs font-mono-stamp transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                    color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                    fontWeight: active ? 600 : 500,
                  }}
                >
                  <Star className={`h-3 w-3 ${active ? 'fill-current' : ''}`} />
                  <span>{val.toFixed(1)}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Goodreads Reading Note */}
        <section
          className="rounded-2xl border p-4 space-y-1.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <h2
            className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ink-secondary)' }}
          >
            Goodreads Reading Note
          </h2>
          <p
            className="font-serif-editorial text-sm leading-relaxed"
            style={{ color: 'var(--ink-primary)' }}
          >
            {book.goodreadsReview
              ? `“${book.goodreadsReview}”`
              : 'No reading note saved yet — add your favorite quotes or memories below.'}
          </p>
        </section>

        {/* Favorite Quotes & Physical Location */}
        <QuotesScratchpad book={book} />

        {/* Craft, NFC & Book Details Accordion */}
        <div className="studio-accordion">
          <details
            className="rounded-2xl border"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <summary className="min-h-[48px] px-4 py-3 text-sm font-semibold">
              Craft, {nfcEnabled ? 'NFC Tag & ' : ''}Book Details
            </summary>

            <div className="px-4 pb-4 space-y-3.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--ink-secondary)' }}>Plastic blank size</span>
                <strong style={{ color: 'var(--ink-primary)' }}>{plainBlankName}</strong>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--ink-secondary)' }}>Back cover style</span>
                <strong style={{ color: 'var(--ink-primary)' }}>{backStyleLabel}</strong>
              </div>

              <button
                type="button"
                onClick={() => setCustomizerOpen(true)}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[#F6F2E9]"
                style={{
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              >
                <SlidersHorizontal className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <span>Edit Wrap &amp; Spine</span>
              </button>

              {nfcEnabled && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                      NFC Tag
                    </p>
                    <p
                      className="font-mono-stamp text-xs truncate"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      {book.nfcTagId ? `Paired to Tag #${book.nfcTagId}` : 'Not paired yet'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        void beginPhysicalTagWrite(targetDefaultTagId);
                      }}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white transition-transform active:scale-[0.98]"
                      style={{ backgroundColor: 'var(--accent-sage)' }}
                    >
                      <Nfc className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Write Tag</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTagDraft(book.nfcTagId || targetDefaultTagId);
                        setRepairOpen(true);
                      }}
                      className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl border px-3 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--ink-primary)',
                      }}
                    >
                      Tag #
                    </button>
                  </div>
                </div>
              )}

              {/* Subtle Manual Status Override */}
              <div
                className="pt-3 border-t space-y-2"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <p
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Bookcase Status
                </p>
                {(() => {
                  const statusOptions: { value: 'queued' | 'printed' | 'shelved'; label: string }[] =
                    nfcEnabled
                      ? [
                          { value: 'queued', label: 'Waiting' },
                          { value: 'printed', label: 'Printed' },
                          { value: 'shelved', label: 'Shelved' },
                        ]
                      : [
                          { value: 'queued', label: 'Waiting' },
                          { value: 'shelved', label: 'Shelved' },
                        ];

                  return (
                    <div
                      role="group"
                      aria-label="Manual bookcase status"
                      className={`grid gap-1 rounded-xl border p-1 ${
                        nfcEnabled ? 'grid-cols-3' : 'grid-cols-2'
                      }`}
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      {statusOptions.map((opt) => {
                        const isActive = effectiveStatus === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => {
                              if (isActive) return;
                              const shelfLocation =
                                opt.value === 'shelved'
                                  ? `${book.finishYear} Top Ledge`
                                  : opt.value === 'printed'
                                    ? 'Ready to Wrap'
                                    : 'Needs Cover';
                              updateBook(book.id, { status: opt.value, shelfLocation });
                              pushToast(
                                opt.value === 'shelved'
                                  ? `Marked "${book.title}" shelved`
                                  : opt.value === 'printed'
                                    ? `Marked "${book.title}" printed`
                                    : `Moved "${book.title}" to waiting`,
                                opt.value === 'shelved' ? 'sage' : 'warm'
                              );
                            }}
                            className="min-h-[44px] rounded-lg px-2 text-xs font-semibold transition-all"
                            style={{
                              backgroundColor: isActive ? 'var(--bg-surface)' : 'transparent',
                              color: isActive
                                ? opt.value === 'shelved'
                                  ? 'var(--accent-sage-ink)'
                                  : opt.value === 'queued'
                                    ? 'var(--accent-primary)'
                                    : 'var(--ink-primary)'
                                : 'var(--ink-secondary)',
                              boxShadow: isActive ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              <div className="pt-3 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                <button
                  type="button"
                  onClick={() => setConfirmRemoveOpen(true)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'rgba(184, 93, 59, 0.35)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Remove Book from Bookcase</span>
                </button>
              </div>
            </div>
          </details>
        </div>
      </div>

      {/* Single Calm Sticky Bottom Action Bar */}
      <div
        className="sticky bottom-0 z-10 border-t px-4 py-3 backdrop-blur-sm"
        style={{
          backgroundColor: 'rgba(255, 253, 249, 0.96)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {effectiveStatus === 'queued' ? (
          <button
            type="button"
            onClick={handleStageAndOpenCraft}
            className="flex min-h-[52px] w-full items-center justify-center rounded-2xl px-4 text-sm font-bold text-[#FFFDF9] transition-transform active:scale-[0.99]"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            Wrap &amp; Print This Book →
          </button>
        ) : effectiveStatus === 'printed' && nfcEnabled ? (
          <button
            type="button"
            onClick={handleWrapAndPair}
            className="flex min-h-[52px] w-full items-center justify-center rounded-2xl px-4 text-sm font-bold text-[#FFFDF9] transition-transform active:scale-[0.99]"
            style={{ backgroundColor: 'var(--accent-sage)' }}
          >
            Peel, Wrap &amp; Pair →
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStageAndOpenCraft}
            className="flex min-h-[52px] w-full items-center justify-center rounded-2xl border px-4 text-sm font-semibold transition-colors hover:bg-[#F6F2E9]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            Shelved ✓ · Reprint Cover
          </button>
        )}
      </div>

      <SpineCustomizerSheet
        book={book}
        open={customizerOpen}
        onClose={() => setCustomizerOpen(false)}
      />

      <BottomSheet
        open={confirmRemoveOpen}
        onClose={() => setConfirmRemoveOpen(false)}
        title="Remove this book?"
        subtitle={book.title}
        variant="center"
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            This removes <strong>{book.title}</strong> and its saved quotes from your bookcase and
            craft queue. You can always add or re-import it later.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => setConfirmRemoveOpen(false)}
              className="min-h-[44px] flex-1 rounded-xl border text-xs font-semibold"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                setConfirmRemoveOpen(false);
                await deleteBook(book.id);
                navigate('/shelf');
              }}
              className="min-h-[44px] flex-1 rounded-xl text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Remove Book
            </button>
          </div>
        </div>
      </BottomSheet>

      <BottomSheet
        open={repairOpen}
        onClose={() => setRepairOpen(false)}
        title="Pair or Update NFC Tag"
        subtitle={`Choose which pre-encoded tag sits inside "${book.title}"`}
        variant="center"
      >
        <form onSubmit={handleRepairTag} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
              Tag Number (001 – 999)
            </span>
            <input
              type="text"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              autoFocus
              className="font-mono-stamp min-h-[44px] w-full rounded-xl border px-3 text-sm"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setRepairOpen(false)}
              className="min-h-[44px] flex-1 rounded-xl border text-xs font-semibold"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] flex-1 rounded-xl text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--accent-sage)' }}
            >
              Save Tag Binding
            </button>
          </div>
        </form>
      </BottomSheet>

      <NfcWriteSheet
        open={writeSheetOpen}
        book={book}
        tagId={pendingTagId || targetDefaultTagId}
        capability={sheetCapability}
        writeState={writeState}
        errorMessage={writeError}
        onStartWrite={() => {
          void beginPhysicalTagWrite(pendingTagId || targetDefaultTagId);
        }}
        onCancelWrite={handleCancelWrite}
        onClose={() => {
          setWriteSheetOpen(false);
          setWriteState('idle');
          setWriteError(null);
        }}
      />
    </div>
  );
};
