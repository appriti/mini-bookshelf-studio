import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpDown, Check, RotateCcw, Sparkles } from 'lucide-react';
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
  const ghostCount = books.length - shelvedCount;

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
    <div className="px-4 pt-3 pb-24 space-y-5">
      {/* Status Summary + Reorder Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: 'var(--accent-sage)' }}
              aria-hidden="true"
            />
            <span>{shelvedCount} Shelved</span>
          </span>
          {ghostCount > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm border border-dashed"
                style={{ borderColor: 'var(--ink-secondary)' }}
                aria-hidden="true"
              />
              <span>
                {ghostCount} {nfcEnabled ? 'Waiting' : 'To Print'}
              </span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setReorderMode((prev) => !prev);
            setSelectedMoveId(null);
          }}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors"
          style={{
            backgroundColor: reorderMode ? 'var(--accent-soft)' : 'var(--bg-surface)',
            borderColor: reorderMode ? 'var(--accent-primary)' : 'var(--border-hairline)',
            color: reorderMode ? 'var(--accent-primary)' : 'var(--ink-secondary)',
          }}
        >
          {reorderMode ? <Check className="h-3.5 w-3.5" /> : <ArrowUpDown className="h-3.5 w-3.5" />}
          <span>{reorderMode ? 'Done' : 'Arrange'}</span>
        </button>
      </div>

      {/* Touch-friendly nudge controls when arranging */}
      {reorderMode && (
        <div
          className="flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
            {selectedMoveId
              ? `Moving "${sortedBooks.find((b) => b.id === selectedMoveId)?.title}"`
              : 'Tap any spine (or drag) to rearrange'}
          </p>
          {selectedMoveId && (() => {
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
                            : 'Print Queue',
                      });
                      pushToast(
                        nextStatus === 'shelved'
                          ? `Marked "${selectedBook.title}" shelved`
                          : `Moved "${selectedBook.title}" back to print`,
                        nextStatus === 'shelved' ? 'sage' : 'warm'
                      );
                    }}
                    aria-label={selectedIsGhost ? 'Mark book shelved' : 'Move book back to print'}
                    title={selectedIsGhost ? 'Mark shelved' : 'Move back to To Print'}
                    className="flex h-9 w-9 items-center justify-center rounded-full border transition-colors"
                    style={{
                      borderColor: selectedIsGhost ? 'var(--accent-sage)' : 'var(--border-hairline)',
                      color: selectedIsGhost ? 'var(--accent-sage)' : 'var(--ink-secondary)',
                      backgroundColor: selectedIsGhost ? '#EDF3EE' : 'transparent',
                    }}
                  >
                    {selectedIsGhost ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => moveBookBy(selectedMoveId, -1)}
                  aria-label="Move spine left"
                  className="flex h-9 w-9 items-center justify-center rounded-full border"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => moveBookBy(selectedMoveId, 1)}
                  aria-label="Move spine right"
                  className="flex h-9 w-9 items-center justify-center rounded-full border"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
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
            Tap the + button below to add your latest finished read.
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

      {/* Gentle ghost-book prompt footer if waiting books exist */}
      {ghostCount > 0 && (
        <button
          type="button"
          onClick={() => navigate('/print')}
          className="w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors hover:bg-[#FFFDF9]"
          style={{
            backgroundColor: 'rgba(255, 253, 249, 0.72)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
            >
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                {ghostCount} miniature book{ghostCount === 1 ? '' : 's'} waiting for wraps
              </p>
              <p className="text-[11px] truncate" style={{ color: 'var(--ink-secondary)' }}>
                Open Print Studio to send covers to your sticker sheet
              </p>
            </div>
          </div>
          <span
            className="font-sans-ui shrink-0 text-xs font-semibold"
            style={{ color: 'var(--accent-primary)' }}
          >
            Print →
          </span>
        </button>
      )}
    </div>
  );
};
