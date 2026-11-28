import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ImageDown,
  Loader2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import { BACK_COVER_STYLE_LABELS, resolveBackCover } from '../../utils/backCover';
import { getEffectiveTier } from '../../utils/bookGeometry';
import { Card4x6Preview } from './Card4x6Preview';
import { FlatWrapPreview } from './FlatWrapPreview';
import { LetterSlotGrid } from './LetterSlotGrid';
import { PaperModeToggle } from './PaperModeToggle';
import { PrintActionBar } from './PrintActionBar';
import { PrintQueueStrip } from './PrintQueueStrip';
import { SpineCustomizerSheet } from './SpineCustomizerSheet';

export const PrintStudioScreen: React.FC = () => {
  const navigate = useNavigate();
  const {
    books,
    usedSlots,
    sheetMode,
    openSlotCount,
    setSheetMode,
    selectedPrintIds,
    togglePrintSelection,
    fillOpenSlots,
    clearPrintSelection,
    toggleSlotUsed,
    resetLetterSheet,
    printSelectedBooks,
    confirmPendingPrint,
    dismissPendingPrint,
    clearPrintError,
    pendingPrintSheet,
    printError,
    downloadSheetPreview,
    bulkUpdateBookStatus,
    coverFetchStatus,
    startBulkCoverFetch,
    pushToast,
    bookSizeMode,
    nfcEnabled,
    defaultBackCoverStyle,
    wrapBleedEnabled,
  } = useStudio();

  const [customizingBookId, setCustomizingBookId] = useState<string | null>(null);
  const [previewBookId, setPreviewBookId] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  const selectedBooks = useMemo(() => {
    const byId = new Map(books.map((b) => [b.id, b]));
    return selectedPrintIds
      .map((id) => byId.get(id))
      .filter((b): b is Book => Boolean(b));
  }, [books, selectedPrintIds]);

  // Strict sheet slice: never try to print more books than open slots on the current sheet
  const sheetBooks = useMemo(
    () => selectedBooks.slice(0, openSlotCount),
    [openSlotCount, selectedBooks]
  );

  useEffect(() => {
    if (sheetBooks.length === 0) {
      setPreviewBookId(null);
      return;
    }
    if (!previewBookId || !sheetBooks.some((b) => b.id === previewBookId)) {
      setPreviewBookId(sheetBooks[0].id);
    }
  }, [previewBookId, sheetBooks]);

  const blanksJarSummary = useMemo(() => {
    if (sheetBooks.length === 0) return '';
    if (bookSizeMode === 'standard-only') {
      return `${sheetBooks.length} Standard (12 mm)`;
    }
    const counts = { thin: 0, standard: 0, brick: 0 };
    for (const b of sheetBooks) {
      counts[getEffectiveTier(b.thicknessTier, bookSizeMode)] += 1;
    }
    const parts: string[] = [];
    if (counts.thin) parts.push(`${counts.thin} Thin`);
    if (counts.standard) parts.push(`${counts.standard} Std`);
    if (counts.brick) parts.push(`${counts.brick} Brick`);
    return parts.join(', ');
  }, [bookSizeMode, sheetBooks]);

  const missingRealCoversCount = useMemo(
    () =>
      books.filter(
        (b) =>
          b.coverMode !== 'custom' &&
          !(b.coverMode === 'publisher' && b.publisherCoverUrl?.startsWith('/api/books/'))
      ).length,
    [books]
  );

  const activePreviewIndex = useMemo(() => {
    if (sheetBooks.length === 0) return -1;
    const idx = sheetBooks.findIndex((b) => b.id === previewBookId);
    return idx >= 0 ? idx : 0;
  }, [previewBookId, sheetBooks]);

  const activePreviewBook: Book | undefined =
    (activePreviewIndex >= 0 ? sheetBooks[activePreviewIndex] : undefined) ??
    books.find((b) => b.status === 'queued') ??
    books[0];

  const handleToggleSelectWithPreview = (bookId: string) => {
    const wasSelected = selectedPrintIds.includes(bookId);
    togglePrintSelection(bookId);
    if (!wasSelected) {
      setPreviewBookId(bookId);
    }
  };

  const customizingBook = useMemo(
    () => books.find((b) => b.id === customizingBookId) ?? null,
    [books, customizingBookId]
  );

  const handlePrint = async () => {
    setIsSending(true);
    try {
      await printSelectedBooks();
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col">
      <header
        className="px-4 pt-3.5 pb-2.5 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'rgba(246, 242, 233, 0.94)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div>
          <h1 className="font-serif-editorial text-[22px] font-semibold tracking-tight leading-none">
            Print Studio
          </h1>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
            100%-scale zero-cut sticker wraps •{' '}
            <button
              type="button"
              onClick={() => navigate('/workshop')}
              className="underline underline-offset-2 font-medium"
              style={{ color: 'var(--accent-primary)' }}
            >
              3D blanks in Workshop →
            </button>
          </p>
        </div>

        {(coverFetchStatus.running || missingRealCoversCount > 0) && (
          <button
            type="button"
            onClick={startBulkCoverFetch}
            disabled={coverFetchStatus.running}
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--accent-primary)',
            }}
          >
            {coverFetchStatus.running ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span className="font-mono-stamp">
                  {coverFetchStatus.completed}/{coverFetchStatus.total}
                </span>
              </>
            ) : (
              <>
                <ImageDown className="h-3.5 w-3.5" />
                <span>Fetch Covers</span>
              </>
            )}
          </button>
        )}
      </header>

      <div className="flex-1 px-4 py-4 space-y-5">
        <PrintQueueStrip
          allBooks={books}
          selectedIds={selectedPrintIds}
          openSlotCount={openSlotCount}
          bookSizeMode={bookSizeMode}
          nfcEnabled={nfcEnabled}
          onToggleSelect={handleToggleSelectWithPreview}
          onFillSheet={fillOpenSlots}
          onClearSelection={clearPrintSelection}
          onCustomizeBook={(book) => setCustomizingBookId(book.id)}
          onMovePrintedToShelved={async (ids) => {
            await bulkUpdateBookStatus(ids, 'shelved');
            pushToast(`Marked ${ids.length} printed books as shelved`, 'sage');
          }}
          onMovePrintedToQueue={async (ids) => {
            await bulkUpdateBookStatus(ids, 'queued');
            pushToast(`Moved ${ids.length} books back to To Print`);
          }}
          onMarkSelectedDone={async (ids) => {
            const targetStatus = nfcEnabled ? 'printed' : 'shelved';
            await bulkUpdateBookStatus(ids, targetStatus);
            clearPrintSelection();
            pushToast(
              targetStatus === 'shelved'
                ? `Marked ${ids.length} book${ids.length === 1 ? '' : 's'} shelved`
                : `Marked ${ids.length} book${ids.length === 1 ? '' : 's'} printed`,
              'sage'
            );
          }}
        />

        {/* Live Flat-Wrap Spotlight */}
        {activePreviewBook && (
          <section
            className="rounded-2xl border p-3.5 space-y-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-serif-editorial text-sm font-semibold truncate">
                  Wrap Preview: {activePreviewBook.title}
                </h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className="font-mono-stamp rounded-full px-2 py-0.5 text-[9px] font-medium"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    {activePreviewBook.coverMode === 'publisher'
                      ? 'Publisher Cover'
                      : activePreviewBook.coverMode === 'custom'
                        ? 'Custom Upload'
                        : 'Studio Cloth'}
                  </span>
                  <span
                    className="font-mono-stamp rounded-full px-2 py-0.5 text-[9px] font-medium"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    {BACK_COVER_STYLE_LABELS[resolveBackCover(activePreviewBook, defaultBackCoverStyle).resolvedStyle]} Back
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                    {wrapBleedEnabled ? '1.5 mm bleed & hinge guides' : 'Exact 76.2 × 50.8 mm trim'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingBookId(activePreviewBook.id)}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold"
                style={{
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--accent-primary)',
                }}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Customize</span>
              </button>
            </div>

            {sheetBooks.length > 1 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                    Switch selected book preview ({activePreviewIndex + 1} of {sheetBooks.length})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Previous selected book preview"
                      onClick={() => {
                        const prevIdx =
                          (activePreviewIndex - 1 + sheetBooks.length) % sheetBooks.length;
                        setPreviewBookId(sheetBooks[prevIdx].id);
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded-full border"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--ink-primary)',
                      }}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next selected book preview"
                      onClick={() => {
                        const nextIdx = (activePreviewIndex + 1) % sheetBooks.length;
                        setPreviewBookId(sheetBooks[nextIdx].id);
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded-full border"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--ink-primary)',
                      }}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="studio-scroller flex gap-1.5 overflow-x-auto pb-0.5">
                  {sheetBooks.map((sb) => {
                    const active = sb.id === activePreviewBook.id;
                    return (
                      <button
                        key={sb.id}
                        type="button"
                        onClick={() => setPreviewBookId(sb.id)}
                        className="shrink-0 max-w-[140px] truncate rounded-full border px-2.5 py-1 text-[10px] font-medium transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                          borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                          color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                        }}
                      >
                        {sb.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <FlatWrapPreview book={activePreviewBook} showBleedGuide={wrapBleedEnabled} />
          </section>
        )}

        {/* Dual-Sheet Paper Mode Toggle */}
        <PaperModeToggle mode={sheetMode} onChangeMode={setSheetMode} />

        {/* Jar Blank Grab Tally */}
        {blanksJarSummary && (
          <div
            className="flex items-center justify-between rounded-xl border px-3 py-2 text-[11px]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-secondary)',
            }}
          >
            <span>Blanks needed from jar:</span>
            <span className="font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
              {blanksJarSummary}
            </span>
          </div>
        )}

        {/* Sheet Layout Preview */}
        {sheetMode === '4x6' ? (
          <Card4x6Preview selectedBooks={sheetBooks} />
        ) : (
          <LetterSlotGrid
            mode={sheetMode}
            usedSlots={usedSlots}
            selectedBooks={sheetBooks}
            previewBookId={activePreviewBook?.id}
            onSelectPreview={setPreviewBookId}
            onToggleSlotUsed={toggleSlotUsed}
            onResetSheet={resetLetterSheet}
          />
        )}
      </div>

      {printError && (
        <div
          role="alert"
          className="mx-4 mb-2 rounded-2xl border p-3.5 space-y-2.5"
          style={{
            backgroundColor: '#FAF0EC',
            borderColor: 'var(--accent-primary)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <div className="space-y-0.5">
                <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  Printer didn&apos;t complete this sheet
                </p>
                <p className="text-[11px] leading-snug" style={{ color: 'var(--ink-secondary)' }}>
                  {printError} Your sheet slots and selected books were kept intact.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearPrintError}
              aria-label="Dismiss print error"
              className="rounded-lg p-1"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadSheetPreview}
              className="min-h-[34px] rounded-xl px-3 text-[11px] font-semibold text-white"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Open PDF Instead
            </button>
            <button
              type="button"
              onClick={() => navigate('/workshop')}
              className="min-h-[34px] rounded-xl border px-3 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              Update Printer IP
            </button>
          </div>
        </div>
      )}

      {pendingPrintSheet && (
        <div
          role="status"
          className="mx-4 mb-2 rounded-2xl border p-3.5 space-y-2.5"
          style={{
            backgroundColor: '#F2F5F2',
            borderColor: 'var(--accent-sage)',
          }}
        >
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent-sage)' }} />
            <div className="space-y-0.5">
              <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Did your sheet print cleanly?
              </p>
              <p className="text-[11px] leading-snug" style={{ color: 'var(--ink-secondary)' }}>
                {pendingPrintSheet.message}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={confirmPendingPrint}
              className="min-h-[36px] flex-1 rounded-xl px-3 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--accent-sage)' }}
            >
              Yes, Mark Printed
            </button>
            <button
              type="button"
              onClick={dismissPendingPrint}
              className="min-h-[36px] rounded-xl border px-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              Didn&apos;t Print — Keep Sheet
            </button>
          </div>
        </div>
      )}

      <PrintActionBar
        sheetCount={sheetBooks.length}
        openSlotCount={openSlotCount}
        sheetMode={sheetMode}
        isSending={isSending}
        onPrintToInkjet={handlePrint}
        onResetSheet={resetLetterSheet}
        onDownloadPdf={downloadSheetPreview}
      />

      <SpineCustomizerSheet
        book={customizingBook}
        open={Boolean(customizingBook)}
        onClose={() => setCustomizingBookId(null)}
      />
    </div>
  );
};
