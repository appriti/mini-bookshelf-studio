import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Wrench } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import { RecoveryBookmarkCard } from '../common/RecoveryBookmarkCard';
import { CraftStepPeek } from './CraftStepPeek';
import { CraftStepPick } from './CraftStepPick';
import { CraftStepPrint } from './CraftStepPrint';
import { CraftStepWrap } from './CraftStepWrap';
import { PaperModePill, PaperModeSheet } from './PaperModeToggle';
import { SpineCustomizerSheet } from './SpineCustomizerSheet';

type WizardStep = 1 | 2 | 3 | 4;

const STEP_LABELS: Record<WizardStep, string> = {
  1: 'Pick Your Sheet',
  2: 'Quick Peek',
  3: 'Paper & Pre-Flight',
  4: 'Peel, Wrap & Pair',
};

const WIZARD_STEPS: WizardStep[] = [1, 2, 3, 4];

export const PrintStudioScreen: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    books,
    sheetMode,
    openSlotCount,
    setSheetMode,
    selectedPrintIds,
    togglePrintSelection,
    coverFetchStatus,
    pushToast,
    craftStep,
    setCraftStep,
  } = useStudio();

  const rawQueryStep = searchParams.get('step');
  const queryStep: WizardStep | null =
    rawQueryStep === '1' ||
    rawQueryStep === '2' ||
    rawQueryStep === '3' ||
    rawQueryStep === '4'
      ? (Number(rawQueryStep) as WizardStep)
      : null;

  useEffect(() => {
    if (queryStep === null) return;
    if (craftStep !== queryStep) {
      setCraftStep(queryStep);
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('step');
    setSearchParams(nextParams, { replace: true });
  }, [craftStep, queryStep, searchParams, setCraftStep, setSearchParams]);

  const activeCraftStep: WizardStep = queryStep ?? craftStep;

  const [customizingBookId, setCustomizingBookId] = useState<string | null>(null);
  const [paperSheetOpen, setPaperSheetOpen] = useState(false);

  const queuedBooks = useMemo(() => books.filter((b) => b.status === 'queued'), [books]);
  const printedBooks = useMemo(() => books.filter((b) => b.status === 'printed'), [books]);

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

  const customizingBook = useMemo(
    () => books.find((b) => b.id === customizingBookId) ?? null,
    [books, customizingBookId]
  );

  return (
    <div className="flex min-h-full flex-col">
      <header
        className="sticky top-0 z-20 px-4 pt-3.5 pb-2.5 border-b backdrop-blur-sm space-y-1.5"
        style={{
          backgroundColor: 'rgba(246, 242, 233, 0.94)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1
              className="font-serif-editorial text-[22px] font-semibold tracking-tight leading-none"
              style={{ color: 'var(--ink-primary)' }}
            >
              Craft Lane
            </h1>
            <p
              className="font-mono-stamp mt-1 truncate text-[11px] leading-none"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Step {activeCraftStep} of 4 · {STEP_LABELS[activeCraftStep]}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {coverFetchStatus.running && (
              <span
                className="inline-flex min-h-[36px] items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold"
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
            <button
              type="button"
              onClick={() => navigate('/workshop')}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors hover:bg-[#F2E2DA]/40 active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              <Wrench className="h-3.5 w-3.5" style={{ color: 'var(--ink-secondary)' }} aria-hidden="true" />
              <span>Workshop</span>
            </button>
          </div>
        </div>

        {/* Progress Row + Active Paper Pill */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1" role="group" aria-label="Wizard progress">
            {WIZARD_STEPS.map((stepNum) => {
              const isCurrent = stepNum === activeCraftStep;
              const isDone = stepNum < activeCraftStep;
              return (
                <button
                  key={stepNum}
                  type="button"
                  onClick={() => setCraftStep(stepNum)}
                  aria-label={`Step ${stepNum}: ${STEP_LABELS[stepNum]}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`flex min-h-[44px] items-center justify-center ${
                    isCurrent ? 'min-w-[44px]' : 'min-w-[34px]'
                  }`}
                >
                  <span
                    className={`block h-2 rounded-full transition-all ${
                      isCurrent ? 'w-10' : 'w-7'
                    }`}
                    style={{
                      backgroundColor: isCurrent
                        ? 'var(--accent-primary)'
                        : isDone
                          ? 'var(--accent-sage)'
                          : 'var(--border-hairline)',
                    }}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          <PaperModePill mode={sheetMode} onClick={() => setPaperSheetOpen(true)} />
        </div>
      </header>

      <div className="flex-1 px-4 py-4 space-y-4">
        <RecoveryBookmarkCard onResume={(step) => setCraftStep(step)} />

        {activeCraftStep === 1 && (
          <CraftStepPick
            queuedBooks={queuedBooks}
            printedBooks={printedBooks}
            selectedBooks={selectedBooks}
            sheetBooks={sheetBooks}
          />
        )}

        {activeCraftStep === 2 && (
          <CraftStepPeek
            sheetBooks={sheetBooks}
            onOpenFullEditor={(bookId) => setCustomizingBookId(bookId)}
          />
        )}

        {activeCraftStep === 3 && (
          <CraftStepPrint
            sheetBooks={sheetBooks}
            printedBooks={printedBooks}
            queuedBooks={queuedBooks}
            overflowCount={Math.max(0, selectedBooks.length - openSlotCount)}
            onCustomizeBook={(book) => setCustomizingBookId(book.id)}
          />
        )}

        {activeCraftStep === 4 && (
          <CraftStepWrap
            printedBooks={printedBooks}
            queuedCount={queuedBooks.length}
          />
        )}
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
