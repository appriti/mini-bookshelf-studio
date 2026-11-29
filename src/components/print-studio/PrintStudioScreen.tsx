import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import { formatPlainJarTally } from '../../utils/bookGeometry';
import { Card4x6Preview } from './Card4x6Preview';
import { LetterSlotGrid } from './LetterSlotGrid';
import { PaperModePill, PaperModeSheet } from './PaperModeToggle';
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
    checkedBookIds,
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
    pushToast,
    bookSizeMode,
    nfcEnabled,
  } = useStudio();

  const [customizingBookId, setCustomizingBookId] = useState<string | null>(null);
  const [paperSheetOpen, setPaperSheetOpen] = useState(false);
  const [highlightQueue, setHighlightQueue] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const queueSectionRef = useRef<HTMLElement>(null);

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

  const blanksJarSummary = useMemo(
    () => formatPlainJarTally(sheetBooks, bookSizeMode),
    [bookSizeMode, sheetBooks]
  );

  const customizingBook = useMemo(
    () => books.find((b) => b.id === customizingBookId) ?? null,
    [books, customizingBookId]
  );

  const handleOpenProofingFlow = () => {
    if (sheetBooks.length === 0) return;
    const firstUnchecked = sheetBooks.find((b) => !checkedBookIds.includes(b.id));
    setCustomizingBookId((firstUnchecked ?? sheetBooks[0]).id);
  };

  const handleTapEmptySlot = () => {
    queueSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setHighlightQueue(true);
    window.setTimeout(() => setHighlightQueue(false), 1400);
    pushToast('Tap any book below to place it in an open sticker spot');
  };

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
        className="sticky top-0 z-20 px-4 pt-3.5 pb-3 border-b backdrop-blur-sm flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'rgba(246, 242, 233, 0.94)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="min-w-0">
          <h1
            className="font-serif-editorial text-[22px] font-semibold tracking-tight leading-none"
            style={{ color: 'var(--ink-primary)' }}
          >
            Print Studio
          </h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
            Sticker covers for your mini books
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {coverFetchStatus.running && (
            <span
              className="inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--accent-primary)',
              }}
            >
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              <span className="font-mono-stamp">
                {coverFetchStatus.completed}/{coverFetchStatus.total}
              </span>
            </span>
          )}
          <PaperModePill mode={sheetMode} onClick={() => setPaperSheetOpen(true)} />
        </div>
      </header>

      <div className="flex-1 px-4 py-4 space-y-4">
        {/* 1. Live Visual Sticker Sheet Anchored at Top */}
        {sheetMode === '4x6' ? (
          <Card4x6Preview
            selectedBooks={sheetBooks}
            bookSizeMode={bookSizeMode}
            checkedBookIds={checkedBookIds}
            onCustomizeBook={(book) => setCustomizingBookId(book.id)}
            onProofSheet={handleOpenProofingFlow}
            onTapEmptySlot={handleTapEmptySlot}
          />
        ) : (
          <LetterSlotGrid
            mode={sheetMode}
            usedSlots={usedSlots}
            selectedBooks={sheetBooks}
            bookSizeMode={bookSizeMode}
            checkedBookIds={checkedBookIds}
            onCustomizeBook={(book) => setCustomizingBookId(book.id)}
            onProofSheet={handleOpenProofingFlow}
            onTapEmptySlot={handleTapEmptySlot}
            onToggleSlotUsed={toggleSlotUsed}
            onResetSheet={resetLetterSheet}
            onAutoExitPeelMode={() =>
              pushToast('Turned off Mark Peeled after break — tap stickers safely')
            }
          />
        )}

        {/* 2. Plain-English "Grab from your jar" Tally */}
        {blanksJarSummary && (
          <div
            className="flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-secondary)',
            }}
          >
            <span>Grab from your jar:</span>
            <span
              className="font-semibold tabular-nums text-right"
              style={{ color: 'var(--ink-primary)' }}
            >
              {blanksJarSummary}
            </span>
          </div>
        )}

        {/* 3. 2-Column Vertical Books Waiting Grid */}
        <PrintQueueStrip
          allBooks={books}
          selectedIds={selectedPrintIds}
          checkedBookIds={checkedBookIds}
          openSlotCount={openSlotCount}
          bookSizeMode={bookSizeMode}
          nfcEnabled={nfcEnabled}
          highlightGrid={highlightQueue}
          sectionRef={queueSectionRef}
          onToggleSelect={togglePrintSelection}
          onFillSheet={fillOpenSlots}
          onClearSelection={clearPrintSelection}
          onCustomizeBook={(book) => setCustomizingBookId(book.id)}
          onMovePrintedToShelved={async (ids) => {
            await bulkUpdateBookStatus(ids, 'shelved');
            pushToast(`Marked ${ids.length} printed books as shelved`, 'sage');
          }}
          onMovePrintedToQueue={async (ids) => {
            await bulkUpdateBookStatus(ids, 'queued');
            pushToast(`Moved ${ids.length} books back to Waiting to Print`);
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
      </div>

      {/* Sticky Thumb-Zone Footer: Print Errors + Docked Confirmation + Print Action Bar */}
      <div className="sticky bottom-0 z-20 mt-auto">
        {printError && (
          <div
            role="alert"
            className="mx-3 mb-2 rounded-2xl border p-3.5 space-y-2.5 shadow-lg"
            style={{
              backgroundColor: '#FAF0EC',
              borderColor: 'var(--accent-primary)',
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: 'var(--accent-primary)' }}
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                    Printer didn&apos;t complete this sheet
                  </p>
                  <p className="text-[11px] leading-snug" style={{ color: 'var(--ink-secondary)' }}>
                    {printError} Your sheet spots and selected books were kept intact.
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
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={downloadSheetPreview}
                className="min-h-[36px] rounded-xl px-3 text-[11px] font-semibold text-white"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                Save Print File Instead
              </button>
              <button
                type="button"
                onClick={() => navigate('/workshop')}
                className="min-h-[36px] rounded-xl border px-3 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              >
                Check Printer Settings
              </button>
            </div>
          </div>
        )}

        {pendingPrintSheet && (
          <div
            role="status"
            className="mx-3 mb-2 rounded-2xl border p-3.5 space-y-2.5 shadow-lg"
            style={{
              backgroundColor: '#EDF3EE',
              borderColor: 'var(--accent-sage)',
            }}
          >
            <div className="flex items-start gap-2">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0"
                style={{ color: 'var(--accent-sage)' }}
                aria-hidden="true"
              />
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
                className="min-h-[40px] flex-1 rounded-xl px-3 text-xs font-semibold text-white transition-transform active:scale-[0.98]"
                style={{ backgroundColor: 'var(--accent-sage)' }}
              >
                Yes, Mark Printed
              </button>
              <button
                type="button"
                onClick={dismissPendingPrint}
                className="min-h-[40px] rounded-xl border px-3 text-xs font-medium"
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
      </div>

      <PaperModeSheet
        open={paperSheetOpen}
        onClose={() => setPaperSheetOpen(false)}
        mode={sheetMode}
        onChangeMode={setSheetMode}
      />

      <SpineCustomizerSheet
        book={customizingBook}
        open={Boolean(customizingBook)}
        onClose={() => setCustomizingBookId(null)}
        sheetBooks={sheetBooks}
        onSelectBook={(id) => setCustomizingBookId(id)}
        onRemoveFromSheet={(id) => {
          togglePrintSelection(id);
          pushToast('Removed book from this sheet');
        }}
      />
    </div>
  );
};
