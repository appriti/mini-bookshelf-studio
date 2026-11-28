import React, { useMemo, useState } from 'react';
import { Check, Eraser, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import type { Book } from '../../types/book';
import type { BookSizeMode } from '../../types/workshop';
import { getEffectiveTier, TIER_DIMENSIONS } from '../../utils/bookGeometry';
import { BookCoverArt } from '../common/BookCoverArt';

export type PrintQueueTab = 'queued' | 'printed' | 'shelved';
type QueueSortMode = 'newest' | 'rating' | 'title';

interface PrintQueueStripProps {
  allBooks: Book[];
  selectedIds: string[];
  openSlotCount: number;
  bookSizeMode?: BookSizeMode;
  nfcEnabled?: boolean;
  onToggleSelect: (bookId: string) => void;
  onFillSheet: (candidateIds: string[]) => void;
  onClearSelection: () => void;
  onCustomizeBook: (book: Book) => void;
  onMovePrintedToShelved?: (bookIds: string[]) => void;
  onMovePrintedToQueue?: (bookIds: string[]) => void;
  onMarkSelectedDone?: (bookIds: string[]) => void;
}

export const PrintQueueStrip: React.FC<PrintQueueStripProps> = ({
  allBooks,
  selectedIds,
  openSlotCount,
  bookSizeMode = 'dimensional',
  nfcEnabled = true,
  onToggleSelect,
  onFillSheet,
  onClearSelection,
  onCustomizeBook,
  onMovePrintedToShelved,
  onMovePrintedToQueue,
  onMarkSelectedDone,
}) => {
  const [activeTab, setActiveTab] = useState<PrintQueueTab>('queued');
  const [searchQuery, setSearchQuery] = useState('');
  const [yearFilter, setYearFilter] = useState<number | 'all'>('all');
  const [sortMode, setSortMode] = useState<QueueSortMode>('newest');

  const counts = useMemo(() => {
    let queued = 0;
    let printed = 0;
    let shelved = 0;
    for (const b of allBooks) {
      if (b.status === 'queued') queued += 1;
      else if (b.status === 'printed') printed += 1;
      else shelved += 1;
    }
    return { queued, printed, shelved };
  }, [allBooks]);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>();
    for (const b of allBooks) {
      if (b.status === activeTab) yrs.add(b.finishYear);
    }
    return Array.from(yrs).sort((a, b) => b - a);
  }, [activeTab, allBooks]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allBooks.filter((b) => {
      if (b.status !== activeTab) return false;
      if (yearFilter !== 'all' && b.finishYear !== yearFilter) return false;
      if (q && !b.title.toLowerCase().includes(q) && !b.author.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'rating') return b.rating - a.rating || b.finishDate.localeCompare(a.finishDate);
      if (sortMode === 'title') return a.title.localeCompare(b.title);
      return b.finishDate.localeCompare(a.finishDate);
    });
  }, [activeTab, allBooks, searchQuery, sortMode, yearFilter]);

  const printedIds = useMemo(
    () => allBooks.filter((b) => b.status === 'printed').map((b) => b.id),
    [allBooks]
  );

  return (
    <section aria-label="Print queue organizer" className="space-y-3">
      {/* Queue Status Tabs */}
      <div
        className={`grid gap-1 rounded-2xl border p-1 ${
          nfcEnabled || counts.printed > 0 ? 'grid-cols-3' : 'grid-cols-2'
        }`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
        role="tablist"
        aria-label="Filter queue by book status"
      >
        {[
          { id: 'queued' as const, label: `To Print (${counts.queued})` },
          ...(nfcEnabled || counts.printed > 0
            ? [{ id: 'printed' as const, label: `Printed (${counts.printed})` }]
            : []),
          { id: 'shelved' as const, label: `Shelved (${counts.shelved})` },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                setYearFilter('all');
              }}
              className="min-h-[36px] rounded-xl px-1.5 text-[11px] font-semibold transition-all"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Sheet Picker Header + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
          <strong style={{ color: 'var(--ink-primary)' }}>{selectedIds.length}</strong> of{' '}
          {openSlotCount} sheet slots filled
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onFillSheet(filteredBooks.map((b) => b.id))}
            disabled={openSlotCount === 0 || filteredBooks.length === 0}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-45"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--accent-primary)',
              color: 'var(--accent-primary)',
            }}
          >
            <Sparkles className="h-3 w-3" />
            <span>Fill Sheet ({Math.min(openSlotCount, filteredBooks.length)})</span>
          </button>

          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[#F2E2DA]/40"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              <Eraser className="h-3 w-3" />
              <span>Clear</span>
            </button>
          )}

          {activeTab === 'queued' && selectedIds.length > 0 && onMarkSelectedDone && (
            <button
              type="button"
              onClick={() => onMarkSelectedDone(selectedIds)}
              className="px-1.5 py-1 text-[11px] font-medium underline underline-offset-2 transition-colors"
              style={{ color: 'var(--accent-sage)' }}
            >
              {nfcEnabled ? 'Mark Printed' : 'Mark Shelved'}
            </button>
          )}
        </div>
      </div>

      {/* Compact Search + Year + Sort Row */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: 'var(--ink-secondary)' }}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter title or author..."
            className="min-h-[36px] w-full rounded-xl border pl-8 pr-2.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          />
        </div>

        <select
          aria-label="Filter by year"
          value={String(yearFilter)}
          onChange={(e) =>
            setYearFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
          }
          className="min-h-[36px] rounded-xl border px-2 text-[11px] font-medium"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          <option value="all">All yrs</option>
          {availableYears.map((yr) => (
            <option key={yr} value={yr}>
              {yr}
            </option>
          ))}
        </select>

        <select
          aria-label="Sort books"
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as QueueSortMode)}
          className="min-h-[36px] rounded-xl border px-2 text-[11px] font-medium"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          <option value="newest">Newest</option>
          <option value="rating">5★ First</option>
          <option value="title">A–Z</option>
        </select>
      </div>

      {/* Helper banner on Printed tab */}
      {activeTab === 'printed' && printedIds.length > 0 && (onMovePrintedToShelved || onMovePrintedToQueue) && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px]"
          style={{
            backgroundColor: 'rgba(94, 114, 97, 0.1)',
            borderColor: 'rgba(94, 114, 97, 0.25)',
            color: 'var(--ink-primary)',
          }}
        >
          <span>Printed covers waiting for NFC tap:</span>
          <div className="flex items-center gap-3">
            {onMovePrintedToQueue && (
              <button
                type="button"
                onClick={() => onMovePrintedToQueue(printedIds)}
                className="shrink-0 font-semibold underline"
                style={{ color: 'var(--accent-primary)' }}
              >
                Move to To Print
              </button>
            )}
            {onMovePrintedToShelved && (
              <button
                type="button"
                onClick={() => onMovePrintedToShelved(printedIds)}
                className="shrink-0 font-semibold underline"
                style={{ color: 'var(--accent-sage)' }}
              >
                Mark Shelved
              </button>
            )}
          </div>
        </div>
      )}

      {/* Horizontal Book Picker Strip */}
      {filteredBooks.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed p-5 text-center text-xs"
          style={{
            backgroundColor: 'rgba(255, 253, 249, 0.65)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-secondary)',
          }}
        >
          {activeTab === 'queued'
            ? 'No books waiting to print in this filter — check Shelved to reprint a favorite!'
            : 'No books match this filter.'}
        </div>
      ) : (
        <div className="studio-scroller flex gap-2.5 overflow-x-auto pb-2 pt-0.5">
          {filteredBooks.slice(0, 48).map((book) => {
            const isSelected = selectedIds.includes(book.id);
            const effectiveTier = getEffectiveTier(book.thicknessTier, bookSizeMode);
            const tier = TIER_DIMENSIONS[effectiveTier];
            return (
              <div
                key={book.id}
                className="shrink-0 w-[112px] rounded-2xl border p-2 transition-all"
                style={{
                  backgroundColor: isSelected ? 'var(--bg-surface)' : 'rgba(255, 253, 249, 0.6)',
                  borderColor: isSelected ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  boxShadow: isSelected ? '0 4px 12px rgba(184, 93, 59, 0.14)' : 'none',
                }}
              >
                <button
                  type="button"
                  onClick={() => onToggleSelect(book.id)}
                  className="relative w-full text-left"
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg">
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
                    <span
                      className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full border"
                      style={{
                        backgroundColor: isSelected
                          ? 'var(--accent-primary)'
                          : 'rgba(255, 253, 249, 0.88)',
                        borderColor: isSelected ? 'var(--accent-primary)' : 'var(--border-hairline)',
                        color: '#FFFDF9',
                      }}
                      aria-hidden="true"
                    >
                      {isSelected && <Check className="h-3 w-3" strokeWidth={2.7} />}
                    </span>
                  </div>
                  <p
                    className="mt-1.5 font-serif-editorial text-[11px] font-semibold leading-tight truncate"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {book.title}
                  </p>
                  <p className="font-mono-stamp text-[9px]" style={{ color: 'var(--ink-secondary)' }}>
                    {tier.label} • {book.finishYear}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onCustomizeBook(book)}
                  className="mt-1.5 flex min-h-[30px] w-full items-center justify-center gap-1 rounded-lg border text-[10px] font-medium transition-colors hover:bg-[#F2E2DA]/50"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <SlidersHorizontal className="h-3 w-3" style={{ color: 'var(--accent-primary)' }} />
                  <span>Edit Spine</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {filteredBooks.length > 48 && (
        <p className="text-[10px] text-center" style={{ color: 'var(--ink-secondary)' }}>
          Showing 48 of {filteredBooks.length} matching books — use Search or Year filter to narrow down
        </p>
      )}
    </section>
  );
};
