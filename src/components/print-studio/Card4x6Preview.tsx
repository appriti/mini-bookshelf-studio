import React from 'react';
import { ArrowUp, Check, Eye, Scissors } from 'lucide-react';
import type { Book } from '../../types/book';
import type { BookSizeMode } from '../../types/workshop';
import { getEffectiveTier, PLAIN_TIER_LABELS } from '../../utils/bookGeometry';
import { BookCoverArt } from '../common/BookCoverArt';

interface Card4x6PreviewProps {
  selectedBooks: Book[];
  bookSizeMode: BookSizeMode;
  checkedBookIds: string[];
  overflowCount?: number;
  onCustomizeBook: (book: Book) => void;
  onProofSheet: () => void;
  onTapEmptySlot: () => void;
}

export const Card4x6Preview: React.FC<Card4x6PreviewProps> = ({
  selectedBooks,
  bookSizeMode,
  checkedBookIds,
  overflowCount: overflowCountProp,
  onCustomizeBook,
  onProofSheet,
  onTapEmptySlot,
}) => {
  const cardBooks = selectedBooks.slice(0, 2);
  const overflowCount = overflowCountProp ?? Math.max(0, selectedBooks.length - 2);

  const renderCardSlot = (slotIdx: 0 | 1) => {
    const book = cardBooks[slotIdx];
    if (!book) {
      return (
        <button
          type="button"
          onClick={onTapEmptySlot}
          className="flex h-[68px] w-full flex-col items-center justify-center rounded-lg border border-dashed text-center transition-colors hover:bg-[#FFFDF9] active:scale-[0.98]"
          style={{
            borderColor: '#CFC4B0',
            backgroundColor: 'rgba(255, 253, 249, 0.72)',
            color: 'var(--ink-secondary)',
          }}
        >
          <span className="text-xs font-medium">
            {slotIdx === 0 ? 'Top Card Spot Open' : 'Optional 2nd Book Spot'}
          </span>
          <span className="text-[10px] opacity-85">Tap to fill</span>
        </button>
      );
    }

    const effectiveTier = getEffectiveTier(book.thicknessTier, bookSizeMode);
    const tierLabel = PLAIN_TIER_LABELS[effectiveTier];
    const isChecked = checkedBookIds.includes(book.id);

    return (
      <button
        type="button"
        onClick={() => onCustomizeBook(book)}
        className="relative flex h-[68px] w-full items-center gap-2.5 rounded-lg border p-2 text-left transition-all active:scale-[0.98]"
        style={{
          backgroundColor: '#FFFDF9',
          borderColor: 'var(--accent-primary)',
          boxShadow: '0 1px 4px rgba(184, 93, 59, 0.1)',
        }}
      >
        <div
          className="flex h-[52px] w-[46px] shrink-0 overflow-hidden rounded-[3px] border"
          style={{ borderColor: 'rgba(36, 31, 28, 0.12)' }}
          aria-hidden="true"
        >
          <div className="w-[11px] h-full shrink-0" style={{ backgroundColor: book.spineColor }} />
          <div className="w-px h-full shrink-0 bg-white/30" />
          <div className="flex-1 h-full overflow-hidden">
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

        <div className="min-w-0 flex-1">
          <p
            className="font-serif-editorial text-xs font-semibold leading-tight line-clamp-2"
            style={{ color: 'var(--ink-primary)' }}
          >
            {book.title}
          </p>
          <p className="mt-0.5 text-[11px] truncate" style={{ color: 'var(--ink-secondary)' }}>
            {tierLabel} • Tap to edit wrap
          </p>
        </div>

        {isChecked && (
          <span
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-sage-soft)',
              color: 'var(--accent-sage-ink)',
            }}
          >
            <Check className="h-2.5 w-2.5" strokeWidth={2.8} aria-hidden="true" />
            <span>Checked</span>
          </span>
        )}
      </button>
    );
  };

  return (
    <section
      aria-label="4 by 6 sticker card layout"
      className="rounded-2xl border p-3.5 space-y-3"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2
            className="font-serif-editorial text-[15px] font-semibold leading-tight"
            style={{ color: 'var(--ink-primary)' }}
          >
            4×6 Card (Cut in Half)
          </h2>
          <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--ink-secondary)' }}>
            Fits 1–2 covers with one straight cut down the middle
          </p>
        </div>
        <span
          className="font-mono-stamp rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
        >
          {cardBooks.length}/2
        </span>
      </div>

      {overflowCount > 0 && (
        <p
          className="rounded-xl px-3 py-2 text-[11.5px]"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
        >
          {overflowCount} extra selected book{overflowCount === 1 ? '' : 's'} waiting for your next
          sheet. Switch Paper to 8-Sticker Sheet to print up to 8 at once.
        </p>
      )}

      <div
        className="mx-auto rounded-xl border p-2.5 space-y-2.5"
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

        {renderCardSlot(0)}

        <div className="relative flex items-center justify-center py-0.5">
          <div
            className="w-full border-t border-dashed"
            style={{ borderColor: 'rgba(107, 98, 89, 0.5)' }}
          />
          <span
            className="font-mono-stamp absolute inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px]"
            style={{ backgroundColor: '#FCF9F2', color: 'var(--ink-secondary)' }}
          >
            <Scissors className="h-2.5 w-2.5" aria-hidden="true" />
            CUT IN HALF HERE
          </span>
        </div>

        {renderCardSlot(1)}
      </div>

      {cardBooks.length > 0 && (
        <div>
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
            <span>Check Wraps &amp; Quotes ({cardBooks.length})</span>
          </button>
        </div>
      )}
    </section>
  );
};
