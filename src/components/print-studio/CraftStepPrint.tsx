import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Eye,
  Plus,
  Printer,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { Book, ThicknessTier } from '../../types/book';
import { formatPlainJarTally, getEffectiveTier, SHEET_CONFIGS } from '../../utils/bookGeometry';
import { BottomSheet } from '../layout/BottomSheet';
import { QuickAddSheet } from '../shelf/QuickAddSheet';
import { Card4x6Preview } from './Card4x6Preview';
import { formatPlainBlankLabel, MiniSpineCoverThumb } from './CraftStepPick';
import { LetterSlotGrid } from './LetterSlotGrid';

interface CraftStepPrintProps {
  sheetBooks: Book[];
  printedBooks: Book[];
  queuedBooks: Book[];
  overflowCount: number;
  onCustomizeBook: (book: Book) => void;
}

const MiniBlankBadgeIcon: React.FC<{ tier: ThicknessTier }> = ({ tier }) => {
  if (tier === 'thin') {
    return (
      <svg width="14" height="20" viewBox="0 0 14 20" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="8" height="16" rx="1.8" fill="#FFFDF9" stroke="#3D4E40" strokeWidth="1.3" />
        <rect x="2" y="2" width="2.8" height="16" rx="1.2" fill="#5E7261" />
        <path d="M8.5 4.5 V15.5" stroke="#E5DCCB" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (tier === 'brick') {
    return (
      <svg width="19" height="20" viewBox="0 0 19 20" fill="none" aria-hidden="true">
        <rect x="1.5" y="2" width="15" height="16" rx="2.2" fill="#FFFDF9" stroke="#3D4E40" strokeWidth="1.3" />
        <rect x="1.5" y="2" width="5.5" height="16" rx="1.6" fill="#3D4E40" />
        <path d="M12.5 4 V16 M14.2 4 V16" stroke="#E5DCCB" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="16" height="20" viewBox="0 0 16 20" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="11" height="16" rx="2" fill="#FFFDF9" stroke="#3D4E40" strokeWidth="1.3" />
      <rect x="2" y="2" width="4.2" height="16" rx="1.4" fill="#B85D3B" fillOpacity="0.88" />
      <path d="M10.5 4.2 V15.8" stroke="#E5DCCB" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
};

export const CraftStepPrint: React.FC<CraftStepPrintProps> = ({
  sheetBooks,
  printedBooks,
  queuedBooks,
  overflowCount,
  onCustomizeBook,
}) => {
  const navigate = useNavigate();
  const {
    books,
    usedSlots,
    sheetMode,
    labelFinish,
    openSlotCount,
    selectedPrintIds,
    checkedBookIds,
    togglePrintSelection,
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
    setCraftPeekIndex,
    setCraftStep,
  } = useStudio();

  const [paperLoadedChecked, setPaperLoadedChecked] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [fillSheetOpen, setFillSheetOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  // Reset the sticky-side-up safety confirmation whenever sheet paper or finish changes
  useEffect(() => {
    setPaperLoadedChecked(false);
  }, [sheetMode, labelFinish]);

  const sheetCfg = SHEET_CONFIGS[sheetMode];
  const safetyCheckboxCopy =
    labelFinish === 'plain'
      ? `Yes, my ${sheetCfg.shortPlainLabel} paper is loaded sticky side up`
      : `Yes, my ${sheetCfg.shortPlainLabel} ${labelFinish} paper is loaded sticky side up`;
  const jarTally = formatPlainJarTally(sheetBooks, bookSizeMode);
  const openSpotsRemaining = Math.max(0, openSlotCount - sheetBooks.length);

  const pendingBooks = useMemo(() => {
    if (pendingPrintSheet?.bookIds?.length) {
      const byId = new Map(books.map((b) => [b.id, b]));
      const resolved = pendingPrintSheet.bookIds
        .map((id) => byId.get(id))
        .filter((b): b is Book => Boolean(b));
      if (resolved.length > 0) return resolved;
    }
    return sheetBooks;
  }, [books, pendingPrintSheet, sheetBooks]);

  const blankTallyItems = useMemo(() => {
    const counts: Record<ThicknessTier, number> = { standard: 0, thin: 0, brick: 0 };
    pendingBooks.forEach((b) => {
      const tier = getEffectiveTier(b.thicknessTier, bookSizeMode);
      counts[tier] += 1;
    });
    return (
      [
        { key: 'standard', label: 'Regular' },
        { key: 'thin', label: 'Thin' },
        { key: 'brick', label: 'Thick' },
      ] as const
    )
      .filter((t) => counts[t.key] > 0)
      .map((t) => ({ ...t, count: counts[t.key] }));
  }, [bookSizeMode, pendingBooks]);

  const unpickedQueued = useMemo(
    () => queuedBooks.filter((b) => !selectedPrintIds.includes(b.id)),
    [queuedBooks, selectedPrintIds]
  );

  const firstUncheckedIdx = useMemo(
    () => sheetBooks.findIndex((b) => !checkedBookIds.includes(b.id)),
    [checkedBookIds, sheetBooks]
  );

  const uncheckedCount = useMemo(
    () => sheetBooks.filter((b) => !checkedBookIds.includes(b.id)).length,
    [checkedBookIds, sheetBooks]
  );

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
    if (openSpotsRemaining > 0) {
      setFillSheetOpen(true);
    } else {
      setCraftStep(1);
      pushToast('This sheet is full — remove a book in Step 1 or start a fresh sheet');
    }
  };

  return (
    <div className="space-y-4">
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
      <div className="space-y-2.5">
        {sheetMode === '4x6' ? (
          <Card4x6Preview
            selectedBooks={sheetBooks}
            bookSizeMode={bookSizeMode}
            checkedBookIds={checkedBookIds}
            overflowCount={overflowCount}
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
            overflowCount={overflowCount}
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

        {openSpotsRemaining > 0 && (
          <button
            type="button"
            onClick={() => setFillSheetOpen(true)}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed px-4 text-xs font-semibold transition-colors hover:bg-[#FFFDF9] active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--accent-primary)',
              color: 'var(--accent-primary)',
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Another Book</span>
          </button>
        )}
      </div>

      {/* Unproofed covers inline cue */}
      {uncheckedCount > 0 && (
        <button
          type="button"
          onClick={() => {
            setCraftPeekIndex(firstUncheckedIdx >= 0 ? firstUncheckedIdx : 0);
            setCraftStep(2);
          }}
          className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-left text-xs font-semibold transition-transform active:scale-[0.99]"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'rgba(184, 93, 59, 0.35)',
            color: 'var(--accent-primary)',
          }}
        >
          <span className="flex items-center gap-2">
            <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {uncheckedCount} cover{uncheckedCount === 1 ? '' : 's'} not peeked yet — Quick Peek →
            </span>
          </span>
        </button>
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
          <span>{safetyCheckboxCopy}</span>
        </button>

        <button
          type="button"
          disabled={!paperLoadedChecked || sheetBooks.length === 0 || isSending || Boolean(pendingPrintSheet)}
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

      {/* Inline "Fill Open Spot" Sheet */}
      <BottomSheet
        open={fillSheetOpen}
        onClose={() => setFillSheetOpen(false)}
        title="Fill Open Spot"
        subtitle={`${openSpotsRemaining} open spot${openSpotsRemaining === 1 ? '' : 's'} left on your ${sheetCfg.shortPlainLabel} sheet`}
      >
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => {
              setFillSheetOpen(false);
              setQuickAddOpen(true);
            }}
            className="flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-bold text-white transition-transform active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add a Brand-New Book</span>
          </button>

          {unpickedQueued.length > 0 ? (
            <div className="space-y-2">
              <p
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Waiting on Your Shelf ({unpickedQueued.length})
              </p>
              <div className="space-y-2">
                {unpickedQueued.map((book) => (
                  <div
                    key={book.id}
                    className="flex min-h-[72px] items-center justify-between gap-2.5 rounded-2xl border px-3 py-2"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <MiniSpineCoverThumb book={book} />
                      <div className="min-w-0 flex-1">
                        <p
                          className="font-serif-editorial truncate text-[14px] font-semibold leading-snug"
                          style={{ color: 'var(--ink-primary)' }}
                        >
                          {book.title}
                        </p>
                        <p
                          className="truncate text-xs leading-snug"
                          style={{ color: 'var(--ink-secondary)' }}
                        >
                          {book.author}
                        </p>
                        <p
                          className="font-mono-stamp mt-0.5 text-[10.5px] leading-none"
                          style={{ color: 'var(--ink-secondary)' }}
                        >
                          {formatPlainBlankLabel(book.thicknessTier, bookSizeMode)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        togglePrintSelection(book.id);
                        setFillSheetOpen(false);
                      }}
                      className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-xl px-3.5 text-xs font-bold text-white transition-transform active:scale-[0.97]"
                      style={{ backgroundColor: 'var(--accent-sage)' }}
                    >
                      Add to Sheet
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p
              className="rounded-2xl border px-4 py-3 text-center text-xs"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              No other waiting books right now — add a brand-new book above!
            </p>
          )}
        </div>
      </BottomSheet>

      <QuickAddSheet
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        doneLabel="Done & Return to Sheet"
        craftMode
      />

      {/* Required Output Tray Print Confirmation Overlay */}
      <BottomSheet
        open={Boolean(pendingPrintSheet)}
        onClose={() => {}}
        dismissible={false}
        headerAlign="center"
        title="Did your sheet print cleanly?"
        subtitle="Check the output tray before peeling"
      >
        <div className="space-y-3.5">
          <div
            role="status"
            className="flex flex-col items-center gap-3 rounded-[18px] border px-3.5 pt-[18px] pb-4"
            style={{
              background: 'linear-gradient(180deg, var(--accent-sage-soft) 0%, #F7F2E7 100%)',
              borderColor: 'rgba(94, 114, 97, 0.26)',
            }}
          >
            <svg
              width="112"
              height="98"
              viewBox="0 0 112 98"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <circle cx="52" cy="49" r="40" fill="#FFFDF9" fillOpacity="0.9" stroke="#E5DCCB" strokeWidth="1" />
              <ellipse cx="51" cy="89.5" rx="27" ry="3.4" fill="#E5DCCB" fillOpacity="0.72" />
              <ellipse cx="89" cy="88.5" rx="12.5" ry="2.6" fill="#E5DCCB" fillOpacity="0.65" />

              {/* Jar interior warm tint */}
              <path
                d="M35 23 H67 V28 C67 31 77 33 77 41 V78 C77 83.5 72.5 88 67 88 H35 C29.5 88 25 83.5 25 78 V41 C25 33 35 31 35 28 Z"
                fill="#F6F2E9"
                fillOpacity="0.72"
              />

              {/* Tumbled miniature 3D-printed ivory book blanks inside the jar */}
              <g transform="rotate(-14 38 66)">
                <rect x="33" y="51" width="9" height="29" rx="1.8" fill="#FFFDF9" stroke="#3D4E40" strokeWidth="1.2" />
                <rect x="33" y="51" width="3" height="29" rx="1.2" fill="#5E7261" />
                <path d="M39.5 53.5 V77.5" stroke="#E5DCCB" strokeWidth="1.2" strokeLinecap="round" />
              </g>

              <g transform="rotate(6 52 58)">
                <rect x="45" y="42" width="13" height="32" rx="2" fill="#FFFDF9" stroke="#3D4E40" strokeWidth="1.2" />
                <rect x="45" y="42" width="4.4" height="32" rx="1.4" fill="#B85D3B" fillOpacity="0.86" />
                <path d="M54.5 44.5 V71.5" stroke="#E5DCCB" strokeWidth="1.7" strokeLinecap="round" />
              </g>

              <g transform="rotate(19 63 67)">
                <rect x="55" y="53" width="15" height="27" rx="2.2" fill="#FFFDF9" stroke="#3D4E40" strokeWidth="1.2" />
                <rect x="55" y="53" width="5.2" height="27" rx="1.6" fill="#3D4E40" />
                <path d="M65.8 55 V78 M67.6 55 V78" stroke="#E5DCCB" strokeWidth="1.3" strokeLinecap="round" />
              </g>

              <g transform="rotate(-48 48 77)">
                <rect x="42" y="68" width="11" height="21" rx="1.8" fill="#F6F2E9" stroke="#3D4E40" strokeWidth="1.15" />
                <rect x="42" y="68" width="3.5" height="21" rx="1.2" fill="#5E7261" />
                <path d="M50 70.5 V86.5" stroke="#E5DCCB" strokeWidth="1.4" strokeLinecap="round" />
              </g>

              <g transform="rotate(-8 48 44)">
                <rect x="43" y="38" width="9" height="17" rx="1.6" fill="#FFFDF9" stroke="#3D4E40" strokeWidth="1.1" />
                <path d="M49 40 V53" stroke="#E5DCCB" strokeWidth="1.3" strokeLinecap="round" />
              </g>

              {/* Glass jar contour & neck collar */}
              <path
                d="M35 23 H67 V28 C67 31 77 33 77 41 V78 C77 83.5 72.5 88 67 88 H35 C29.5 88 25 83.5 25 78 V41 C25 33 35 31 35 28 Z"
                fill="#FFFDF9"
                fillOpacity="0.16"
                stroke="#5E7261"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <rect x="32" y="16.5" width="38" height="6.8" rx="3.4" fill="#FFFDF9" fillOpacity="0.78" stroke="#5E7261" strokeWidth="1.75" />
              <path d="M35 26 H67" stroke="#5E7261" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />

              {/* Curved translucent glass highlight sheen */}
              <path d="M30.2 41 C30.4 36.6 34 34.4 36.2 33" stroke="#FFFDF9" strokeWidth="2.4" strokeLinecap="round" opacity="0.95" />
              <path d="M30.2 47 V74.5" stroke="#FFFDF9" strokeWidth="2.4" strokeLinecap="round" opacity="0.88" />
              <path d="M71.5 45 V62" stroke="#FFFDF9" strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />

              {/* Tilted warm wooden/cork lid beside jar base */}
              <g transform="translate(88 81) rotate(-14)">
                <path
                  d="M-11.5 -3 H11.5 L9.6 6.2 C9.6 7.3 7.8 8.3 0 8.3 C-7.8 8.3 -9.6 7.3 -9.6 6.2 Z"
                  fill="#D4A383"
                  stroke="#3D4E40"
                  strokeWidth="1.35"
                  strokeLinejoin="round"
                />
                <ellipse cx="0" cy="-3" rx="12" ry="3.1" fill="#E8C7AE" stroke="#3D4E40" strokeWidth="1.35" />
                <path d="M-5.5 2.4 H4.5" stroke="#B85D3B" strokeWidth="1" strokeLinecap="round" opacity="0.7" />
              </g>

              {/* Two delicate 4-point editorial sparkles near the rim */}
              <path d="M85 15 L86.5 20 L91.5 21.5 L86.5 23 L85 28 L83.5 23 L78.5 21.5 L83.5 20 Z" fill="#B85D3B" />
              <path d="M16 22 L17.1 25.6 L20.7 26.7 L17.1 27.8 L16 31.4 L14.9 27.8 L11.3 26.7 L14.9 25.6 Z" fill="#5E7261" />
            </svg>

            <div
              aria-label={
                blankTallyItems.length > 0
                  ? `Blanks needed: ${blankTallyItems.map((t) => `${t.count} ${t.label}`).join(', ')}`
                  : 'Blanks needed'
              }
              className="flex flex-wrap justify-center gap-2"
            >
              {blankTallyItems.map((t) => (
                <span
                  key={t.key}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 shadow-[0_1px_3px_rgba(36,31,28,0.06)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'rgba(94, 114, 97, 0.28)',
                  }}
                >
                  <MiniBlankBadgeIcon tier={t.key} />
                  <span
                    className="font-serif-editorial text-[14.5px] font-bold leading-none"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {t.count}
                  </span>
                  <span
                    className="text-[12.5px] font-semibold leading-none"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {t.label}
                  </span>
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={dismissPendingPrint}
                className="flex min-h-[50px] items-center justify-center rounded-2xl border px-4 text-[13.5px] font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              >
                Didn&apos;t Print
              </button>

              <button
                type="button"
                onClick={async () => {
                  await confirmPendingPrint();
                  setCraftStep(4);
                }}
                className="flex min-h-[50px] items-center justify-center rounded-2xl px-4 text-[14.5px] font-bold text-white transition-transform active:scale-[0.98]"
                style={{ backgroundColor: 'var(--accent-sage)' }}
              >
                Yes
              </button>
            </div>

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
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};
