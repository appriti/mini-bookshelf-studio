import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiIntakeAdapter } from '../../adapters/api/apiIntakeAdapter';
import { useStudio } from '../../state/StudioContext';
import { setNfcCraftSessionActive } from '../../utils/nfcCraftSession';
import { RecoveryBookmarkCard } from '../common/RecoveryBookmarkCard';
import { CalendarView } from './CalendarView';
import { CoverGridView } from './CoverGridView';
import { QuickAddSheet } from './QuickAddSheet';
import { ShelfHeader, type ShelfViewMode } from './ShelfHeader';
import { SpineShelfView } from './SpineShelfView';

export const ShelfScreen: React.FC = () => {
  const navigate = useNavigate();
  const {
    books,
    selectedYear,
    setSelectedYear,
    addBook,
    queuedCount,
    nfcEnabled,
    setCraftStep,
  } = useStudio();
  const [viewMode, setViewMode] = useState<ShelfViewMode>('spines');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const handledShareRef = useRef(false);

  useEffect(() => {
    setNfcCraftSessionActive(false);
  }, []);

  // Handle Android PWA Web Share Target parameters (/shelf?share=1&title=...&text=...&url=...)
  useEffect(() => {
    if (handledShareRef.current) return;
    const isShare = searchParams.get('share') === '1';
    const title = searchParams.get('title') || undefined;
    const text = searchParams.get('text') || undefined;
    const url = searchParams.get('url') || undefined;

    if (isShare || title || text || url) {
      handledShareRef.current = true;
      apiIntakeAdapter
        .ingestSharedPayload({ title, text, url })
        .then((draft) => addBook(draft))
        .finally(() => setSearchParams({}, { replace: true }));
    }
  }, [addBook, searchParams, setSearchParams]);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([2026, 2025]);
    for (const b of books) yrs.add(b.finishYear);
    return Array.from(yrs).sort((a, b) => b - a);
  }, [books]);

  const visibleBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((b) => {
      if (selectedYear !== 'all' && b.finishYear !== selectedYear) return false;
      if (
        q &&
        !b.title.toLowerCase().includes(q) &&
        !b.author.toLowerCase().includes(q) &&
        !b.genre.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [books, searchQuery, selectedYear]);

  const printedCount = useMemo(
    () => books.filter((b) => b.status === 'printed').length,
    [books]
  );

  const handleStatusStripClick = () => {
    if (queuedCount > 0) {
      setCraftStep(1);
      navigate('/print');
      return;
    }
    if (nfcEnabled && printedCount > 0) {
      setCraftStep(4);
      navigate('/print');
      return;
    }
    setCraftStep(1);
    navigate('/print');
  };

  return (
    <div className="relative min-h-full">
      <ShelfHeader
        availableYears={availableYears}
        selectedYear={selectedYear}
        onSelectYear={setSelectedYear}
        bookCount={visibleBooks.length}
        viewMode={viewMode}
        onChangeView={setViewMode}
        searchOpen={searchOpen}
        onToggleSearch={() => {
          setSearchOpen((prev) => {
            if (prev) setSearchQuery('');
            return !prev;
          });
        }}
        searchQuery={searchQuery}
        onChangeSearch={setSearchQuery}
        onOpenQuickAdd={() => setQuickAddOpen(true)}
      />

      <div className="px-4 pt-3 space-y-3">
        <RecoveryBookmarkCard
          onResume={(step) => {
            setCraftStep(step);
            navigate('/print');
          }}
        />

        {queuedCount > 0 ? (
          <button
            type="button"
            onClick={handleStatusStripClick}
            className="w-full min-h-[48px] flex items-center justify-between gap-2 rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] px-4 py-3 text-left text-xs font-semibold transition-colors"
            style={{ color: 'var(--accent-primary)' }}
          >
            <span>
              {queuedCount} book{queuedCount === 1 ? '' : 's'} waiting for covers • Start Craft Lane →
            </span>
          </button>
        ) : nfcEnabled && printedCount > 0 ? (
          <button
            type="button"
            onClick={handleStatusStripClick}
            className="w-full min-h-[48px] flex items-center justify-between gap-2 rounded-2xl border border-[var(--accent-sage)]/45 bg-[var(--accent-sage-soft)] px-4 py-3 text-left text-xs font-semibold transition-colors"
            style={{ color: 'var(--accent-sage-ink)' }}
          >
            <span>
              {printedCount} printed cover{printedCount === 1 ? '' : 's'} ready to wrap &amp; pair →
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStatusStripClick}
            className="w-full min-h-[48px] flex items-center justify-between gap-2 rounded-2xl border border-[var(--accent-sage)]/35 bg-[var(--accent-sage-soft)] px-4 py-3 text-left text-xs font-semibold transition-colors"
            style={{ color: 'var(--accent-sage-ink)' }}
          >
            <span>All books shelved ✓</span>
            <span style={{ color: 'var(--accent-sage)' }}>Craft Lane →</span>
          </button>
        )}
      </div>

      {viewMode === 'spines' && <SpineShelfView books={visibleBooks} />}
      {viewMode === 'grid' && <CoverGridView books={visibleBooks} />}
      {viewMode === 'calendar' && <CalendarView books={visibleBooks} />}

      <QuickAddSheet open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
    </div>
  );
};
