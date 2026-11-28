import React from 'react';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import { getEffectiveTier, TIER_DIMENSIONS } from '../../utils/bookGeometry';
import { getSpineInkColor } from '../../utils/colorContrast';
import { SpineTitleText } from '../common/SpineTitleText';

interface BookSpineProps {
  book: Book;
  heightPx?: number;
  selected?: boolean;
  onClick?: () => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
}

export const BookSpine: React.FC<BookSpineProps> = ({
  book,
  heightPx = 152,
  selected = false,
  onClick,
  draggable = false,
  onDragStart,
  onDragOver,
  onDrop,
}) => {
  const { bookSizeMode, nfcEnabled } = useStudio();
  const effectiveTier = getEffectiveTier(book.thicknessTier, bookSizeMode);
  const tier = TIER_DIMENSIONS[effectiveTier];

  // Ghost spines indicate books not yet physically on the shelf:
  // NFC On -> queued or printed (awaiting NFC tap); NFC Off -> queued (awaiting print)
  const isGhost = nfcEnabled ? book.status !== 'shelved' : book.status === 'queued';
  const ink = isGhost ? '#4D453E' : getSpineInkColor(book.spineColor);
  const lastName = book.author.split(' ').slice(-1)[0];

  return (
    <button
      type="button"
      onClick={onClick}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      aria-label={`${book.title} by ${book.author} (${
        book.status === 'printed' && nfcEnabled
          ? 'Printed — awaiting NFC tap'
          : isGhost
            ? 'Waiting to print'
            : 'Shelved'
      })`}
      className={`group relative shrink-0 flex flex-col items-center justify-between py-2 px-0.5 transition-transform duration-150 hover:-translate-y-1 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 ${
        isGhost ? 'book-spine-ghost' : 'book-spine-convex'
      } ${selected ? 'ring-2 ring-[#B85D3B] ring-offset-2 ring-offset-[#F6F2E9]' : ''}`}
      style={{
        width: `${tier.spinePx}px`,
        height: `${heightPx}px`,
        backgroundColor: isGhost ? `${book.spineColor}24` : book.spineColor,
        color: ink,
      }}
    >
      {/* Subtle publisher top rule */}
      <span
        className="w-3/5 h-[1.5px] rounded-full opacity-35"
        style={{ backgroundColor: ink }}
        aria-hidden="true"
      />

      {/* Vertical rotated title (Normal / Fit / Stacked) */}
      <div className="relative flex-1 w-full flex items-center justify-center overflow-hidden my-1">
        <SpineTitleText
          title={book.title}
          spineStyle={book.spineStyle}
          spineLayout={book.spineLayout ?? 'fit'}
          tier={effectiveTier}
          maxLengthPx={heightPx - 46}
          baseFontSizePx={effectiveTier === 'thin' ? 9.5 : 11}
        />
      </div>

      {/* Tiny publisher colophon / year & star at spine base */}
      <div className="flex flex-col items-center gap-0.5 leading-none opacity-80">
        {effectiveTier !== 'thin' && (
          <span className="font-sans-ui text-[6.5px] uppercase tracking-tighter truncate max-w-[34px]">
            {lastName}
          </span>
        )}
        <span className="font-mono-stamp text-[7px] tracking-tighter">
          {String(book.finishYear).slice(-2)}
          {book.rating >= 4.5 ? '★' : ''}
        </span>
      </div>

      {/* Ghost badge dot */}
      {isGhost && (
        <span
          className="absolute -top-1.5 right-0.5 h-2.5 w-2.5 rounded-full border border-[#FFFDF9]"
          style={{
            backgroundColor:
              book.status === 'printed' ? 'var(--accent-sage)' : 'var(--accent-primary)',
          }}
          title={book.status === 'printed' ? 'Printed — tap NFC tag to pair' : 'Queued for print'}
        />
      )}
    </button>
  );
};
