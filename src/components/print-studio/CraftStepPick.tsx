import React, { useMemo, useState } from 'react';
import { Check, Plus, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { Book, ThicknessTier } from '../../types/book';
import type { BookSizeMode } from '../../types/workshop';
import { PLAIN_TIER_LABELS, SHEET_CONFIGS } from '../../utils/bookGeometry';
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
    openSlotCount,
    selectedPrintIds,
    togglePrintSelection,
    fillOpenSlots,
    clearPrintSelection,
    bookSizeMode,
    nfcEnabled,
    setCraftStep,
  } = useStudio();

  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const pickableBooks = useMemo(() => {
    const queuedIds = new Set(queuedBooks.map((b) => b.id));
    const extraSelected = selectedBooks.filter((b) => !queuedIds.has(b.id));
    return [...extraSelected, ...queuedBooks];
  }, [queuedBooks, selectedBooks]);

  const sheetCfg = SHEET_CONFIGS[sheetMode];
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
          <div className="min-w-0">
            <p className="text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              Active paper: {sheetCfg.plainLabel}
            </p>
            <h2
              className="font-serif-editorial mt-0.5 text-[18px] font-semibold leading-snug"
              style={{ color: 'var(--ink-primary)' }}
            >
              {sheetBooks.length} of {openSlotCount} spots picked
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {selectedBooks.length > 0 && (
              <button
                type="button"
                onClick={clearPrintSelection}
                className="min-h-[44px] rounded-full border px-3 text-xs font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-secondary)',
                }}
              >
                Clear
              </button>
            )}
            <button
              type="button"
              disabled={queuedBooks.length === 0 || sheetBooks.length >= openSlotCount}
              onClick={() => fillOpenSlots(queuedBooks.map((b) => b.id))}
              className="min-h-[44px] rounded-full px-3.5 text-xs font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-45"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Fill This Sheet
            </button>
          </div>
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

        <p className="text-xs leading-snug" style={{ color: 'var(--ink-secondary)' }}>
          {overflowCount > 0 ? (
            <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
              {overflowCount} extra book{overflowCount === 1 ? '' : 's'} will wait for your next
              sheet.
            </span>
          ) : (
            <>
              Tap <strong>Add</strong> beside any book you want to print on this sheet.
            </>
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

      {/* Single-column oversized book rows OR empty state */}
      {pickableBooks.length > 0 ? (
        <div className="space-y-2.5">
          {pickableBooks.map((book) => {
            const isSelected = selectedPrintIds.includes(book.id);
            const blankLabel = formatPlainBlankLabel(book.thicknessTier, bookSizeMode);
            return (
              <div
                key={book.id}
                className="flex min-h-[76px] items-center justify-between gap-3 rounded-2xl border px-3 py-2.5 transition-colors"
                style={{
                  backgroundColor: isSelected ? 'var(--accent-sage-soft)' : 'var(--bg-surface)',
                  borderColor: isSelected ? 'var(--accent-sage)' : 'var(--border-hairline)',
                }}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <MiniSpineCoverThumb book={book} />
                  <div className="min-w-0 flex-1">
                    <p
                      className="font-serif-editorial truncate text-[14.5px] font-semibold leading-snug"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      {book.title}
                    </p>
                    <p
                      className="truncate text-xs leading-snug"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      {book.author}
                    </p>
                    <p
                      className="font-mono-stamp mt-0.5 text-[11px] leading-none"
                      style={{ color: isSelected ? 'var(--accent-sage-ink)' : 'var(--ink-secondary)' }}
                    >
                      {blankLabel}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => togglePrintSelection(book.id)}
                  className="inline-flex min-h-[52px] min-w-[92px] shrink-0 items-center justify-center gap-1 rounded-xl border px-3.5 text-[13.5px] font-bold transition-transform active:scale-[0.97]"
                  style={{
                    backgroundColor: isSelected ? 'var(--accent-sage)' : 'var(--bg-canvas)',
                    borderColor: isSelected ? 'var(--accent-sage)' : 'var(--border-hairline)',
                    color: isSelected ? '#FFFDF9' : 'var(--ink-primary)',
                  }}
                >
                  {isSelected ? (
                    <>
                      <span>Added</span>
                      <Check className="h-4 w-4" strokeWidth={2.8} aria-hidden="true" />
                    </>
                  ) : (
                    <span>Add</span>
                  )}
                </button>
              </div>
            );
          })}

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
