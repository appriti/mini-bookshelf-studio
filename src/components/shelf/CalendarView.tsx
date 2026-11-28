import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import { BookCoverArt } from '../common/BookCoverArt';

interface CalendarViewProps {
  books: Book[];
}

export const CalendarView: React.FC<CalendarViewProps> = ({ books }) => {
  const navigate = useNavigate();
  const { setLastViewedBookId } = useStudio();

  const months = useMemo(() => {
    const sorted = [...books].sort((a, b) => b.finishDate.localeCompare(a.finishDate));
    const map = new Map<string, { label: string; items: Book[] }>();

    for (const book of sorted) {
      const [y, m] = book.finishDate.split('-').map(Number);
      const key = `${y}-${String(m || 1).padStart(2, '0')}`;
      const dateObj = new Date(y || 2026, (m || 1) - 1, 1);
      const label = dateObj.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      if (!map.has(key)) map.set(key, { label, items: [] });
      map.get(key)!.items.push(book);
    }

    return Array.from(map.entries());
  }, [books]);

  return (
    <div className="px-4 pt-3 pb-24 space-y-5">
      {months.map(([key, group]) => (
        <section
          key={key}
          className="rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-baseline justify-between border-b pb-2 mb-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <h2
              className="font-serif-editorial text-base font-semibold"
              style={{ color: 'var(--ink-primary)' }}
            >
              {group.label}
            </h2>
            <span className="font-mono-stamp text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
              {group.items.length} READ{group.items.length === 1 ? '' : 'S'}
            </span>
          </div>

          <div className="space-y-2.5">
            {group.items.map((book) => {
              const dayStr = new Date(`${book.finishDate}T12:00:00`).toLocaleDateString('en-US', {
                month: 'short',
                day: '2-digit',
              });

              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => {
                    setLastViewedBookId(book.id);
                    navigate(`/book/${book.id}`);
                  }}
                  className="w-full flex items-center gap-3 rounded-xl p-1.5 text-left transition-colors hover:bg-[#F6F2E9]"
                >
                  <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md shadow-xs">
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
                  <div className="min-w-0 flex-1">
                    <p
                      className="font-serif-editorial text-sm font-semibold truncate"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      {book.title}
                    </p>
                    <p className="text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
                      {book.author}
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <span
                        className="font-mono-stamp text-[10px] uppercase"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        {dayStr}
                      </span>
                      {book.isKindleUnlimited && (
                        <span
                          className="font-mono-stamp rounded px-1 py-0.5 text-[9px] font-medium"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent-primary)',
                          }}
                        >
                          KU
                        </span>
                      )}
                    </div>
                  </div>
                  <span
                    className="font-mono-stamp shrink-0 text-xs font-semibold"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    {book.rating.toFixed(1)}★
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};
