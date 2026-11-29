import React from 'react';
import { ArrowRight, Bookmark, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { type CraftLaneStep, useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import { formatPlainJarTally, SHEET_CONFIGS } from '../../utils/bookGeometry';

const STEP_LABELS: Record<CraftLaneStep, string> = {
  1: 'Pick Your Sheet',
  2: 'Quick Peek',
  3: 'Paper & Pre-Flight',
  4: 'Peel, Wrap & Pair',
};

export const RecoveryBookmarkCard: React.FC<{
  onResume?: (step: CraftLaneStep) => void;
}> = ({ onResume }) => {
  const navigate = useNavigate();
  const {
    recoveryBookmark,
    dismissRecoveryBookmark,
    setCraftStep,
    books,
    selectedPrintIds,
    sheetMode,
    bookSizeMode,
    nfcEnabled,
    openSlotCount,
  } = useStudio();

  if (!recoveryBookmark?.active) return null;

  const step = recoveryBookmark.step;
  const selectedBooks = selectedPrintIds
    .map((id) => books.find((b) => b.id === id && b.status === 'queued'))
    .filter((b): b is Book => Boolean(b));
  const printedBooks = books.filter((b) => b.status === 'printed');
  const queuedBooks = books.filter((b) => b.status === 'queued');

  const targetBooks =
    step === 4 && nfcEnabled
      ? printedBooks
      : selectedBooks.length > 0
        ? selectedBooks
        : queuedBooks.slice(0, Math.max(1, openSlotCount));

  const batchSummary =
    step === 4 && nfcEnabled
      ? `${printedBooks.length} printed cover${printedBooks.length === 1 ? '' : 's'} ready to wrap`
      : `${selectedBooks.length} cover${selectedBooks.length === 1 ? '' : 's'} staged for ${SHEET_CONFIGS[sheetMode].shortPlainLabel}`;

  const jarTally = formatPlainJarTally(targetBooks, bookSizeMode) || 'No blanks needed yet';

  const handleResume = () => {
    dismissRecoveryBookmark();
    if (onResume) {
      onResume(step);
    } else {
      setCraftStep(step);
      navigate('/print');
    }
  };

  return (
    <section
      aria-label="Where you left off"
      className="recovery-pulse rounded-2xl border-2 p-4 space-y-3"
      style={{
        backgroundColor: 'var(--accent-sage-soft)',
        borderColor: 'var(--accent-sage)',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div
            className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider"
            style={{ color: 'var(--accent-sage-ink)' }}
          >
            <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>WHERE YOU LEFT OFF</span>
          </div>
          <h2
            className="font-serif-editorial text-[17px] font-semibold leading-snug"
            style={{ color: 'var(--ink-primary)' }}
          >
            Step {step} of 4 · {STEP_LABELS[step]}
          </h2>
          {recoveryBookmark.note && (
            <p className="text-xs leading-snug" style={{ color: 'var(--accent-sage-ink)' }}>
              {recoveryBookmark.note}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={dismissRecoveryBookmark}
          aria-label="Dismiss resume card"
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-white/70 active:scale-95"
          style={{
            backgroundColor: 'rgba(255, 253, 249, 0.72)',
            color: 'var(--accent-sage-ink)',
          }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-1 text-[13px]" style={{ color: 'var(--ink-primary)' }}>
        <p>
          <span className="font-semibold">Batch:</span> {batchSummary}
        </p>
        <p>
          <span className="font-semibold">Grab from your jar:</span> {jarTally}
        </p>
      </div>

      <button
        type="button"
        onClick={handleResume}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold text-[#FFFDF9] transition-transform active:scale-[0.99]"
        style={{ backgroundColor: 'var(--accent-sage)' }}
      >
        <span>Resume Step {step}</span>
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
};
