import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Nfc, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import {
  buildTagUrl,
  getNextAvailableTagId,
  getWebNfcCapability,
  writeUrlToNfcTag,
  type WebNfcCapability,
} from '../../utils/webNfc';
import { NfcWriteSheet, type NfcWriteState } from '../common/NfcWriteSheet';
import { BottomSheet } from '../layout/BottomSheet';
import { formatPlainBlankLabel, MiniSpineCoverThumb } from './CraftStepPick';

interface CraftStepWrapProps {
  printedBooks: Book[];
  queuedCount: number;
}

function normalizeTagNumber(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '').slice(0, 3);
  if (!digits) return '';
  return digits.padStart(3, '0');
}

export const CraftStepWrap: React.FC<CraftStepWrapProps> = ({
  printedBooks,
  queuedCount,
}) => {
  const navigate = useNavigate();
  const tagInputId = useId();
  const {
    nfcEnabled,
    bookSizeMode,
    updateBook,
    claimNfcTag,
    nfcBindings,
    craftCompletedSessionCount,
    incrementCraftSessionCount,
    pushToast,
    setCraftStep,
  } = useStudio();

  const [tagSheetOpen, setTagSheetOpen] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [isSavingTag, setIsSavingTag] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [writeState, setWriteState] = useState<NfcWriteState>('idle');
  const [writeError, setWriteError] = useState<string | null>(null);
  const [writeSheetOpen, setWriteSheetOpen] = useState(false);
  const [pendingTagId, setPendingTagId] = useState('001');
  const [sheetCapability, setSheetCapability] = useState<WebNfcCapability>(() =>
    getWebNfcCapability()
  );
  const [activeWriteBook, setActiveWriteBook] = useState<Book | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const currentBook = printedBooks[0];
  const nextTagId = getNextAvailableTagId(nfcBindings, currentBook?.nfcTagId);

  const handleShelveBook = async (bookToShelve: Book) => {
    const prevStatus = bookToShelve.status;
    const prevLocation = bookToShelve.shelfLocation;
    const nextLocation = `${bookToShelve.finishYear} Top Ledge`;

    await updateBook(bookToShelve.id, {
      status: 'shelved',
      shelfLocation: nextLocation,
    });
    incrementCraftSessionCount();

    pushToast(`Shelved "${bookToShelve.title}" on your bookcase`, {
      tone: 'sage',
      durationMs: 5000,
      action: {
        label: 'Undo',
        onClick: async () => {
          await updateBook(bookToShelve.id, {
            status: prevStatus,
            shelfLocation: prevLocation,
          });
          pushToast(`Returned "${bookToShelve.title}" to Wrap tray`);
        },
      },
    });
  };

  const handleShelveCurrent = async () => {
    if (!currentBook) return;
    await handleShelveBook(currentBook);
  };

  const handleCancelWrite = () => {
    abortControllerRef.current?.abort();
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setWriteState('idle');
    setWriteError(null);
    setWriteSheetOpen(false);
    setActiveWriteBook(null);
  };

  const beginPhysicalTagWrite = async (targetTagId: string, targetBook?: Book) => {
    const bookToWrite = targetBook ?? currentBook;
    if (!bookToWrite) return;

    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    const cap = getWebNfcCapability();
    setSheetCapability(cap);
    setActiveWriteBook(bookToWrite);
    setPendingTagId(targetTagId);
    setWriteError(null);
    setWriteSheetOpen(true);

    if (cap !== 'supported') {
      setWriteState('idle');
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setWriteState('writing');

    try {
      await writeUrlToNfcTag(buildTagUrl(targetTagId), controller.signal);
      if (controller.signal.aborted) return;
      await claimNfcTag(targetTagId, bookToWrite.id);
      incrementCraftSessionCount();
      setWriteState('success');
      closeTimerRef.current = window.setTimeout(() => {
        setWriteSheetOpen(false);
        setWriteState('idle');
        setWriteError(null);
        setActiveWriteBook(null);
      }, 650);
    } catch (err) {
      const isAbort =
        controller.signal.aborted ||
        (err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name?: string }).name === 'AbortError');
      if (isAbort) {
        setWriteState('idle');
        setWriteError(null);
        setWriteSheetOpen(false);
        setActiveWriteBook(null);
        return;
      }
      setWriteState('error');
      setWriteError(err instanceof Error ? err.message : 'Could not write NFC tag');
    }
  };

  const nfcWriteSheetNode = (
    <NfcWriteSheet
      open={writeSheetOpen}
      book={activeWriteBook ?? currentBook ?? null}
      tagId={pendingTagId || nextTagId}
      capability={sheetCapability}
      writeState={writeState}
      errorMessage={writeError}
      onStartWrite={() => {
        void beginPhysicalTagWrite(pendingTagId || nextTagId, activeWriteBook ?? currentBook);
      }}
      onCancelWrite={handleCancelWrite}
      onClose={() => {
        setWriteSheetOpen(false);
        setWriteState('idle');
        setWriteError(null);
        setActiveWriteBook(null);
      }}
      onSkipWithoutTag={async () => {
        const target = activeWriteBook ?? currentBook;
        setWriteSheetOpen(false);
        setWriteState('idle');
        setWriteError(null);
        setActiveWriteBook(null);
        if (target) {
          await handleShelveBook(target);
        }
      }}
    />
  );

  if (printedBooks.length === 0) {
    return (
      <>
        <section
          aria-label="Wrapping session complete"
          className="rounded-2xl border px-4 py-6 text-center space-y-4"
          style={{
            backgroundColor: 'var(--accent-sage-soft)',
            borderColor: 'var(--accent-sage)',
          }}
        >
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FFFDF9]"
            style={{ color: 'var(--accent-sage-ink)' }}
            aria-hidden="true"
          >
            <Sparkles className="h-6 w-6" />
          </div>

          <div className="space-y-1">
            <h2
              className="font-serif-editorial text-[21px] font-semibold"
              style={{ color: 'var(--ink-primary)' }}
            >
              All Wrapped &amp; Shelved!
            </h2>
            <p className="text-[13.5px] leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
              {craftCompletedSessionCount > 0
                ? `You finished ${craftCompletedSessionCount} miniature book${craftCompletedSessionCount === 1 ? '' : 's'} this session.`
                : 'Every printed cover is wrapped and resting on your bookcase.'}
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => navigate('/shelf')}
              className="flex min-h-[50px] w-full items-center justify-center rounded-2xl px-4 text-[14.5px] font-bold text-white transition-transform active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent-sage)' }}
            >
              Admire My Bookcase →
            </button>

            {queuedCount > 0 && (
              <button
                type="button"
                onClick={() => setCraftStep(1)}
                className="flex min-h-[48px] w-full items-center justify-center rounded-2xl border px-4 text-[13.5px] font-semibold transition-colors hover:bg-[#FFFDF9] active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              >
                Start Another Sheet ({queuedCount} waiting)
              </button>
            )}
          </div>
        </section>

        {nfcWriteSheetNode}
      </>
    );
  }

  const remainingAfter = printedBooks.length - 1;
  const blankLabel = formatPlainBlankLabel(currentBook.thicknessTier, bookSizeMode);
  const normalizedTag = normalizeTagNumber(tagInput);
  const isTagValid = normalizedTag.length === 3 && Number(normalizedTag) >= 1;
  const existingOwnerId = isTagValid ? nfcBindings[normalizedTag] : undefined;

  const handlePairTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isTagValid || isSavingTag) return;
    setIsSavingTag(true);
    try {
      await claimNfcTag(normalizedTag, currentBook.id);
      incrementCraftSessionCount();
      setTagInput('');
      setTagSheetOpen(false);
    } finally {
      setIsSavingTag(false);
    }
  };

  return (
    <div className="space-y-4">
      <section
        aria-label={`Wrap ${currentBook.title}`}
        className="rounded-2xl border p-4 space-y-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className="font-mono-stamp text-[11.5px] font-semibold uppercase tracking-wide"
            style={{ color: 'var(--accent-sage-ink)' }}
          >
            WRAP 1 OF {printedBooks.length}
          </span>
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-sage-soft)',
              color: 'var(--accent-sage-ink)',
            }}
          >
            {printedBooks.length} left in tray
          </span>
        </div>

        <div className="flex items-center gap-3">
          <MiniSpineCoverThumb book={currentBook} />
          <div className="min-w-0 flex-1">
            <h2
              className="font-serif-editorial text-[19px] font-semibold leading-snug"
              style={{ color: 'var(--ink-primary)' }}
            >
              {currentBook.title}
            </h2>
            <p className="mt-0.5 text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
              {currentBook.author}
            </p>
          </div>
        </div>

        {/* Calm numbered physical craft instructions */}
        <ol
          className="rounded-2xl border p-3.5 space-y-2 text-[13px] leading-relaxed"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          <li>
            <strong>1. Grab from your jar:</strong> 1 {blankLabel}
          </li>
          <li style={{ color: 'var(--ink-secondary)' }}>
            <strong style={{ color: 'var(--ink-primary)' }}>2. Crease tip:</strong> Line up the
            spine crease first, smooth the front cover flat, then wrap the back flap.
          </li>
          {nfcEnabled && (
            <li style={{ color: 'var(--accent-sage-ink)' }}>
              <strong>3. Write tag:</strong> Stick a blank NFC tag inside the back cover, tap Write
              NFC Tag below, then hold it to the back of your phone.
            </li>
          )}
        </ol>

        {nfcEnabled ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                void beginPhysicalTagWrite(nextTagId, currentBook);
              }}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-[14.5px] font-bold text-white transition-transform active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent-sage)' }}
            >
              <Nfc className="h-4 w-4" aria-hidden="true" />
              <span>Write NFC Tag &amp; Put on Shelf</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleShelveCurrent}
                className="flex min-h-[44px] items-center justify-center rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-secondary)',
                }}
              >
                Shelve Without Tag
              </button>

              <button
                type="button"
                onClick={() => {
                  setTagInput('');
                  setTagSheetOpen(true);
                }}
                className="flex min-h-[44px] items-center justify-center rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-secondary)',
                }}
              >
                Pair Pre-Written #
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleShelveCurrent}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-[14.5px] font-bold text-white transition-transform active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent-sage)' }}
          >
            <span>Put on Shelf ✓</span>
          </button>
        )}

        {remainingAfter > 0 && (
          <p className="text-center text-xs" style={{ color: 'var(--ink-secondary)' }}>
            Next up: {printedBooks[1].title}
          </p>
        )}
      </section>

      {/* Bottom Wizard Nav Row */}
      <div className="grid grid-cols-[1fr_1.4fr] gap-2.5">
        <button
          type="button"
          onClick={() => setCraftStep(3)}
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
          onClick={() => navigate('/shelf')}
          className="flex min-h-[50px] items-center justify-center rounded-2xl border px-4 text-[13.5px] font-semibold transition-colors hover:bg-[#FFFDF9] active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          View Bookcase
        </button>
      </div>

      {/* Pair Specific Tag # Sheet */}
      <BottomSheet
        open={tagSheetOpen}
        onClose={() => setTagSheetOpen(false)}
        title="Pair Pre-Written #"
        subtitle={`Assign a sticker tag number to ${currentBook.title}`}
      >
        <form onSubmit={handlePairTag} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor={tagInputId}
              className="block text-xs font-semibold"
              style={{ color: 'var(--ink-primary)' }}
            >
              Tag Number (001–999)
            </label>
            <input
              id={tagInputId}
              type="text"
              inputMode="numeric"
              maxLength={3}
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
              placeholder="e.g. 042"
              className="font-mono-stamp min-h-[48px] w-full rounded-xl border px-3.5 text-base font-semibold tracking-wider"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            />
            {isTagValid && (
              <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                {existingOwnerId && existingOwnerId !== currentBook.id
                  ? `Tag #${normalizedTag} is currently paired to another book and will be reassigned.`
                  : `Ready to pair Tag #${normalizedTag} and shelve this book.`}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={!isTagValid || isSavingTag}
            className="flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-45"
            style={{ backgroundColor: 'var(--accent-sage)' }}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{isSavingTag ? 'Pairing Tag...' : 'Pair Tag & Put on Shelf'}</span>
          </button>
        </form>
      </BottomSheet>

      {nfcWriteSheetNode}
    </div>
  );
};
