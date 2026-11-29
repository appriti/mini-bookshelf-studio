import React, { useMemo, useRef, useState } from 'react';
import { Check, Eraser, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import type { Book } from '../../types/book';
import type { BookSizeMode } from '../../types/workshop';
import { getEffectiveTier, PLAIN_TIER_LABELS } from '../../utils/bookGeometry';
import { BookCoverArt } from '../common/BookCoverArt';

export type PrintQueueTab = 'queued' | 'printed' | 'shelved';
type QueueSortMode = 'newest' | 'rating' | 'title';

interface PrintQueueStripProps {
  allBooks: Book[];
  selectedIds: string[];
  checkedBookIds: string[];
  openSlotCount: number;
  bookSizeMode?: BookSizeMode;
  nfcEnabled?: boolean;
  highlightGrid?: boolean;
  sectionRef?: React.RefObject<HTMLElement | null>;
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
  checkedBookIds,
  openSlotCount,
  bookSizeMode = 'dimensional',
  nfcEnabled = true,
  highlightGrid = false,
  sectionRef,
  onToggleSelect,
  onFillSheet,
  onClearSelection,
  onCustomizeBook,
  onMovePrintedToShelved,
  onMovePrintedToQueue,
  onMarkSelectedDone,
}) => {
  const [activeTab, setActiveTab] = useState<PrintQueueTab>('queued');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [yearFilter, setYearFilter] = useState<number | 'all'>('all');
  const [sortMode, setSortMode] = useState<QueueSortMode>('newest');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const searchInputRef = useRef<HTMLInputElement>(null);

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

  const tabs = useMemo(
    () => [
      { id: 'queued' as const, label: `Waiting to Print (${counts.queued})` },
      ...(nfcEnabled || counts.printed > 0
        ? [{ id: 'printed' as const, label: `Printed (${counts.printed})` }]
        : []),
      { id: 'shelved' as const, label: `Shelved (${counts.shelved})` },
    ],
    [counts.printed, counts.queued, counts.shelved, nfcEnabled]
  );

  const hasActiveFilter =
    searchQuery.trim().length > 0 || yearFilter !== 'all' || sortMode !== 'newest';

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const nextTab = tabs[nextIdx];
    setActiveTab(nextTab.id);
    setYearFilter('all');
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <section
      ref={sectionRef}
      id="books-waiting-grid"
      aria-label="Books waiting to print"
      className={`space-y-3 rounded-2xl transition-shadow ${
        highlightGrid ? 'ring-2 ring-[var(--accent-primary)] ring-offset-4 ring-offset-[var(--bg-canvas)]' : ''
      }`}
    >
      {/* Queue Status Tabs */}
      <div
        className={`grid gap-1 rounded-2xl border p-1 ${
          tabs.length === 3
            ? 'grid-cols-[1.52fr_0.84fr_0.92fr]'
            : 'grid-cols-[1.45fr_1fr]'
        }`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
        role="tablist"
        aria-label="Book print status"
      >
        {tabs.map((tab, idx) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => {
                setActiveTab(tab.id);
                setYearFilter('all');
              }}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className="relative min-h-[38px] whitespace-nowrap rounded-xl px-2 py-1.5 text-[11px] font-semibold leading-tight transition-all"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
              }}
            >
              <span>{tab.label}</span>
              {active && (
                <span
                  className="absolute bottom-0.5 left-3 right-3 h-[2px] rounded-full"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Sheet Picker Action Row + Search Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
          <strong style={{ color: 'var(--ink-primary)' }}>{selectedIds.length}</strong> of{' '}
          {openSlotCount} spots filled
        </p>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onFillSheet(filteredBooks.map((b) => b.id))}
            disabled={openSlotCount === 0 || filteredBooks.length === 0}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors hover:bg-[#F2E2DA]/50 active:scale-[0.98] disabled:opacity-45"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--accent-primary)',
              color: 'var(--accent-primary)',
            }}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Fill Open Spots</span>
          </button>

          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors hover:bg-[#F2E2DA]/40 active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              <Eraser className="h-3 w-3" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}

          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-label={filtersOpen ? 'Hide search and filters' : 'Search and filter books'}
            onClick={() => {
              setFiltersOpen((prev) => {
                const next = !prev;
                if (next) {
                  window.requestAnimationFrame(() => searchInputRef.current?.focus());
                }
                return next;
              });
            }}
            className="relative flex h-9 w-9 items-center justify-center rounded-full border transition-colors hover:bg-[#F2E2DA]/40 active:scale-[0.98]"
            style={{
              backgroundColor: filtersOpen ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: filtersOpen ? 'var(--accent-primary)' : 'var(--border-hairline)',
              color: filtersOpen ? 'var(--accent-primary)' : 'var(--ink-secondary)',
            }}
          >
            {filtersOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4" aria-hidden="true" />
            )}
            {hasActiveFilter && !filtersOpen && (
              <span
                className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--accent-primary)' }}
                aria-hidden="true"
              />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Search + Year + Sort Drawer */}
      {filtersOpen && (
        <div
          className="rounded-2xl border p-2.5 space-y-2"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: 'var(--ink-secondary)' }}
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                aria-label="Filter books by title or author"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Title or author..."
                className="min-h-[38px] w-full rounded-xl border pl-8 pr-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              />
            </div>

            <select
              aria-label="Filter by finish year"
              value={String(yearFilter)}
              onChange={(e) =>
                setYearFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="min-h-[38px] rounded-xl border px-2 text-[11.5px] font-medium"
              style={{
                backgroundColor: 'var(--bg-canvas)',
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
              className="min-h-[38px] rounded-xl border px-2 text-[11.5px] font-medium"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              <option value="newest">Newest</option>
              <option value="rating">5★ First</option>
              <option value="title">A–Z</option>
            </select>
          </div>
        </div>
      )}

      {/* Helper banner on Printed tab */}
      {activeTab === 'printed' && printedIds.length > 0 && (onMovePrintedToShelved || onMovePrintedToQueue) && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11.5px]"
          style={{
            backgroundColor: '#EDF3EE',
            borderColor: 'rgba(94, 114, 97, 0.28)',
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
                Move to Waiting
              </button>
            )}
            {onMovePrintedToShelved && (
              <button
                type="button"
                onClick={() => onMovePrintedToShelved(printedIds)}
                className="shrink-0 font-semibold underline"
                style={{ color: '#435747' }}
              >
                Mark Shelved
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2-Column Vertical Book Grid */}
      {filteredBooks.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed p-5 text-center text-xs"
          style={{
            backgroundColor: 'rgba(255, 253, 249, 0.7)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-secondary)',
          }}
        >
          {activeTab === 'queued'
            ? 'No books waiting to print in this view — check Shelved to reprint a favorite!'
            : 'No books match this filter.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {filteredBooks.slice(0, 48).map((book) => {
            const isSelected = selectedIds.includes(book.id);
            const isChecked = checkedBookIds.includes(book.id);
            const effectiveTier = getEffectiveTier(book.thicknessTier, bookSizeMode);
            const plainTierLabel = PLAIN_TIER_LABELS[effectiveTier];

            return (
              <div
                key={book.id}
                className="flex flex-col justify-between rounded-2xl border p-2.5 transition-all"
                style={{
                  backgroundColor: isSelected ? 'var(--bg-surface)' : 'rgba(255, 253, 249, 0.72)',
                  borderColor: isSelected ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  boxShadow: isSelected ? '0 4px 12px rgba(184, 93, 59, 0.14)' : 'none',
                }}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onToggleSelect(book.id)}
                  className="w-full text-left"
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl">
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
                      className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full border shadow-sm"
                      style={{
                        backgroundColor: isSelected
                          ? 'var(--accent-primary)'
                          : 'rgba(255, 253, 249, 0.92)',
                        borderColor: isSelected ? 'var(--accent-primary)' : 'var(--border-hairline)',
                        color: '#FFFDF9',
                      }}
                      aria-hidden="true"
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" strokeWidth={2.7} />}
                    </span>
                  </div>

                  {/* Readable Book Title (12px) */}
                  <p
                    className="mt-2 font-serif-editorial text-[12px] font-semibold leading-snug line-clamp-2"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {book.title}
                  </p>
                  <p
                    className="mt-0.5 text-[11px] truncate"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {book.author}
                  </p>

                  {/* Plain Thickness Badge + Session Checked Badge */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    <span
                      className="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      {plainTierLabel}
                    </span>
                    {isChecked && (
                      <span
                        className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: '#EDF3EE',
                          color: '#435747',
                        }}
                      >
                        <Check className="h-2.5 w-2.5" strokeWidth={2.8} aria-hidden="true" />
                        <span>Checked</span>
                      </span>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onCustomizeBook(book)}
                  aria-label={`Edit wrap for ${book.title}`}
                  className="mt-2 flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border text-[11px] font-semibold transition-colors hover:bg-[#F2E2DA]/50 active:scale-[0.98]"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <SlidersHorizontal
                    className="h-3.5 w-3.5"
                    style={{ color: 'var(--accent-primary)' }}
                    aria-hidden="true"
                  />
                  <span>Edit Wrap</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'queued' && selectedIds.length > 0 && onMarkSelectedDone && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => onMarkSelectedDone(selectedIds)}
            className="min-h-[36px] px-3 py-1 text-[11.5px] font-medium underline underline-offset-2 transition-colors"
            style={{ color: '#435747' }}
          >
            {nfcEnabled ? 'Already printed these? Mark Printed' : 'Already shelved these? Mark Shelved'}
          </button>
        </div>
      )}

      {filteredBooks.length > 48 && (
        <p className="text-[11px] text-center" style={{ color: 'var(--ink-secondary)' }}>
          Showing 48 of {filteredBooks.length} matching books — tap the Search button above to narrow down
        </p>
      )}
    </section>
  );
};
