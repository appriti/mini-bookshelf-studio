import React, { useState } from 'react';
import { ExternalLink, MapPin, Plus, Quote, X } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';

interface QuotesScratchpadProps {
  book: Book;
}

export const QuotesScratchpad: React.FC<QuotesScratchpadProps> = ({ book }) => {
  const { addQuoteToBook, updateBook } = useStudio();
  const [draftQuote, setDraftQuote] = useState('');
  const [editingLocation, setEditingLocation] = useState(false);
  const [locationDraft, setLocationDraft] = useState(book.shelfLocation);

  const handleSubmitQuote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftQuote.trim()) return;
    addQuoteToBook(book.id, draftQuote);
    setDraftQuote('');
  };

  const handleSaveLocation = () => {
    updateBook(book.id, { shelfLocation: locationDraft.trim() || `${book.finishYear} Shelf` });
    setEditingLocation(false);
  };

  return (
    <div className="space-y-4">
      {/* Favorite Quotes & Personal Memories */}
      <section
        className="rounded-2xl border p-4 space-y-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between">
          <h2
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <Quote className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span>Favorite Quotes ({book.quotes.length})</span>
          </h2>
          <span className="font-mono-stamp text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
            {book.quotes.length} saved
          </span>
        </div>

        {book.quotes.length > 0 ? (
          <ul className="space-y-2.5">
            {book.quotes.map((q) => (
              <li
                key={q.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-l-2 pl-3 pr-1.5 py-2"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  borderLeftColor: 'var(--accent-primary)',
                }}
              >
                <div className="min-w-0 flex-1 py-0.5">
                  <p
                    className="font-serif-editorial italic text-[13px] leading-relaxed"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    &ldquo;{q.text}&rdquo;
                  </p>
                  <p className="font-mono-stamp mt-1 text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                    {q.createdAt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateBook(book.id, {
                      quotes: book.quotes.filter((item) => item.id !== q.id),
                    })
                  }
                  aria-label="Delete quote"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-[#F2E2DA] hover:text-[#B85D3B]"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs italic" style={{ color: 'var(--ink-secondary)' }}>
            Save a line you loved — it can print on the back cover.
          </p>
        )}

        <form onSubmit={handleSubmitQuote} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={draftQuote}
            onChange={(e) => setDraftQuote(e.target.value)}
            placeholder="Add a favorite quote or memory..."
            aria-label="Add a favorite quote or memory"
            className="min-h-[44px] flex-1 rounded-xl border px-3 text-sm focus:outline-2"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          />
          <button
            type="submit"
            disabled={!draftQuote.trim()}
            aria-label="Save quote"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white transition-opacity disabled:opacity-40"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>
      </section>

      {/* Physical Shelf Location + Goodreads Link */}
      <div
        className="rounded-2xl border p-3.5 space-y-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <MapPin className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-sage)' }} />
            {editingLocation ? (
              <div className="flex flex-1 items-center gap-2 min-w-0">
                <input
                  type="text"
                  value={locationDraft}
                  onChange={(e) => setLocationDraft(e.target.value)}
                  aria-label="Physical shelf spot"
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border px-3 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={handleSaveLocation}
                  className="min-h-[44px] shrink-0 rounded-xl px-3.5 text-xs font-semibold text-white"
                  style={{ backgroundColor: 'var(--accent-sage)' }}
                >
                  Save
                </button>
              </div>
            ) : (
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
                  Physical Shelf Spot
                </p>
                <p className="text-xs font-semibold truncate">{book.shelfLocation}</p>
              </div>
            )}
          </div>

          {!editingLocation && (
            <button
              type="button"
              onClick={() => {
                setLocationDraft(book.shelfLocation);
                setEditingLocation(true);
              }}
              className="min-h-[44px] shrink-0 rounded-xl px-3 text-xs font-semibold"
              style={{ color: 'var(--accent-primary)' }}
            >
              Edit
            </button>
          )}
        </div>

        <a
          href={book.goodreadsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors hover:bg-[#F6F2E9]"
          style={{
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          <span>Open on Goodreads</span>
          <ExternalLink className="h-3.5 w-3.5" style={{ color: 'var(--ink-secondary)' }} />
        </a>
      </div>
    </div>
  );
};
