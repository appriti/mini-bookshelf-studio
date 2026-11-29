import React from 'react';
import { Star } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import { getEffectiveTier, PLAIN_TIER_LABELS } from '../../utils/bookGeometry';
import { BookCoverArt } from '../common/BookCoverArt';

interface CoverGridViewProps {
  books: Book[];
}

export const CoverGridView: React.FC<CoverGridViewProps> = ({ books }) => {
  const navigate = useNavigate();
  const { setLastViewedBookId, bookSizeMode, nfcEnabled } = useStudio();

  return (
    <div className="px-4 pt-3 pb-8">
      <div className="grid grid-cols-2 gap-3.5">
        {books.map((book) => {
          const effectiveTier = getEffectiveTier(book.thicknessTier, bookSizeMode);
          const effectiveStatus =
            !nfcEnabled && book.status === 'printed' ? 'shelved' : book.status;

          const pillLabel =
            effectiveStatus === 'shelved'
              ? 'Shelved ✓'
              : effectiveStatus === 'printed'
                ? 'Ready to Wrap'
                : 'Needs Cover';

          const pillStyle =
            effectiveStatus === 'shelved'
              ? {
                  backgroundColor: 'var(--accent-sage)',
                  color: '#FFFDF9',
                }
              : effectiveStatus === 'printed'
                ? {
                    backgroundColor: 'var(--accent-sage-soft)',
                    color: 'var(--accent-sage-ink)',
                  }
                : {
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                  };

          return (
            <button
              key={book.id}
              type="button"
              onClick={() => {
                setLastViewedBookId(book.id);
                navigate(`/book/${book.id}`);
              }}
              className="group flex min-h-[48px] flex-col rounded-2xl border p-2.5 text-left transition-transform active:scale-[0.98]"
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
              </div>

              <div className="mt-2.5 flex-1 flex flex-col justify-between space-y-1.5">
                <div className="space-y-0.5">
                  <h2
                    className="font-serif-editorial text-[13px] font-semibold leading-tight line-clamp-2"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {book.title}
                  </h2>
                  <p className="text-[11px] truncate" style={{ color: 'var(--ink-secondary)' }}>
                    {book.author}
                  </p>
                </div>

                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between">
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
                      {PLAIN_TIER_LABELS[effectiveTier]}
                    </span>
                  </div>

                  <span
                    className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                    style={pillStyle}
                  >
                    {pillLabel}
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
