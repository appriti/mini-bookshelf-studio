import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Nfc, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import { getEffectiveTier, PLAIN_TIER_LABELS } from '../../utils/bookGeometry';
import { readNfcCraftSession } from '../../utils/nfcCraftSession';
import { BookCoverArt } from '../common/BookCoverArt';

interface NfcClaimSheetProps {
  tagId: string;
  onClaimed: (book: Book) => void;
}

export const NfcClaimSheet: React.FC<NfcClaimSheetProps> = ({ tagId, onClaimed }) => {
  const navigate = useNavigate();
  const { books, claimNfcTag, bookSizeMode, nfcEnabled, setCraftStep } = useStudio();
  const [search, setSearch] = useState('');
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const printedCount = useMemo(
    () => books.filter((b) => b.status === 'printed').length,
    [books]
  );
  const showReturnToCraft =
    nfcEnabled && (printedCount > 0 || Boolean(readNfcCraftSession()?.active));

  const recentPrintedBooks = useMemo(() => {
    const candidates = [...books].sort((a, b) => {
      // Prioritize printed/queued books, then newest printedAt
      const aWaiting = a.status === 'printed' ? 2 : a.status === 'queued' ? 1 : 0;
      const bWaiting = b.status === 'printed' ? 2 : b.status === 'queued' ? 1 : 0;
      if (aWaiting !== bWaiting) return bWaiting - aWaiting;
      return (b.printedAt || b.finishDate).localeCompare(a.printedAt || a.finishDate);
    });
    return candidates.slice(0, 4);
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return recentPrintedBooks;
    return books.filter(
      (b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)
    );
  }, [books, recentPrintedBooks, search]);

  const handlePick = async (book: Book) => {
    setClaimingId(book.id);
    try {
      await claimNfcTag(tagId, book.id);
      onClaimed(book);
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div className="px-4 py-5 pb-12 space-y-5">
      {showReturnToCraft && (
        <button
          type="button"
          onClick={() => {
            setCraftStep(4);
            navigate('/print?step=4');
          }}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors hover:bg-[#FFFDF9]"
          style={{
            backgroundColor: 'var(--accent-sage-soft)',
            borderColor: 'var(--accent-sage)',
            color: 'var(--accent-sage-ink)',
          }}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>
            Back to Craft Lane{printedCount > 0 ? ` (${printedCount} left)` : ''}
          </span>
        </button>
      )}

      {/* Cozy NFC Hero Banner */}
      <div
        className="rounded-3xl border p-5 text-center space-y-2.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          boxShadow: '0 8px 24px rgba(36, 31, 28, 0.06)',
        }}
      >
        <div
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
        >
          <Nfc className="h-6 w-6" />
        </div>

        <span
          className="font-mono-stamp inline-block rounded-full px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider"
          style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-secondary)' }}
        >
          Mini Book Tag #{tagId}
        </span>

        <h1
          className="font-serif-editorial text-[22px] font-semibold leading-snug"
          style={{ color: 'var(--ink-primary)' }}
        >
          New mini book! Which one is this?
        </h1>

        <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
          Tap the cover you just wrapped. This physical miniature will stay paired to its library
          card forever.
        </p>
      </div>

      {/* Quick Search */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
          style={{ color: 'var(--ink-secondary)' }}
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search all books on your bookcase..."
          aria-label="Search books to pair with tag"
          className="min-h-[46px] w-full rounded-2xl border pl-10 pr-11 text-sm focus:outline-2"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Most Recently Printed / Matching Tappable Cards */}
      <section className="space-y-2.5">
        <h2
          className="text-xs font-semibold uppercase tracking-wider px-1"
          style={{ color: 'var(--ink-secondary)' }}
        >
          {search.trim() ? 'Matching Books' : 'Recently Printed Covers'}
        </h2>

        <div className="space-y-2.5">
          {filteredBooks.map((book) => {
            const effectiveTier = getEffectiveTier(book.thicknessTier, bookSizeMode);
            const tierLabel = PLAIN_TIER_LABELS[effectiveTier];
            const isClaiming = claimingId === book.id;
            return (
              <button
                key={book.id}
                type="button"
                disabled={Boolean(claimingId)}
                onClick={() => handlePick(book)}
                className="w-full min-h-[64px] flex items-center gap-3.5 rounded-2xl border p-3 text-left transition-all hover:border-[#B85D3B] active:scale-[0.99]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  boxShadow: '0 2px 8px rgba(36, 31, 28, 0.04)',
                }}
              >
                {/* Color-matched spine + cover thumbnail */}
                <div className="flex h-20 shrink-0 overflow-hidden rounded-lg shadow-sm">
                  <div className="w-2.5 h-full" style={{ backgroundColor: book.spineColor }} />
                  <div className="w-14 h-full">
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

                <div className="min-w-0 flex-1 space-y-1">
                  <p
                    className="font-serif-editorial text-base font-semibold leading-snug line-clamp-2"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {book.title}
                  </p>
                  <p className="text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
                    {book.author}
                  </p>
                  <div className="flex items-center gap-2 pt-0.5">
                    <span
                      className="font-mono-stamp rounded px-1.5 py-0.5 text-[10px]"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      {tierLabel}
                    </span>
                    {book.status === 'printed' && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--accent-sage-soft)',
                          color: 'var(--accent-sage-ink)',
                        }}
                      >
                        Ready to wrap
                      </span>
                    )}
                    {book.status === 'queued' && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent-primary)',
                        }}
                      >
                        Needs cover
                      </span>
                    )}
                  </div>
                </div>

                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <CheckCircle2 className="h-5 w-5" />
                </span>

                {isClaiming && <span className="sr-only">Pairing...</span>}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
