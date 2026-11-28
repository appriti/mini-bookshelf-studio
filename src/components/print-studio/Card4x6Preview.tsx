import React from 'react';
import { Scissors } from 'lucide-react';
import type { Book } from '../../types/book';
import { FlatWrapPreview } from './FlatWrapPreview';

interface Card4x6PreviewProps {
  selectedBooks: Book[];
}

export const Card4x6Preview: React.FC<Card4x6PreviewProps> = ({ selectedBooks }) => {
  const cardBooks = selectedBooks.slice(0, 2);

  return (
    <section
      className="rounded-2xl border p-3.5 space-y-3"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
            4&quot; × 6&quot; Matte Sticker Card
          </h3>
          <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
            Packs 1–2 books with one quick straight center cut
          </p>
        </div>
        <span
          className="font-mono-stamp rounded-full px-2 py-0.5 text-[10px]"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
        >
          {cardBooks.length}/2
        </span>
      </div>

      {selectedBooks.length > 2 && (
        <p
          className="rounded-xl px-3 py-2 text-[11px]"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
        >
          Showing the first 2 books for this 4&quot; × 6&quot; card. Switch to 2&quot; × 3&quot;
          Pre-Cut to print up to 8 at once.
        </p>
      )}

      <div
        className="mx-auto rounded-xl border p-3 space-y-3"
        style={{
          backgroundColor: '#FCF9F2',
          borderColor: 'var(--border-hairline)',
          maxWidth: '290px',
        }}
      >
        {cardBooks.length === 0 ? (
          <div className="py-10 text-center text-xs" style={{ color: 'var(--ink-secondary)' }}>
            Select 1 or 2 books above to preview on a 4&quot; × 6&quot; card.
          </div>
        ) : (
          <>
            <FlatWrapPreview book={cardBooks[0]} showBleedGuide={false} compact />

            {/* Straight center cut guide */}
            <div className="relative flex items-center justify-center py-0.5">
              <div
                className="w-full border-t border-dashed"
                style={{ borderColor: 'rgba(107, 98, 89, 0.5)' }}
              />
              <span
                className="absolute inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-mono-stamp"
                style={{ backgroundColor: '#FCF9F2', color: 'var(--ink-secondary)' }}
              >
                <Scissors className="h-2.5 w-2.5" />
                STRAIGHT CUT
              </span>
            </div>

            {cardBooks[1] ? (
              <FlatWrapPreview book={cardBooks[1]} showBleedGuide={false} compact />
            ) : (
              <div
                className="flex h-[96px] items-center justify-center rounded-lg border border-dashed text-[11px]"
                style={{
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-secondary)',
                }}
              >
                Optional 2nd book slot
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
