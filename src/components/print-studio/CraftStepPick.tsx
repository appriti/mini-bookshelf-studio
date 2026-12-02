import React, { useMemo, useState } from 'react';
import { Check, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { Book, ThicknessTier } from '../../types/book';
import type { BookSizeMode } from '../../types/workshop';
import { getEffectiveTier, PLAIN_TIER_LABELS, SHEET_CONFIGS } from '../../utils/bookGeometry';
import { BookCoverArt } from '../common/BookCoverArt';
import { QuickAddSheet } from '../shelf/QuickAddSheet';

export function formatPlainBlankLabel(
  tier: ThicknessTier,
  bookSizeMode: BookSizeMode
): string {
  if (bookSizeMode === 'standard-only') {
    return 'Regular (same size)';
  }
  return `${PLAIN_TIER_LABELS[tier]} blank`;
}

export const MiniSpineCoverThumb: React.FC<{ book: Book }> = ({ book }) => (
  <div
    className="flex h-[52px] w-[44px] shrink-0 overflow-hidden rounded-[5px] border"
    style={{ borderColor: 'rgba(36, 31, 28, 0.16)' }}
    aria-hidden="true"
  >
    <div className="h-full w-[11px] shrink-0" style={{ backgroundColor: book.spineColor }} />
    <div className="h-full w-px shrink-0 bg-white/35" />
    <div className="h-full flex-1 overflow-hidden">
      <BookCoverArt
        title={book.title}
        author={book.author}
        paletteSwatches={book.paletteSwatches}
        coverAccent={book.coverAccent}
        coverPattern={book.coverPattern}
        coverMode={book.coverMode}
        publisherCoverUrl={book.publisherCoverUrl}
        customCoverUrl={book.customCoverUrl}
        compact
        className="h-full w-full"
      />
    </div>
  </div>
);

type BacklogSortMode = 'newest' | 'rating' | 'alpha' | 'size';

const TIER_RANK: Record<ThicknessTier, number> = {
  thin: 0,
  standard: 1,
  brick: 2,
};

interface CraftStepPickProps {
  queuedBooks: Book[];
  printedBooks: Book[];
  selectedBooks: Book[];
  sheetBooks: Book[];
}

export const CraftStepPick: React.FC<CraftStepPickProps> = ({
  queuedBooks,
  printedBooks,
  selectedBooks,
  sheetBooks,
}) => {
  const navigate = useNavigate();
  const {
    sheetMode,
    usedSlots,
    openSlotCount,
    selectedPrintIds,
    togglePrintSelection,
    fillOpenSlots,
    clearPrintSelection,
    resetLetterSheet,
    bookSizeMode,
    nfcEnabled,
    setCraftStep,
  } = useStudio();

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<BacklogSortMode>('newest');
  const [visibleCount, setVisibleCount] = useState(12);

  const pickableBooks = useMemo(() => {
    const queuedIds = new Set(queuedBooks.map((b) => b.id));
    const extraSelected = selectedBooks.filter((b) => !queuedIds.has(b.id));
    return [...extraSelected, ...queuedBooks];
  }, [queuedBooks, selectedBooks]);

  const sortedBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? pickableBooks.filter(
          (b) =>
            b.title.toLowerCase().includes(q) ||
            b.author.toLowerCase().includes(q) ||
            b.genre.toLowerCase().includes(q)
        )
      : pickableBooks.slice();

    if (sortBy === 'rating') {
      return filtered.sort(
        (a, b) => b.rating - a.rating || b.finishDate.localeCompare(a.finishDate)
      );
    }
    if (sortBy === 'alpha') {
      return filtered.sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortBy === 'size') {
      return filtered.sort(
        (a, b) =>
          TIER_RANK[getEffectiveTier(a.thicknessTier, bookSizeMode)] -
            TIER_RANK[getEffectiveTier(b.thicknessTier, bookSizeMode)] ||
          a.title.localeCompare(b.title)
      );
    }
    return filtered.sort(
      (a, b) => b.finishDate.localeCompare(a.finishDate) || a.title.localeCompare(b.title)
    );
  }, [bookSizeMode, pickableBooks, searchQuery, sortBy]);

  const visibleBooks = useMemo(
    () => sortedBooks.slice(0, visibleCount),
    [sortedBooks, visibleCount]
  );
  const remainingCount = Math.max(0, sortedBooks.length - visibleBooks.length);

  const sheetCfg = SHEET_CONFIGS[sheetMode];
  const activeUsedCount =
    sheetMode === '4x6'
      ? 0
      : usedSlots.filter((idx) => idx >= 0 && idx < sheetCfg.capacity).length;
  const isSheetFull = sheetMode !== '4x6' && openSlotCount === 0;
  const progressPct =
    openSlotCount > 0 ? Math.min(100, Math.round((sheetBooks.length / openSlotCount) * 100)) : 0;
  const overflowCount = Math.max(0, selectedBooks.length - openSlotCount);

  return (
    <div className="space-y-4">
      {/* Summary Paper Card */}
      <section
        aria-label="Sheet selection summary"
        className="rounded-2xl border p-4 space-y-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <p className="truncate text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              Active paper: {sheetCfg.plainLabel}
              {!isSheetFull && activeUsedCount > 0 ? ` · ${activeUsedCount} peeled` : ''}
            </p>
            <h2
              className="font-serif-editorial truncate text-[18px] font-semibold leading-snug"
              style={{ color: 'var(--ink-primary)' }}
            >
              {isSheetFull
                ? 'Current sheet is full'
                : `${sheetBooks.length} of ${openSlotCount} spots picked`}
            </h2>
          </div>

          {!isSheetFull && activeUsedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                void resetLetterSheet();
              }}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Fresh Sheet</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isSheetFull ? (
            <button
              type="button"
              onClick={() => {
                void resetLetterSheet();
              }}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white transition-transform active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Load Fresh Sheet</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={queuedBooks.length === 0 || sheetBooks.length >= openSlotCount}
              onClick={() => fillOpenSlots(sortedBooks.map((b) => b.id))}
              className="min-h-[44px] flex-1 rounded-full px-3.5 text-xs font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-45"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Fill This Sheet
            </button>
          )}
          <button
            type="button"
            disabled={selectedBooks.length === 0}
            onClick={clearPrintSelection}
            className="min-h-[44px] shrink-0 rounded-full border px-4 text-xs font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98] disabled:opacity-40"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-secondary)',
            }}
          >
            Clear
          </button>
        </div>

        <div
          role="progressbar"
          aria-label="Sheet spots picked"
          aria-valuenow={sheetBooks.length}
          aria-valuemin={0}
          aria-valuemax={Math.max(1, openSlotCount)}
          className="h-2 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: 'var(--border-hairline)' }}
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${progressPct}%`,
              backgroundColor: 'var(--accent-sage)',
            }}
          />
        </div>

        <p
          className={
            isSheetFull
              ? 'min-h-[18px] text-xs leading-[18px]'
              : 'min-h-[18px] truncate text-xs leading-[18px]'
          }
          style={{ color: 'var(--ink-secondary)' }}
        >
          {isSheetFull ? (
            `All ${sheetCfg.capacity} spots on this sheet are used — load a fresh sheet before picking covers.`
          ) : overflowCount > 0 ? (
            <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
              {overflowCount} extra book{overflowCount === 1 ? '' : 's'} waiting for your next
              sheet.
            </span>
          ) : (
            'Tap any cover below to place on this sheet.'
          )}
        </p>
      </section>

      {/* Jump to Step 4 if printed covers are already waiting */}
      {nfcEnabled && printedBooks.length > 0 && (
        <button
          type="button"
          onClick={() => setCraftStep(4)}
          className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-left text-[13px] font-semibold transition-transform active:scale-[0.99]"
          style={{
            backgroundColor: 'var(--accent-sage-soft)',
            borderColor: 'rgba(94, 114, 97, 0.35)',
            color: 'var(--accent-sage-ink)',
          }}
        >
          <span>
            {printedBooks.length} cover{printedBooks.length === 1 ? '' : 's'} already printed → Jump
            to Step 4
          </span>
        </button>
      )}

      {/* Search + Sort Select + 3-Column Cover Grid OR Empty State */}
      {pickableBooks.length > 0 ? (
        <div className="space-y-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(12);
              }}
              placeholder={`Search ${pickableBooks.length} waiting...`}
              aria-label="Search waiting books"
              className="min-h-[44px] w-full min-w-0 rounded-xl border px-3 text-[13.5px]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            />

            <select
              aria-label="Sort waiting books"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as BacklogSortMode);
                setVisibleCount(12);
              }}
              className="min-h-[44px] shrink-0 rounded-xl border px-2.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              <option value="newest">Newest</option>
              <option value="rating">Favorites</option>
              <option value="alpha">A – Z</option>
              <option value="size">Blank Size</option>
            </select>
          </div>

          {visibleBooks.length > 0 ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2.5">
                {visibleBooks.map((book) => {
                  const isSelected = selectedPrintIds.includes(book.id);
                  const blankLabel =
                    PLAIN_TIER_LABELS[getEffectiveTier(book.thicknessTier, bookSizeMode)];
                  return (
                    <button
                      key={book.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => togglePrintSelection(book.id)}
                      className="flex min-h-[44px] flex-col gap-1.5 rounded-xl border-[1.5px] p-1.5 text-left transition-all active:scale-[0.98]"
                      style={{
                        backgroundColor: isSelected
                          ? 'var(--accent-sage-soft)'
                          : 'var(--bg-surface)',
                        borderColor: isSelected
                          ? 'var(--accent-sage)'
                          : 'var(--border-hairline)',
                      }}
                    >
                      <div
                        className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border"
                        style={{ borderColor: 'rgba(36, 31, 28, 0.16)' }}
                      >
                        <div className="flex h-full w-full">
                          <div
                            className="h-full w-[8px] shrink-0"
                            style={{ backgroundColor: book.spineColor }}
                            aria-hidden="true"
                          />
                          <div className="h-full w-px shrink-0 bg-white/35" aria-hidden="true" />
                          <div className="h-full flex-1 overflow-hidden">
                            <BookCoverArt
                              title={book.title}
                              author={book.author}
                              paletteSwatches={book.paletteSwatches}
                              coverAccent={book.coverAccent}
                              coverPattern={book.coverPattern}
                              coverMode={book.coverMode}
                              publisherCoverUrl={book.publisherCoverUrl}
                              customCoverUrl={book.customCoverUrl}
                              compact
                              className="h-full w-full"
                            />
                          </div>
                        </div>

                        {isSelected && (
                          <span
                            className="absolute top-1.5 right-1.5 flex h-[22px] w-[22px] items-center justify-center rounded-full text-white shadow-sm"
                            style={{ backgroundColor: 'var(--accent-sage)' }}
                            aria-hidden="true"
                          >
                            <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                          </span>
                        )}
                      </div>

                      <span
                        className="font-serif-editorial line-clamp-2 text-[11.5px] font-semibold leading-tight"
                        style={{ color: 'var(--ink-primary)' }}
                      >
                        {book.title}
                      </span>

                      <span
                        className="font-mono-stamp truncate text-[10px] leading-none"
                        style={{
                          color: isSelected
                            ? 'var(--accent-sage-ink)'
                            : 'var(--ink-secondary)',
                        }}
                      >
                        {blankLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {remainingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 12)}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-2xl border px-4 text-xs font-semibold transition-colors hover:bg-[#FFFDF9] active:scale-[0.98]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  Show 12 More ({remainingCount} left)
                </button>
              )}
            </div>
          ) : (
            <div
              className="rounded-2xl border px-4 py-5 text-center space-y-2.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <p className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
                No waiting books match &ldquo;{searchQuery.trim()}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setVisibleCount(12);
                }}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border px-4 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              >
                Clear Search
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed px-4 text-[13.5px] font-semibold transition-colors hover:bg-[#FFFDF9] active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--accent-primary)',
              color: 'var(--accent-primary)',
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add a New Book</span>
          </button>
        </div>
      ) : (
        <section
          aria-label="Empty craft queue"
          className="rounded-2xl border px-4 py-6 text-center space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div
            className="mx-auto flex h-11 w-11 items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
            aria-hidden="true"
          >
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h2
              className="font-serif-editorial text-[17px] font-semibold"
              style={{ color: 'var(--ink-primary)' }}
            >
              No books waiting for covers
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              Add a finished book to print its miniature wrap, or jump to your bookcase.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-semibold text-white transition-transform active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add a New Book</span>
          </button>
        </section>
      )}

      {/* Bottom Wizard Nav Row */}
      <div className="grid grid-cols-[1fr_1.4fr] gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => navigate('/shelf')}
          className="flex min-h-[50px] items-center justify-center rounded-2xl border px-3 text-[13.5px] font-semibold transition-colors hover:bg-[#FFFDF9] active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          ← Bookcase
        </button>

        <button
          type="button"
          disabled={sheetBooks.length === 0}
          onClick={() => setCraftStep(2)}
          className="flex min-h-[50px] items-center justify-center rounded-2xl px-4 text-[14px] font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-45"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          Continue ({sheetBooks.length}) →
        </button>
      </div>

      <QuickAddSheet
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        doneLabel="Done & Back to Step 1"
        craftMode
      />
    </div>
  );
};
