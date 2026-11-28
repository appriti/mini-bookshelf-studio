import React from 'react';
import { Star } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import { getEffectiveTier, TIER_DIMENSIONS } from '../../utils/bookGeometry';
import { BookCoverArt } from '../common/BookCoverArt';

interface CoverGridViewProps {
  books: Book[];
}

export const CoverGridView: React.FC<CoverGridViewProps> = ({ books }) => {
  const navigate = useNavigate();
  const { setLastViewedBookId, bookSizeMode, nfcEnabled } = useStudio();

  return (
    <div className="px-4 pt-3 pb-24">
      <div className="grid grid-cols-2 gap-3.5">
        {books.map((book) => {
          const isGhost = nfcEnabled && book.status !== 'shelved';
          const effectiveTier = getEffectiveTier(book.thicknessTier, bookSizeMode);
          return (
            <button
              key={book.id}
              type="button"
              onClick={() => {
                setLastViewedBookId(book.id);
                navigate(`/book/${book.id}`);
              }}
              className="group flex flex-col rounded-2xl border p-2.5 text-left transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                boxShadow: '0 2px 8px rgba(36, 31, 28, 0.05)',
              }}
            >
              <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl shadow-sm">
                <BookCoverArt
                  title={book.title}
                  author={book.author}
                  paletteSwatches={book.paletteSwatches}
                  coverAccent={book.coverAccent}
                  coverPattern={book.coverPattern}
                  coverMode={book.coverMode}
                  publisherCoverUrl={book.publisherCoverUrl}
                  customCoverUrl={book.customCoverUrl}
                  className="h-full w-full"
                />

                {book.isKindleUnlimited && (
                  <span
                    className="font-mono-stamp absolute top-2 left-2 rounded-md px-1.5 py-0.5 text-[9px] font-semibold tracking-wider"
                    style={{
                      backgroundColor: 'rgba(255, 253, 249, 0.92)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    KU
                  </span>
                )}

                <span
                  className="font-mono-stamp absolute bottom-2 right-2 rounded-full px-2 py-0.5 text-[9px] font-semibold"
                  style={{
                    backgroundColor: isGhost
                      ? 'rgba(242, 226, 218, 0.94)'
                      : 'rgba(94, 114, 97, 0.94)',
                    color: isGhost ? 'var(--accent-primary)' : '#FFFDF9',
                  }}
                >
                  {!nfcEnabled
                    ? book.status === 'queued'
                      ? 'To Print'
                      : 'Shelved'
                    : book.status === 'shelved'
                      ? 'Shelved'
                      : book.status === 'printed'
                        ? 'Tap NFC'
                        : 'Queued'}
                </span>
              </div>

              <div className="mt-2.5 space-y-1">
                <h2
                  className="font-serif-editorial text-[13px] font-semibold leading-tight line-clamp-2"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  {book.title}
                </h2>
                <p className="text-[11px] truncate" style={{ color: 'var(--ink-secondary)' }}>
                  {book.author}
                </p>

                <div className="flex items-center justify-between pt-0.5">
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-medium">
                    <Star
                      className="h-3 w-3 fill-current"
                      style={{ color: 'var(--accent-primary)' }}
                    />
                    <span className="font-mono-stamp">{book.rating.toFixed(1)}</span>
                  </span>
                  <span
                    className="font-mono-stamp text-[10px]"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {TIER_DIMENSIONS[effectiveTier].label}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
