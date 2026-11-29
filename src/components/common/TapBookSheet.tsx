import React, { useMemo, useState } from 'react';
import { ArrowRight, Nfc, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import { BookCoverArt } from './BookCoverArt';
import { BottomSheet } from '../layout/BottomSheet';

interface TapBookSheetProps {
  open: boolean;
  onClose: () => void;
}

export const TapBookSheet: React.FC<TapBookSheetProps> = ({ open, onClose }) => {
  const navigate = useNavigate();
  const { books, setCraftStep } = useStudio();
  const [customTag, setCustomTag] = useState('');

  const printedBooks = useMemo(
    () => books.filter((b) => b.status === 'printed'),
    [books]
  );

  const openTagRoute = (rawTag: string) => {
    const cleaned = rawTag.trim().replace(/^#/, '').replace(/[^0-9A-Za-z]/g, '');
    if (!cleaned) return;
    const normalized = /^\d+$/.test(cleaned) ? cleaned.padStart(3, '0') : cleaned;
    onClose();
    navigate(`/t/${normalized}`);
  };

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTag.trim()) return;
    openTagRoute(customTag);
    setCustomTag('');
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Tap a Mini Book"
      subtitle="Hold your phone near a spine tag or simulate a tap below"
    >
      <div className="space-y-4">
        <div
          className="rounded-2xl border p-3.5 space-y-2.5"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <p
            className="text-[11px] font-bold uppercase tracking-wider"
            style={{ color: 'var(--ink-secondary)' }}
          >
            Quick Tap Simulation
          </p>

          <button
            type="button"
            onClick={() => openTagRoute('007')}
            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-left transition-colors hover:bg-[#EDF3EE]/60 active:scale-[0.99]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                style={{
                  backgroundColor: 'var(--accent-sage-soft)',
                  color: 'var(--accent-sage-ink)',
                }}
              >
                <Nfc className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="truncate text-sm font-semibold">Tap Paired #007 (Piranesi)</span>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-sage-ink)' }} />
          </button>

          <button
            type="button"
            onClick={() => openTagRoute('042')}
            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-left transition-colors hover:bg-[#F2E2DA]/50 active:scale-[0.99]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-primary)',
                }}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="truncate text-sm font-semibold">Tap Unclaimed #042</span>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          </button>
        </div>

        <form onSubmit={handleLookupSubmit} className="space-y-2">
          <label
            htmlFor="tap-custom-tag-input"
            className="block text-[11px] font-bold uppercase tracking-wider"
            style={{ color: 'var(--ink-secondary)' }}
          >
            Look Up Tag #001–999
          </label>
          <div className="flex items-center gap-2">
            <input
              id="tap-custom-tag-input"
              type="text"
              inputMode="numeric"
              value={customTag}
              onChange={(e) => setCustomTag(e.target.value)}
              placeholder="e.g. 007 or 042"
              className="font-mono-stamp min-h-[44px] flex-1 rounded-xl border px-3.5 text-sm"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            />
            <button
              type="submit"
              disabled={!customTag.trim()}
              className="min-h-[44px] shrink-0 rounded-xl px-4 text-sm font-semibold text-[#FFFDF9] disabled:opacity-45"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Open Tag
            </button>
          </div>
        </form>

        {printedBooks.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Printed Covers Waiting to Pair ({printedBooks.length})
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setCraftStep(4);
                  navigate('/print');
                }}
                className="min-h-[44px] rounded-xl px-2.5 text-xs font-semibold"
                style={{ color: 'var(--accent-sage-ink)' }}
              >
                Craft Lane Step 4 →
              </button>
            </div>

            <div className="space-y-2">
              {printedBooks.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/book/${book.id}`);
                  }}
                  className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors hover:bg-[#F6F2E9]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="flex h-11 w-9 shrink-0 overflow-hidden rounded-md shadow-xs">
                    <div className="w-2 h-full" style={{ backgroundColor: book.spineColor }} />
                    <div className="flex-1 h-full">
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
                      className="font-serif-editorial text-sm font-semibold truncate"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      {book.title}
                    </p>
                    <p className="text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
                      {book.author} · Ready to wrap &amp; pair
                    </p>
                  </div>
                  <span
                    className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-sage-soft)',
                      color: 'var(--accent-sage-ink)',
                    }}
                  >
                    Open
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
