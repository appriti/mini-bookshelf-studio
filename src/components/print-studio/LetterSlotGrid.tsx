import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Check, Eye, RefreshCw } from 'lucide-react';
import type { Book } from '../../types/book';
import type { BookSizeMode } from '../../types/workshop';
import { getEffectiveTier, PLAIN_TIER_LABELS, SHEET_CONFIGS } from '../../utils/bookGeometry';
import { BookCoverArt } from '../common/BookCoverArt';

interface LetterSlotGridProps {
  mode: 'avery-94237' | 'letter-10up';
  usedSlots: number[];
  selectedBooks: Book[];
  bookSizeMode: BookSizeMode;
  checkedBookIds: string[];
  overflowCount?: number;
  onCustomizeBook: (book: Book) => void;
  onProofSheet: () => void;
  onTapEmptySlot: () => void;
  onToggleSlotUsed: (slotIdx: number) => void;
  onResetSheet: () => void;
  onAutoExitPeelMode?: () => void;
}

const PEEL_IDLE_TIMEOUT_MS = 60_000;

export const LetterSlotGrid: React.FC<LetterSlotGridProps> = ({
  mode,
  usedSlots,
  selectedBooks,
  bookSizeMode,
  checkedBookIds,
  overflowCount: overflowCountProp,
  onCustomizeBook,
  onProofSheet,
  onTapEmptySlot,
  onToggleSlotUsed,
  onResetSheet,
  onAutoExitPeelMode,
}) => {
  const [peelMode, setPeelMode] = useState(false);
  const hiddenAtRef = useRef<number | null>(null);
  const onAutoExitRef = useRef(onAutoExitPeelMode);
  onAutoExitRef.current = onAutoExitPeelMode;

  const cfg = SHEET_CONFIGS[mode];
  const slots = useMemo(() => Array.from({ length: cfg.capacity }, (_, i) => i), [cfg.capacity]);

  // Auto-exit Mark Peeled if user leaves/sleeps the phone for > 60 seconds
  useEffect(() => {
    if (!peelMode) {
      hiddenAtRef.current = null;
      return;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === 'visible') {
        if (hiddenAtRef.current !== null && Date.now() - hiddenAtRef.current > PEEL_IDLE_TIMEOUT_MS) {
          setPeelMode(false);
          onAutoExitRef.current?.();
        }
        hiddenAtRef.current = null;
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [peelMode]);

  // Place selected books into open slots top-to-bottom
  const assignedMap = useMemo(() => {
    const map = new Map<number, Book>();
    let bookIdx = 0;
    for (const slotIdx of slots) {
      if (!usedSlots.includes(slotIdx) && bookIdx < selectedBooks.length) {
        map.set(slotIdx, selectedBooks[bookIdx]);
        bookIdx += 1;
      }
    }
    return map;
  }, [selectedBooks, slots, usedSlots]);

  const activeUsedCount = slots.filter((i) => usedSlots.includes(i)).length;
  const openSlotsCount = cfg.capacity - activeUsedCount;
  const filledCount = assignedMap.size;
  const overflowCount = overflowCountProp ?? Math.max(0, selectedBooks.length - openSlotsCount);

  return (
    <section
      aria-label={`${cfg.plainLabel} layout`}
      className="rounded-2xl border p-3.5 space-y-3"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: peelMode ? 'var(--accent-primary)' : 'var(--border-hairline)',
      }}
    >
      {/* Top Sheet Header + Strict Mark Peeled Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2
            className="font-serif-editorial text-[15px] font-semibold leading-tight"
            style={{ color: 'var(--ink-primary)' }}
          >
            {cfg.plainLabel}
          </h2>
          <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--ink-secondary)' }}>
            <strong style={{ color: 'var(--ink-primary)' }}>{filledCount}</strong> of{' '}
            {openSlotsCount} open filled
            {activeUsedCount > 0 ? ` • ${activeUsedCount} peeled` : ''}
          </p>
        </div>

        <button
          type="button"
          aria-pressed={peelMode}
          onClick={() => setPeelMode((v) => !v)}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all active:scale-[0.98]"
          style={{
            backgroundColor: peelMode ? 'var(--accent-soft)' : 'var(--bg-canvas)',
            borderColor: peelMode ? 'var(--accent-primary)' : 'var(--border-hairline)',
            color: peelMode ? 'var(--accent-primary)' : 'var(--ink-primary)',
          }}
        >
          <span>{peelMode ? 'Done Peeling ✓' : 'Mark Peeled'}</span>
        </button>
      </div>

      {peelMode && (
        <div
          role="status"
          className="rounded-xl border px-3 py-2 text-[11.5px] leading-snug"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'rgba(184, 93, 59, 0.35)',
            color: 'var(--ink-primary)',
          }}
        >
          Tap any sticker spot below to mark it peeled (won&apos;t print ink) or restore it. Tap{' '}
          <strong>Done Peeling ✓</strong> when finished.
        </div>
      )}

      {overflowCount > 0 && (
        <p
          className="rounded-xl px-3 py-2 text-[11.5px] font-medium"
          style={{
            backgroundColor: 'var(--accent-soft)',
            color: 'var(--accent-primary)',
          }}
        >
          {overflowCount} extra selected book{overflowCount === 1 ? '' : 's'} will wait for your
          next sheet.
        </p>
      )}

      {/* Physical Sheet Frame with Top Orientation Cue */}
      <div
        className="mx-auto rounded-xl border p-2.5 space-y-2"
        style={{
          backgroundColor: '#FCF9F2',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            <ArrowUp className="h-3 w-3" style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
            <span>Feed this edge into printer first</span>
          </span>
          <span className="text-[10px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
            Sticky side up
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {slots.map((slotIdx) => {
            const isUsed = usedSlots.includes(slotIdx);
            const assigned = assignedMap.get(slotIdx);

            // Peeled / Already Used slot
            if (isUsed) {
              const peeledStyle: React.CSSProperties = {
                backgroundColor: '#E5DCCB',
                backgroundImage:
                  'repeating-linear-gradient(-45deg, transparent, transparent 5px, rgba(36, 31, 28, 0.045) 5px, rgba(36, 31, 28, 0.045) 10px)',
                borderColor: peelMode ? 'var(--accent-primary)' : '#CEC3AE',
                color: '#4B433C',
              };

              if (!peelMode) {
                return (
                  <div
                    key={slotIdx}
                    aria-label={`Spot ${slotIdx + 1}: Peeled, no ink will print here`}
                    className="flex h-[64px] flex-col items-center justify-center rounded-lg border px-2 text-center select-none"
                    style={peeledStyle}
                  >
                    <span className="text-[11px] font-semibold leading-tight">
                      Peeled · No Ink
                    </span>
                    <span className="font-mono-stamp mt-0.5 text-[9.5px] opacity-85">
                      Spot {slotIdx + 1}
                    </span>
                  </div>
                );
              }

              return (
                <button
                  key={slotIdx}
                  type="button"
                  aria-pressed="true"
                  onClick={() => onToggleSlotUsed(slotIdx)}
                  className="flex h-[64px] flex-col items-center justify-center rounded-lg border-2 px-2 text-center transition-transform active:scale-[0.98]"
                  style={peeledStyle}
                >
                  <span className="text-[11px] font-semibold leading-tight">
                    Peeled · No Ink
                  </span>
                  <span
                    className="mt-0.5 text-[10px] font-semibold"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    Tap to restore
                  </span>
                </button>
              );
            }

            // Filled sticker slot: miniature color-matched Spine + Front Cover + readable title
            if (assigned) {
              const effectiveTier = getEffectiveTier(assigned.thicknessTier, bookSizeMode);
              const tierLabel = PLAIN_TIER_LABELS[effectiveTier];
              const isChecked = checkedBookIds.includes(assigned.id);

              return (
                <button
                  key={slotIdx}
                  type="button"
                  aria-pressed={peelMode ? false : undefined}
                  onClick={() => {
                    if (peelMode) {
                      onToggleSlotUsed(slotIdx);
                    } else {
                      onCustomizeBook(assigned);
                    }
                  }}
                  className="relative flex h-[64px] items-center gap-2 overflow-hidden rounded-lg border p-1.5 text-left transition-all active:scale-[0.98]"
                  style={{
                    backgroundColor: '#FFFDF9',
                    borderColor: peelMode ? 'var(--ink-secondary)' : 'var(--accent-primary)',
                    boxShadow: peelMode ? 'none' : '0 1px 4px rgba(184, 93, 59, 0.1)',
                  }}
                >
                  {/* Miniature color-matched Spine + Front Cover */}
                  <div
                    className="flex h-[50px] w-[42px] shrink-0 overflow-hidden rounded-[3px] border"
                    style={{ borderColor: 'rgba(36, 31, 28, 0.12)' }}
                    aria-hidden="true"
                  >
                    <div
                      className="w-[10px] h-full shrink-0"
                      style={{ backgroundColor: assigned.spineColor }}
                    />
                    <div className="w-px h-full shrink-0 bg-white/30" />
                    <div className="flex-1 h-full overflow-hidden">
                      <BookCoverArt
                        title={assigned.title}
                        author={assigned.author}
                        paletteSwatches={assigned.paletteSwatches}
                        coverAccent={assigned.coverAccent}
                        coverPattern={assigned.coverPattern}
                        coverMode={assigned.coverMode}
                        publisherCoverUrl={assigned.publisherCoverUrl}
                        customCoverUrl={assigned.customCoverUrl}
                        compact
                        className="h-full w-full"
                      />
                    </div>
                  </div>

                  {/* Readable Book Title & Tier */}
                  <div className="min-w-0 flex-1 pr-1">
                    <p
                      className="font-serif-editorial text-[11.5px] font-semibold leading-tight line-clamp-2"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      {assigned.title}
                    </p>
                    <p
                      className="mt-0.5 text-[10px] leading-none truncate"
                      style={{ color: peelMode ? 'var(--accent-primary)' : 'var(--ink-secondary)' }}
                    >
                      {peelMode ? 'Tap to peel' : tierLabel}
                    </p>
                  </div>

                  {isChecked && !peelMode && (
                    <span
                      className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full"
                      style={{
                        backgroundColor: 'var(--accent-sage-soft)',
                        color: 'var(--accent-sage-ink)',
                      }}
                      aria-label="Proofed in this session"
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            }

            // Open sticker slot
            return (
              <button
                key={slotIdx}
                type="button"
                aria-pressed={peelMode ? false : undefined}
                onClick={() => {
                  if (peelMode) {
                    onToggleSlotUsed(slotIdx);
                  } else {
                    onTapEmptySlot();
                  }
                }}
                className="flex h-[64px] flex-col items-center justify-center rounded-lg border border-dashed px-2 text-center transition-colors hover:bg-[#FFFDF9] active:scale-[0.98]"
                style={{
                  borderColor: peelMode ? 'var(--ink-secondary)' : '#CFC4B0',
                  backgroundColor: 'rgba(255, 253, 249, 0.72)',
                  color: 'var(--ink-secondary)',
                }}
              >
                <span className="text-[11px] font-medium">
                  {peelMode ? 'Mark Peeled' : `Open #${slotIdx + 1}`}
                </span>
                {!peelMode && (
                  <span className="text-[9.5px] opacity-85">Tap to fill</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Proofing Pill + Safe Separated Fresh Sheet Control */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        {filledCount > 0 ? (
          <button
            type="button"
            onClick={onProofSheet}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors hover:bg-[#F2E2DA]/70 active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'rgba(184, 93, 59, 0.35)',
              color: 'var(--accent-primary)',
            }}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Check Wraps &amp; Quotes ({filledCount})</span>
          </button>
        ) : (
          <span className="text-[11.5px]" style={{ color: 'var(--ink-secondary)' }}>
            Tap any open spot to add a book to your sheet
          </span>
        )}

        {activeUsedCount === 0 ? (
          <span
            className="inline-flex min-h-[36px] items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium"
            style={{
              backgroundColor: 'var(--accent-sage-soft)',
              color: 'var(--accent-sage-ink)',
            }}
          >
            Fresh sheet ✓
          </span>
        ) : (
          <button
            type="button"
            onClick={onResetSheet}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-secondary)',
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Fresh Sheet</span>
          </button>
        )}
      </div>
    </section>
  );
};
