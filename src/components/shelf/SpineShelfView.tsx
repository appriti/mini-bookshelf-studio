import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpDown, Check, RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import { getEffectiveTier, TIER_DIMENSIONS } from '../../utils/bookGeometry';
import { BookSpine } from './BookSpine';

interface SpineShelfViewProps {
  books: Book[];
}

export const SpineShelfView: React.FC<SpineShelfViewProps> = ({ books }) => {
  const navigate = useNavigate();
  const {
    reorderShelfBooks,
    setLastViewedBookId,
    updateBook,
    pushToast,
    bookSizeMode,
    nfcEnabled,
  } = useStudio();
  const [reorderMode, setReorderMode] = useState(false);
  const [selectedMoveId, setSelectedMoveId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const hiddenAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (!reorderMode) {
      hiddenAtRef.current = null;
      return;
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
      } else if (hiddenAtRef.current !== null) {
        const elapsedMs = Date.now() - hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (elapsedMs >= 60_000) {
          setReorderMode(false);
          setSelectedMoveId(null);
          pushToast('Turned off Arrange after break — tap books safely');
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [pushToast, reorderMode]);

  const sortedBooks = useMemo(
    () => [...books].sort((a, b) => a.shelfOrder - b.shelfOrder),
    [books]
  );

  // Pack books onto ledges based on pixel width so each ledge sits comfortably inside 390px
  const shelves = useMemo(() => {
    const rows: Book[][] = [];
    let currentRow: Book[] = [];
    let currentWidth = 0;
    const maxRowPx = 310;

    for (const book of sortedBooks) {
      const effectiveTier = getEffectiveTier(book.thicknessTier, bookSizeMode);
      const w = TIER_DIMENSIONS[effectiveTier].spinePx + 5;
      if (currentRow.length > 0 && currentWidth + w > maxRowPx) {
        rows.push(currentRow);
        currentRow = [book];
        currentWidth = w;
      } else {
        currentRow.push(book);
        currentWidth += w;
      }
    }
    if (currentRow.length > 0) rows.push(currentRow);
    return rows;
  }, [bookSizeMode, sortedBooks]);

  const shelvedCount = books.filter((b) =>
    nfcEnabled ? b.status === 'shelved' : b.status !== 'queued'
  ).length;
  const needsCoverCount = books.filter((b) => b.status === 'queued').length;
  const readyToWrapCount = nfcEnabled
    ? books.filter((b) => b.status === 'printed').length
    : 0;

  const moveBookBy = (bookId: string, delta: -1 | 1) => {
    const ids = sortedBooks.map((b) => b.id);
    const idx = ids.indexOf(bookId);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= ids.length) return;
    const next = [...ids];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    reorderShelfBooks(next);
  };

  const handleDropOnBook = (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const ids = sortedBooks.map((b) => b.id);
    const fromIdx = ids.indexOf(draggedId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...ids];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    reorderShelfBooks(next);
    setDraggedId(null);
    pushToast('Updated shelf order');
  };

  return (
    <div className="px-4 pt-3 pb-8 space-y-5">
      {/* Status Summary + Reorder Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex flex-wrap items-center gap-3 text-xs"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: 'var(--accent-sage)' }}
              aria-hidden="true"
            />
            <span>{shelvedCount} Shelved</span>
          </span>
          {needsCoverCount > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm border border-dashed"
                style={{ borderColor: 'var(--accent-primary)' }}
                aria-hidden="true"
              />
              <span>{needsCoverCount} Needs Cover</span>
            </span>
          )}
          {readyToWrapCount > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm border border-dashed"
                style={{ borderColor: 'var(--accent-sage)' }}
                aria-hidden="true"
              />
              <span>{readyToWrapCount} Ready to Wrap</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setReorderMode((prev) => !prev);
            setSelectedMoveId(null);
          }}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors"
          style={{
            backgroundColor: reorderMode ? 'var(--accent-soft)' : 'var(--bg-surface)',
            borderColor: reorderMode ? 'var(--accent-primary)' : 'var(--border-hairline)',
            color: reorderMode ? 'var(--accent-primary)' : 'var(--ink-primary)',
          }}
        >
          {reorderMode ? <Check className="h-4 w-4" /> : <ArrowUpDown className="h-4 w-4" />}
          <span>{reorderMode ? 'Done' : 'Arrange'}</span>
        </button>
      </div>

      {/* Touch-friendly nudge controls when arranging */}
      {reorderMode && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <p className="text-xs min-w-0 flex-1" style={{ color: 'var(--ink-secondary)' }}>
            {selectedMoveId
              ? `Moving "${sortedBooks.find((b) => b.id === selectedMoveId)?.title}"`
              : 'Tap any spine (or drag) to rearrange'}
          </p>
          {selectedMoveId &&
            (() => {
              const selectedBook = sortedBooks.find((b) => b.id === selectedMoveId);
              const selectedIsGhost = selectedBook
                ? nfcEnabled
                  ? selectedBook.status !== 'shelved'
                  : selectedBook.status === 'queued'
                : false;
              return (
                <div className="flex items-center gap-1.5 shrink-0">
                  {selectedBook && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextStatus = selectedIsGhost ? 'shelved' : 'queued';
                        updateBook(selectedBook.id, {
                          status: nextStatus,
                          shelfLocation:
                            nextStatus === 'shelved'
                              ? `${selectedBook.finishYear} Top Ledge`
                              : 'Needs Cover',
                        });
                        pushToast(
                          nextStatus === 'shelved'
                            ? `Marked "${selectedBook.title}" shelved`
                            : `Moved "${selectedBook.title}" back to Needs Cover`,
                          nextStatus === 'shelved' ? 'sage' : 'warm'
                        );
                      }}
                      aria-label={
                        selectedIsGhost ? 'Mark book shelved' : 'Move book back to Needs Cover'
                      }
                      title={selectedIsGhost ? 'Mark shelved' : 'Move back to Needs Cover'}
                      className="flex h-11 w-11 items-center justify-center rounded-full border transition-colors"
                      style={{
                        borderColor: selectedIsGhost
                          ? 'var(--accent-sage)'
                          : 'var(--border-hairline)',
                        color: selectedIsGhost
                          ? 'var(--accent-sage-ink)'
                          : 'var(--ink-secondary)',
                        backgroundColor: selectedIsGhost ? 'var(--accent-sage-soft)' : 'transparent',
                      }}
                    >
                      {selectedIsGhost ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <RotateCcw className="h-4 w-4" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => moveBookBy(selectedMoveId, -1)}
                    aria-label="Move spine left"
                    className="flex h-11 w-11 items-center justify-center rounded-full border"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveBookBy(selectedMoveId, 1)}
                    aria-label="Move spine right"
                    className="flex h-11 w-11 items-center justify-center rounded-full border"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              );
            })()}
        </div>
      )}

      {/* Wooden / Linen Shelf Ledges */}
      {shelves.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed p-8 text-center"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
        >
          <p className="font-serif-editorial text-base font-medium">No books on this shelf yet</p>
          <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
            Tap + Add above to log your latest finished read.
          </p>
        </div>
      ) : (
        <div className="space-y-6 pt-1">
          {shelves.map((row, rowIdx) => (
            <section key={rowIdx} aria-label={`Shelf ledge ${rowIdx + 1}`}>
              <div className="flex items-end justify-start gap-[5px] px-3">
                {row.map((book) => {
                  const effectiveTier = getEffectiveTier(book.thicknessTier, bookSizeMode);
                  return (
                    <BookSpine
                      key={book.id}
                      book={book}
                      heightPx={
                        effectiveTier === 'thin' ? 144 : effectiveTier === 'brick' ? 156 : 150
                      }
                      selected={reorderMode && selectedMoveId === book.id}
                      draggable={reorderMode}
                      onDragStart={() => setDraggedId(book.id)}
                      onDragOver={(e) => {
                        if (reorderMode) e.preventDefault();
                      }}
                      onDrop={() => handleDropOnBook(book.id)}
                      onClick={() => {
                        if (reorderMode) {
                          setSelectedMoveId(book.id);
                          return;
                        }
                        setLastViewedBookId(book.id);
                        navigate(`/book/${book.id}`);
                      }}
                    />
                  );
                })}
              </div>
              <div className="shelf-ledge" />
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
