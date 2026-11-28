import React, { useMemo } from 'react';
import { ImageDown, Loader2, Sparkles } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';

export const CoverLibraryCard: React.FC = () => {
  const { books, coverFetchStatus, startBulkCoverFetch } = useStudio();

  const stats = useMemo(() => {
    const cached = books.filter(
      (b) =>
        b.coverMode === 'custom' ||
        (b.coverMode === 'publisher' && b.publisherCoverUrl?.startsWith('/api/books/'))
    ).length;
    return {
      cached,
      missing: Math.max(0, books.length - cached),
      total: books.length,
    };
  }, [books]);

  const pct =
    coverFetchStatus.total > 0
      ? Math.round((coverFetchStatus.completed / coverFetchStatus.total) * 100)
      : 0;

  return (
    <section
      className="rounded-2xl border p-4 space-y-3"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-serif-editorial text-base font-semibold">Cover Artwork Sync</h2>
          <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
            {stats.cached} of {stats.total} books have cached publisher/custom covers
          </p>
        </div>
        <Sparkles className="h-5 w-5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
      </div>

      {coverFetchStatus.running && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span style={{ color: 'var(--ink-secondary)' }}>
              Downloading covers &amp; matching spine colors...
            </span>
            <span className="font-mono-stamp font-semibold" style={{ color: 'var(--accent-primary)' }}>
              {coverFetchStatus.completed}/{coverFetchStatus.total} ({coverFetchStatus.found} found)
            </span>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.max(6, pct)}%`, backgroundColor: 'var(--accent-sage)' }}
            />
          </div>
        </div>
      )}

      <button
        type="button"
        disabled={coverFetchStatus.running}
        onClick={startBulkCoverFetch}
        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors hover:bg-[#F6F2E9] disabled:opacity-60"
        style={{
          borderColor: 'var(--border-hairline)',
          color: 'var(--ink-primary)',
        }}
      >
        {coverFetchStatus.running ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent-primary)' }} />
            <span>Fetching Covers in Background...</span>
          </>
        ) : (
          <>
            <ImageDown className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <span>
              {stats.missing > 0
                ? `Fetch Missing Covers (${stats.missing} books)`
                : 'Check for Missing Publisher Covers'}
            </span>
          </>
        )}
      </button>
    </section>
  );
};
