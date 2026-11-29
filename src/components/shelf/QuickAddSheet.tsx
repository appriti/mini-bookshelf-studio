import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Camera, Check, Loader2, Plus, Search, Sparkles, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiIntakeAdapter } from '../../adapters/api/apiIntakeAdapter';
import { useStudio } from '../../state/StudioContext';
import type { Book, BookSearchResult } from '../../types/book';
import { inferThicknessTier, PLAIN_TIER_LABELS } from '../../utils/bookGeometry';
import { BookCoverArt } from '../common/BookCoverArt';
import { BottomSheet } from '../layout/BottomSheet';
import { IsbnBarcodeScanner } from './IsbnBarcodeScanner';

interface QuickAddSheetProps {
  open: boolean;
  onClose: () => void;
  doneLabel?: string;
  craftMode?: boolean;
}

const RECENT_SEARCHES_KEY = 'ex-libris-recent-searches';

function normalizeBookKey(title: string, author: string): string {
  const cleanTitle = title
    .toLowerCase()
    .replace(/\s*\([^)]*#\d+[^)]*\)\s*$/g, '')
    .replace(/[^a-z0-9]/g, '');
  const cleanAuthor = author.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${cleanTitle}::${cleanAuthor}`;
}

function cleanIsbn(isbn?: string): string {
  return (isbn ?? '').replace(/[^0-9Xx]/g, '').toUpperCase();
}

export const QuickAddSheet: React.FC<QuickAddSheetProps> = ({
  open,
  onClose,
  doneLabel = 'Done',
  craftMode = false,
}) => {
  const navigate = useNavigate();
  const {
    books,
    addBook,
    updateBook,
    nfcEnabled,
    selectedPrintIds,
    togglePrintSelection,
  } = useStudio();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [isKu, setIsKu] = useState(true);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [justAddedKeys, setJustAddedKeys] = useState<Record<string, boolean>>({});
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 6) : [];
    } catch {
      return [];
    }
  });

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        6
      );
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage limits
      }
      return next;
    });
  };

  const removeRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== term);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    if (!open) {
      setScannerOpen(false);
      setJustAddedKeys({});
      return;
    }
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      return;
    }

    let active = true;
    setResults([]);
    setSearching(true);
    const timer = window.setTimeout(() => {
      apiIntakeAdapter
        .searchBooks(trimmed)
        .then((res) => {
          if (active) {
            setResults(res);
          }
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 320);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const existingMaps = useMemo(() => {
    const byIsbn = new Map<string, Book>();
    const byTitleAuthor = new Map<string, Book>();
    for (const b of books) {
      const ci = cleanIsbn(b.isbn);
      if (ci.length >= 10 && !byIsbn.has(ci)) byIsbn.set(ci, b);
      const norm = normalizeBookKey(b.title, b.author);
      if (!byTitleAuthor.has(norm)) byTitleAuthor.set(norm, b);
    }
    return { byIsbn, byTitleAuthor };
  }, [books]);

  const recentShelfBooks = useMemo<Book[]>(() => books.slice(0, 4), [books]);

  const handleStageExistingBook = async (existingBook: Book, normKey: string) => {
    if (selectedPrintIds.includes(existingBook.id)) return;
    if (existingBook.status !== 'queued') {
      await updateBook(existingBook.id, { status: 'queued', shelfLocation: 'Print Queue' });
    }
    togglePrintSelection(existingBook.id);
    setJustAddedKeys((prev) => ({ ...prev, [normKey]: true }));
  };

  const favoriteAuthors = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of books) {
      const a = b.author.trim();
      if (!a || a === 'Unknown Author') continue;
      counts.set(a, (counts.get(a) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([author]) => author);
  }, [books]);

  const handleSelectBook = async (res: BookSearchResult) => {
    const key = normalizeBookKey(res.title, res.author);
    if (justAddedKeys[key]) return;
    if (query.trim()) {
      saveRecentSearch(query.trim());
    }
    setJustAddedKeys((prev) => ({ ...prev, [key]: true }));
    await addBook({
      title: res.title,
      author: res.author,
      pageCount: res.pageCount,
      genre: res.genre,
      isbn: res.isbn,
      isKindleUnlimited: isKu,
      coverPattern: res.coverPattern,
      paletteSwatches: res.paletteSwatches,
      coverAccent: res.coverAccent,
      coverUrl: res.coverUrl,
      goodreadsUrl: res.goodreadsUrl,
      rating: 4.5,
      finishDate: new Date().toISOString().slice(0, 10),
    });
  };

  const visibleRecentChips = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return recentSearches;
    return recentSearches.filter((term) => term.toLowerCase().includes(q) && term.toLowerCase() !== q);
  }, [query, recentSearches]);

  const addedCount = Object.keys(justAddedKeys).length;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Add a Finished Read"
      subtitle="Search any title, author, or scan a back-cover ISBN"
      stickyFooter={
        addedCount > 0 ? (
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold text-[#FFFDF9] transition-transform active:scale-[0.99]"
            style={{ backgroundColor: 'var(--accent-sage)' }}
          >
            <Check className="h-4 w-4" strokeWidth={2.5} />
            <span>{doneLabel}</span>
          </button>
        ) : undefined
      }
    >
      <div className="space-y-3.5">
        {/* Search input + ISBN camera scanner toggle */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (query.trim()) saveRecentSearch(query.trim());
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--ink-secondary)' }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Title, author, or ISBN..."
              autoFocus
              className="min-h-[44px] w-full rounded-xl border pl-9 pr-11 text-sm focus:outline-2"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear book search"
                className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full hover:bg-black/5"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setScannerOpen((v) => !v)}
            aria-label="Scan book ISBN barcode"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors"
            style={{
              backgroundColor: scannerOpen ? 'var(--accent-soft)' : 'var(--bg-canvas)',
              borderColor: scannerOpen ? 'var(--accent-primary)' : 'var(--border-hairline)',
              color: scannerOpen ? 'var(--accent-primary)' : 'var(--ink-secondary)',
            }}
          >
            <Camera className="h-4 w-4" />
          </button>
        </form>

        {/* Recent Searches Autocomplete Chips */}
        {visibleRecentChips.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
              Recent Searches
            </p>
            <div className="flex flex-wrap gap-1.5">
              {visibleRecentChips.map((term) => (
                <div
                  key={term}
                  className="inline-flex items-center rounded-full border pl-3 pr-0.5 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setQuery(term)}
                    className="min-h-[44px] pr-1 font-medium"
                  >
                    {term}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeRecentSearch(term)}
                    aria-label={`Remove "${term}" from recent searches`}
                    className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Real ZXing ISBN Camera Scanner */}
        {scannerOpen && (
          <IsbnBarcodeScanner
            onDetected={(isbn) => {
              setQuery(isbn);
              saveRecentSearch(isbn);
              setScannerOpen(false);
            }}
            onClose={() => setScannerOpen(false)}
          />
        )}

        {/* Kindle Unlimited toggle */}
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-xs font-medium">
          <input
            type="checkbox"
            checked={isKu}
            onChange={(e) => setIsKu(e.target.checked)}
            className="h-4 w-4 accent-[#B85D3B]"
          />
          <span>Read on Kindle Unlimited</span>
        </label>

        {/* Live Search Results */}
        {query.trim() ? (
          <div className="space-y-2.5">
            {searching && results.length === 0 && (
              <div
                className="flex items-center justify-center gap-2 rounded-2xl border p-5 text-xs"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-secondary)',
                }}
              >
                <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent-primary)' }} />
                <span>Searching books...</span>
              </div>
            )}

            {results.map((item) => {
              const tierLabel = PLAIN_TIER_LABELS[inferThicknessTier(item.pageCount)];
              const normKey = normalizeBookKey(item.title, item.author);
              const ci = cleanIsbn(item.isbn);
              const wasJustAdded = Boolean(justAddedKeys[normKey]);
              const existingBook =
                (ci.length >= 10 ? existingMaps.byIsbn.get(ci) : undefined) ??
                existingMaps.byTitleAuthor.get(normKey);
              const alreadyOnShelf = wasJustAdded || Boolean(existingBook);
              const isOnSheet = Boolean(
                craftMode && existingBook && selectedPrintIds.includes(existingBook.id)
              );
              const canStageExisting = Boolean(
                craftMode && existingBook && !wasJustAdded && !isOnSheet
              );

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
                      coverMode={item.coverUrl ? 'publisher' : 'studio'}
                      publisherCoverUrl={item.coverUrl}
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
                        {item.pageCount} pp • {tierLabel}
                      </span>
                    </div>
                  </div>
                  {canStageExisting && existingBook ? (
                    <button
                      type="button"
                      onClick={() => handleStageExistingBook(existingBook, normKey)}
                      className="flex h-11 shrink-0 items-center justify-center rounded-full px-3.5 text-xs font-semibold text-white transition-transform active:scale-95"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    >
                      <span>+ Sheet</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={alreadyOnShelf}
                      onClick={() => handleSelectBook(item)}
                      className="flex h-11 shrink-0 items-center gap-1 rounded-full px-3.5 text-xs font-semibold transition-transform active:scale-95 disabled:active:scale-100"
                      style={
                        alreadyOnShelf
                          ? {
                              backgroundColor: 'var(--accent-sage-soft)',
                              color: 'var(--accent-sage-ink)',
                            }
                          : {
                              backgroundColor: 'var(--accent-primary)',
                              color: '#FFFFFF',
                            }
                      }
                    >
                      {alreadyOnShelf ? (
                        <>
                          <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                          <span>
                            {isOnSheet ? 'On Sheet ✓' : wasJustAdded ? 'Added' : 'On Shelf'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          /* Personalized Idle View: Favorite Authors + Recently Added Shelf Books */
          <div className="space-y-4">
            {favoriteAuthors.length > 0 && (
              <div className="space-y-1.5">
                <p
                  className="text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  More From Your Authors
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {favoriteAuthors.map((author) => (
                    <button
                      key={author}
                      type="button"
                      onClick={() => setQuery(author)}
                      className="min-h-[44px] rounded-full border px-3.5 text-xs font-medium transition-colors hover:bg-[#F2E2DA]/40"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--ink-primary)',
                      }}
                    >
                      {author}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {recentShelfBooks.length > 0 ? (
              <div className="space-y-2">
                <p
                  className="text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Recently on Your Shelf
                </p>
                <div className="space-y-2">
                  {recentShelfBooks.map((b) => {
                    const effectiveStatus =
                      !nfcEnabled && b.status === 'printed' ? 'shelved' : b.status;
                    const statusLabel =
                      effectiveStatus === 'shelved'
                        ? 'Shelved ✓'
                        : effectiveStatus === 'printed'
                          ? 'Ready to Wrap'
                          : 'Needs Cover';
                    const statusStyle =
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

                    const thumbAndMeta = (
                      <>
                        <div className="h-12 w-8 shrink-0 overflow-hidden rounded-md shadow-xs">
                          <BookCoverArt
                            title={b.title}
                            author={b.author}
                            paletteSwatches={b.paletteSwatches}
                            coverAccent={b.coverAccent}
                            coverPattern={b.coverPattern}
                            coverMode={b.coverMode}
                            publisherCoverUrl={b.publisherCoverUrl}
                            customCoverUrl={b.customCoverUrl}
                            compact
                            className="h-full w-full"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-serif-editorial text-xs font-semibold truncate">
                            {b.title}
                          </p>
                          <p className="text-[11px] truncate" style={{ color: 'var(--ink-secondary)' }}>
                            {b.author}
                          </p>
                        </div>
                      </>
                    );

                    if (craftMode) {
                      const isOnSheet = selectedPrintIds.includes(b.id);
                      const normKey = normalizeBookKey(b.title, b.author);
                      const actionLabel = b.status === 'shelved' ? 'Reprint' : '+ Sheet';

                      return (
                        <div
                          key={b.id}
                          className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border p-2.5 text-left"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--border-hairline)',
                          }}
                        >
                          {thumbAndMeta}
                          <button
                            type="button"
                            disabled={isOnSheet}
                            onClick={() => handleStageExistingBook(b, normKey)}
                            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full px-3.5 text-xs font-semibold transition-transform active:scale-95 disabled:active:scale-100"
                            style={
                              isOnSheet
                                ? {
                                    backgroundColor: 'var(--accent-sage-soft)',
                                    color: 'var(--accent-sage-ink)',
                                  }
                                : {
                                    backgroundColor: 'var(--accent-primary)',
                                    color: '#FFFFFF',
                                  }
                            }
                          >
                            {isOnSheet ? 'On Sheet ✓' : actionLabel}
                          </button>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate(`/book/${b.id}`);
                        }}
                        className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors hover:bg-[#F6F2E9]"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-hairline)',
                        }}
                      >
                        {thumbAndMeta}
                        <span
                          className="shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                          style={statusStyle}
                        >
                          {statusLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div
                className="rounded-2xl border border-dashed p-5 text-center space-y-2.5"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <BookOpen className="mx-auto h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
                <div className="space-y-1">
                  <p className="font-serif-editorial text-sm font-semibold">
                    Search or import your library
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                    Type any book title above, scan a barcode, or bulk-import your Goodreads read shelf.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('/workshop');
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <span>Import Goodreads CSV</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        <p
          className="flex items-center gap-1.5 text-[11px] pt-1"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <span>New books auto-queue in Craft Lane; keep adding as many as you like.</span>
        </p>
      </div>
    </BottomSheet>
  );
};
