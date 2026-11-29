import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Download, Printer, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import { formatPlainJarTally, SHEET_CONFIGS } from '../../utils/bookGeometry';
import { Card4x6Preview } from './Card4x6Preview';
import { LetterSlotGrid } from './LetterSlotGrid';

interface CraftStepPrintProps {
  sheetBooks: Book[];
  printedBooks: Book[];
  onCustomizeBook: (book: Book) => void;
}

export const CraftStepPrint: React.FC<CraftStepPrintProps> = ({
  sheetBooks,
  printedBooks,
  onCustomizeBook,
}) => {
  const navigate = useNavigate();
  const {
    usedSlots,
    sheetMode,
    checkedBookIds,
    toggleSlotUsed,
    resetLetterSheet,
    printSelectedBooks,
    confirmPendingPrint,
    dismissPendingPrint,
    clearPrintError,
    pendingPrintSheet,
    printError,
    downloadSheetPreview,
    bookSizeMode,
    pushToast,
    setCraftStep,
  } = useStudio();

  const [paperLoadedChecked, setPaperLoadedChecked] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // Reset the sticky-side-up safety confirmation whenever sheet paper changes
  useEffect(() => {
    setPaperLoadedChecked(false);
  }, [sheetMode]);

  const sheetCfg = SHEET_CONFIGS[sheetMode];
  const jarTally = formatPlainJarTally(sheetBooks, bookSizeMode);

  const handlePrint = async () => {
    if (!paperLoadedChecked || sheetBooks.length === 0 || isSending) return;
    setIsSending(true);
    try {
      await printSelectedBooks();
    } finally {
      setIsSending(false);
      setPaperLoadedChecked(false);
    }
  };

  const handleProofSheet = () => {
    if (sheetBooks.length === 0) return;
    const firstUnchecked = sheetBooks.find((b) => !checkedBookIds.includes(b.id));
    onCustomizeBook(firstUnchecked ?? sheetBooks[0]);
  };

  const handleTapEmptySlot = () => {
    setCraftStep(1);
    pushToast('Pick books in Step 1 to fill open spots');
  };

  return (
    <div className="space-y-4">
      {/* Output Tray Confirmation Card (when print was dispatched) */}
      {pendingPrintSheet && (
        <section
          role="status"
          aria-label="Confirm sheet printout"
          className="rounded-2xl border p-4 space-y-3"
          style={{
            backgroundColor: 'var(--accent-sage-soft)',
            borderColor: 'var(--accent-sage)',
          }}
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0"
              style={{ color: 'var(--accent-sage-ink)' }}
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p
                className="font-mono-stamp text-[11px] font-semibold uppercase tracking-wide"
                style={{ color: 'var(--accent-sage-ink)' }}
              >
                Check Your Output Tray
              </p>
              <h2
                className="font-serif-editorial text-[18px] font-semibold leading-snug"
                style={{ color: 'var(--ink-primary)' }}
              >
                Did your sheet print cleanly?
              </h2>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
                {pendingPrintSheet.message}
              </p>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={async () => {
                await confirmPendingPrint();
                setCraftStep(4);
              }}
              className="flex min-h-[52px] w-full items-center justify-center rounded-2xl px-4 text-[14.5px] font-bold text-white transition-transform active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent-sage)' }}
            >
              Yes, Mark Printed → Peel &amp; Wrap
            </button>

            <button
              type="button"
              onClick={dismissPendingPrint}
              className="flex min-h-[48px] w-full items-center justify-center rounded-2xl border px-4 text-[13.5px] font-semibold transition-colors hover:bg-[#FFFDF9] active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              Didn&apos;t Print Cleanly — Keep Sheet
            </button>
          </div>
        </section>
      )}

      {/* Printer Didn't Respond Recovery Card */}
      {printError && (
        <section
          role="alert"
          aria-label="Printer error"
          className="rounded-2xl border p-4 space-y-3"
          style={{
            backgroundColor: 'var(--accent-soft)',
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
                <h2
                  className="text-xs font-bold uppercase tracking-wide"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Printer Didn&apos;t Respond
                </h2>
                <p className="text-xs leading-snug" style={{ color: 'var(--ink-primary)' }}>
                  {printError} Your sheet spots and selected books were kept intact.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={clearPrintError}
              aria-label="Dismiss print error"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={downloadSheetPreview}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-white transition-transform active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Print File Instead</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={clearPrintError}
                className="flex min-h-[44px] items-center justify-center rounded-xl border px-3 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              >
                Try Printer Again
              </button>
              <button
                type="button"
                onClick={() => navigate('/workshop')}
                className="flex min-h-[44px] items-center justify-center rounded-xl border px-3 text-xs font-semibold"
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
        </section>
      )}

      {/* Sheet Map (LetterSlotGrid or Card4x6Preview) */}
      {sheetMode === '4x6' ? (
        <Card4x6Preview
          selectedBooks={sheetBooks}
          bookSizeMode={bookSizeMode}
          checkedBookIds={checkedBookIds}
          onCustomizeBook={onCustomizeBook}
          onProofSheet={handleProofSheet}
          onTapEmptySlot={handleTapEmptySlot}
        />
      ) : (
        <LetterSlotGrid
          mode={sheetMode}
          usedSlots={usedSlots}
          selectedBooks={sheetBooks}
          bookSizeMode={bookSizeMode}
          checkedBookIds={checkedBookIds}
          onCustomizeBook={onCustomizeBook}
          onProofSheet={handleProofSheet}
          onTapEmptySlot={handleTapEmptySlot}
          onToggleSlotUsed={toggleSlotUsed}
          onResetSheet={resetLetterSheet}
          onAutoExitPeelMode={() =>
            pushToast('Turned off Mark Peeled after break — tap stickers safely')
          }
        />
      )}

      {/* Physical Prep & Pre-Flight Safety Card */}
      <section
        aria-label="Physical prep and pre-flight check"
        className="rounded-2xl border p-4 space-y-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="space-y-1">
          <p className="text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
            Grab From Your Jar
          </p>
          <p
            className="font-serif-editorial text-[16.5px] font-semibold leading-snug"
            style={{ color: 'var(--ink-primary)' }}
          >
            {jarTally || 'Pick books in Step 1 first'}
          </p>
          <p className="text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
            ↑ Feed top edge first · Sticky side up
          </p>
        </div>

        <button
          type="button"
          aria-pressed={paperLoadedChecked}
          onClick={() => setPaperLoadedChecked((v) => !v)}
          className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left text-[13.5px] font-semibold transition-colors active:scale-[0.99]"
          style={{
            backgroundColor: paperLoadedChecked ? 'var(--accent-sage-soft)' : 'var(--bg-canvas)',
            borderColor: paperLoadedChecked ? 'var(--accent-sage)' : 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2"
            style={{
              backgroundColor: paperLoadedChecked ? 'var(--accent-sage)' : 'var(--bg-surface)',
              borderColor: paperLoadedChecked ? 'var(--accent-sage)' : 'var(--ink-secondary)',
              color: '#FFFDF9',
            }}
            aria-hidden="true"
          >
            {paperLoadedChecked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
          </span>
          <span>Yes, my {sheetCfg.shortPlainLabel} paper is loaded sticky side up</span>
        </button>

        <button
          type="button"
          disabled={!paperLoadedChecked || sheetBooks.length === 0 || isSending}
          onClick={handlePrint}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-[14.5px] font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-45"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {isSending
              ? 'Sending to Printer...'
              : `Send ${sheetBooks.length} Cover${sheetBooks.length === 1 ? '' : 's'} to Printer`}
          </span>
        </button>

        <button
          type="button"
          onClick={downloadSheetPreview}
          className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-secondary)',
          }}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Save Print File Instead</span>
        </button>
      </section>

      {/* Bottom Wizard Nav Row */}
      <div className="grid grid-cols-[1fr_1.4fr] gap-2.5">
        <button
          type="button"
          onClick={() => setCraftStep(2)}
          className="flex min-h-[50px] items-center justify-center rounded-2xl border px-3 text-[13.5px] font-semibold transition-colors hover:bg-[#FFFDF9] active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          ← Back
        </button>

        <button
          type="button"
          disabled={printedBooks.length === 0}
          onClick={() => setCraftStep(4)}
          className="flex min-h-[50px] items-center justify-center rounded-2xl border px-4 text-[13.5px] font-semibold transition-colors hover:bg-[#FFFDF9] active:scale-[0.98] disabled:opacity-45"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          Wrap Ready ({printedBooks.length}) →
        </button>
      </div>
    </div>
  );
};
