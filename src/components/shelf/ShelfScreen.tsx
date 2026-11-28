import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { apiIntakeAdapter } from '../../adapters/api/apiIntakeAdapter';
import { useStudio } from '../../state/StudioContext';
import { CalendarView } from './CalendarView';
import { CoverGridView } from './CoverGridView';
import { QuickAddSheet } from './QuickAddSheet';
import { ShelfHeader, type ShelfViewMode } from './ShelfHeader';
import { SpineShelfView } from './SpineShelfView';

export const ShelfScreen: React.FC = () => {
  const { books, selectedYear, setSelectedYear, addBook } = useStudio();
  const [viewMode, setViewMode] = useState<ShelfViewMode>('spines');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const handledShareRef = useRef(false);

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
      />

      {viewMode === 'spines' && <SpineShelfView books={visibleBooks} />}
      {viewMode === 'grid' && <CoverGridView books={visibleBooks} />}
      {viewMode === 'calendar' && <CalendarView books={visibleBooks} />}

      {/* Floating Quick Add FAB */}
      <div className="sticky bottom-4 z-20 flex justify-end px-4 pointer-events-none">
        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          aria-label="Add finished book"
          className="pointer-events-auto flex h-13 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-95"
          style={{
            backgroundColor: 'var(--accent-primary)',
            boxShadow: '0 10px 24px rgba(184, 93, 59, 0.34)',
          }}
        >
          <Plus className="h-5 w-5" />
          <span>Add Book</span>
        </button>
      </div>

      <QuickAddSheet open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
    </div>
  );
};
