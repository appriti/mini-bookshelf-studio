import React, { useEffect, useState } from 'react';
import { Camera, Plus, Search, Share2, Sparkles } from 'lucide-react';
import { apiIntakeAdapter } from '../../adapters/api/apiIntakeAdapter';
import { useStudio } from '../../state/StudioContext';
import type { BookSearchResult } from '../../types/book';
import { inferThicknessTier, TIER_DIMENSIONS } from '../../utils/bookGeometry';
import { BookCoverArt } from '../common/BookCoverArt';
import { BottomSheet } from '../layout/BottomSheet';

interface QuickAddSheetProps {
  open: boolean;
  onClose: () => void;
}

export const QuickAddSheet: React.FC<QuickAddSheetProps> = ({ open, onClose }) => {
  const { addBook } = useStudio();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const [isKu, setIsKu] = useState(true);
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    apiIntakeAdapter.searchBooks(query).then((res) => {
      if (active) setResults(res);
    });
    return () => {
      active = false;
    };
  }, [open, query]);

  const handleSelectBook = (res: BookSearchResult) => {
    addBook({
      title: res.title,
      author: res.author,
      pageCount: res.pageCount,
      genre: res.genre,
      isbn: res.isbn,
      isKindleUnlimited: isKu,
      coverPattern: res.coverPattern,
      paletteSwatches: res.paletteSwatches,
      coverAccent: res.coverAccent,
      goodreadsUrl: res.goodreadsUrl,
      rating: 4.5,
      finishDate: '2026-11-27',
    });
    setQuery('');
    setScannerOpen(false);
    onClose();
  };

  const handleSimulateShare = async () => {
    const draft = await apiIntakeAdapter.ingestSharedPayload({
      title: 'Just finished reading Funny Story on Kindle',
      text: 'Shared from Kindle Unlimited Android app',
      url: 'https://www.goodreads.com/book/show/194802722-funny-story',
    });
    addBook(draft);
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Add a Finished Read"
      subtitle="Search by title, scan ISBN, or bring in from Kindle"
    >
      <div className="space-y-4">
        {/* Search input + ISBN scanner toggle */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--ink-secondary)' }}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Title, author, or ISBN..."
              autoFocus
              className="min-h-[44px] w-full rounded-xl border pl-9 pr-3 text-sm focus:outline-2"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            />
          </div>
          <button
            type="button"
            onClick={() => setScannerOpen((v) => !v)}
            aria-label="Scan book ISBN barcode"
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border transition-colors"
            style={{
              backgroundColor: scannerOpen ? 'var(--accent-soft)' : 'var(--bg-canvas)',
              borderColor: scannerOpen ? 'var(--accent-primary)' : 'var(--border-hairline)',
              color: scannerOpen ? 'var(--accent-primary)' : 'var(--ink-secondary)',
            }}
          >
            <Camera className="h-4 w-4" />
          </button>
        </div>

        {/* Simulated ISBN Camera Frame */}
        {scannerOpen && (
          <div
            className="rounded-2xl border border-dashed p-3.5 text-center space-y-2"
            style={{
              backgroundColor: '#241F1C',
              color: '#FFFDF9',
              borderColor: 'var(--accent-primary)',
            }}
          >
            <p className="font-mono-stamp text-[10px] uppercase tracking-wider text-[#E5DCCB]">
              Camera ISBN Viewfinder (Preview)
            </p>
            <p className="text-xs text-[#F2E2DA]">
              Point at the back barcode of any print edition, or tap below to test a scan.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('9780593441282');
                setScannerOpen(false);
              }}
              className="min-h-[38px] rounded-full px-4 py-1.5 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Simulate Barcode Scan
            </button>
          </div>
        )}

        {/* Kindle Unlimited toggle + Simulate Android Share */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex min-h-[40px] cursor-pointer items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={isKu}
              onChange={(e) => setIsKu(e.target.checked)}
              className="h-4 w-4 accent-[#B85D3B]"
            />
            <span>Read on Kindle Unlimited</span>
          </label>

          <button
            type="button"
            onClick={handleSimulateShare}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors hover:bg-[#F2E2DA]/50"
            style={{
              borderColor: 'var(--border-hairline)',
              color: 'var(--accent-primary)',
            }}
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Demo Kindle Share</span>
          </button>
        </div>

        {/* Search Results */}
        <div className="space-y-2.5">
          {results.map((item) => {
            const tier = TIER_DIMENSIONS[inferThicknessTier(item.pageCount)];
            return (
              <div
                key={item.tempId}
                className="flex items-center gap-3 rounded-2xl border p-2.5"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="h-16 w-11 shrink-0 overflow-hidden rounded-lg shadow-xs">
                  <BookCoverArt
                    title={item.title}
                    author={item.author}
                    paletteSwatches={item.paletteSwatches}
                    coverAccent={item.coverAccent}
                    coverPattern={item.coverPattern}
                    compact
                    className="h-full w-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-serif-editorial text-sm font-semibold leading-snug truncate">
                    {item.title}
                  </p>
                  <p className="text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
                    {item.author}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className="font-mono-stamp text-[10px]"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      {item.pageCount} pp • {tier.label}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectBook(item)}
                  className="flex h-10 shrink-0 items-center gap-1 rounded-full px-3.5 text-xs font-semibold text-white transition-transform active:scale-95"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </div>
            );
          })}
        </div>

        <p
          className="flex items-center gap-1.5 text-[11px] pt-1"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <span>New books start as Ghost Spines and auto-queue in Print Studio.</span>
        </p>
      </div>
    </BottomSheet>
  );
};
