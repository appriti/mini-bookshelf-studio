import React, { useId, useState } from 'react';
import { Check, Nfc, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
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

  if (printedBooks.length === 0) {
    return (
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
    );
  }

  const currentBook = printedBooks[0];
  const remainingAfter = printedBooks.length - 1;
  const blankLabel = formatPlainBlankLabel(currentBook.thicknessTier, bookSizeMode);
  const normalizedTag = normalizeTagNumber(tagInput);
  const isTagValid = normalizedTag.length === 3 && Number(normalizedTag) >= 1;
  const existingOwnerId = isTagValid ? nfcBindings[normalizedTag] : undefined;

  const handleShelveCurrent = async () => {
    const prevStatus = currentBook.status;
    const prevLocation = currentBook.shelfLocation;
    const nextLocation = `${currentBook.finishYear} Top Ledge`;

    await updateBook(currentBook.id, {
      status: 'shelved',
      shelfLocation: nextLocation,
    });
    incrementCraftSessionCount();

    pushToast(`Shelved "${currentBook.title}" on your bookcase`, {
      tone: 'sage',
      durationMs: 5000,
      action: {
        label: 'Undo',
        onClick: async () => {
          await updateBook(currentBook.id, {
            status: prevStatus,
            shelfLocation: prevLocation,
          });
          pushToast(`Returned "${currentBook.title}" to Wrap tray`);
        },
      },
    });
  };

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
              <strong>3. Pair tag:</strong> Stick an NFC tag inside the back cover
            </li>
          )}
        </ol>

        <div className="space-y-2">
          <button
            type="button"
            onClick={handleShelveCurrent}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-[14.5px] font-bold text-white transition-transform active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent-sage)' }}
          >
            {nfcEnabled && <Nfc className="h-4 w-4" aria-hidden="true" />}
            <span>{nfcEnabled ? 'Tap Book / Put on Shelf ✓' : 'Put on Shelf ✓'}</span>
          </button>

          {nfcEnabled && (
            <button
              type="button"
              onClick={() => {
                setTagInput('');
                setTagSheetOpen(true);
              }}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              Pair Specific Tag #
            </button>
          )}
        </div>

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
        title="Pair Specific Tag #"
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
    </div>
  );
};
