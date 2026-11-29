import React from 'react';
import { Check, SlidersHorizontal } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type { BackCoverStyle, Book } from '../../types/book';
import { FlatWrapPreview } from './FlatWrapPreview';
import { formatPlainBlankLabel } from './CraftStepPick';

interface CraftStepPeekProps {
  sheetBooks: Book[];
  onOpenFullEditor: (bookId: string) => void;
}

const BACK_STYLE_OPTIONS: Array<{ id: BackCoverStyle; label: string }> = [
  { id: 'quote', label: 'Quote' },
  { id: 'bookplate', label: 'Bookplate' },
  { id: 'minimal', label: 'Minimal' },
];

export const CraftStepPeek: React.FC<CraftStepPeekProps> = ({
  sheetBooks,
  onOpenFullEditor,
}) => {
  const {
    craftPeekIndex,
    setCraftPeekIndex,
    setCraftStep,
    checkedBookIds,
    markBookChecked,
    customizeSpine,
    bookSizeMode,
    defaultBackCoverStyle,
  } = useStudio();

  if (sheetBooks.length === 0) {
    return (
      <section
        aria-label="No books picked yet"
        className="rounded-2xl border px-4 py-6 text-center space-y-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <h2
          className="font-serif-editorial text-[17px] font-semibold"
          style={{ color: 'var(--ink-primary)' }}
        >
          Pick at least 1 book first
        </h2>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
          Choose books in Step 1 so we can preview their spine colors and back covers.
        </p>
        <button
          type="button"
          onClick={() => setCraftStep(1)}
          className="flex min-h-[48px] w-full items-center justify-center rounded-2xl px-4 text-sm font-semibold text-white transition-transform active:scale-[0.98]"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          ← Back to Step 1
        </button>
      </section>
    );
  }

  const idx = Math.max(0, Math.min(sheetBooks.length - 1, craftPeekIndex));
  const book = sheetBooks[idx];
  const isChecked = checkedBookIds.includes(book.id);
  const activeBackStyle = book.backCoverStyle ?? defaultBackCoverStyle;
  const isLastBook = idx >= sheetBooks.length - 1;
  const blankLabel = formatPlainBlankLabel(book.thicknessTier, bookSizeMode);

  const handleLooksGood = () => {
    markBookChecked(book.id);
    if (!isLastBook) {
      setCraftPeekIndex(idx + 1);
    } else {
      setCraftStep(3);
    }
  };

  const handleSkipAll = () => {
    for (const b of sheetBooks) {
      markBookChecked(b.id);
    }
    setCraftStep(3);
  };

  const handleBack = () => {
    if (idx > 0) {
      setCraftPeekIndex(idx - 1);
    } else {
      setCraftStep(1);
    }
  };

  return (
    <div className="space-y-4">
      <section
        aria-label={`Quick peek for ${book.title}`}
        className="rounded-2xl border p-4 space-y-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {/* Top Metadata + Inspect/Checked Badge */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p
              className="font-mono-stamp text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: 'var(--ink-secondary)' }}
            >
              BOOK {idx + 1} OF {sheetBooks.length}
            </p>
            <h2
              className="font-serif-editorial mt-0.5 text-[18px] font-semibold leading-snug"
              style={{ color: 'var(--ink-primary)' }}
            >
              {book.title}
            </h2>
            <p className="mt-0.5 text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
              {book.author} · {blankLabel}
            </p>
          </div>

          <span
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
            style={{
              backgroundColor: isChecked ? 'var(--accent-sage-soft)' : 'var(--accent-soft)',
              color: isChecked ? 'var(--accent-sage-ink)' : 'var(--accent-primary)',
            }}
          >
            {isChecked ? (
              <>
                <span>Checked</span>
                <Check className="h-3 w-3" strokeWidth={2.8} aria-hidden="true" />
              </>
            ) : (
              <span>Inspect</span>
            )}
          </span>
        </div>

        {/* Real Flat Wrap Preview */}
        <FlatWrapPreview book={book} />

        {/* 4 Tactile 44x44px Spine Color Swatches */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold" style={{ color: 'var(--ink-primary)' }}>
              Spine Color
            </span>
            <button
              type="button"
              onClick={() => onOpenFullEditor(book.id)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: 'var(--ink-secondary)' }} aria-hidden="true" />
              <span>Full Wrap Editor</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            {book.paletteSwatches.slice(0, 4).map((swatch) => {
              const active = book.spineColor.toLowerCase() === swatch.toLowerCase();
              return (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Select spine color ${swatch}`}
                  aria-pressed={active}
                  onClick={() => customizeSpine(book.id, { spineColor: swatch })}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border-2 transition-transform active:scale-95"
                  style={{
                    backgroundColor: swatch,
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                    boxShadow: active ? '0 0 0 2px var(--accent-soft)' : 'none',
                  }}
                >
                  {active && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FFFDF9] text-[#241F1C]">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.8} aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3 Back Cover Style Pills */}
        <div className="space-y-2">
          <span className="block text-xs font-bold" style={{ color: 'var(--ink-primary)' }}>
            Back Cover Style
          </span>
          <div className="grid grid-cols-3 gap-2">
            {BACK_STYLE_OPTIONS.map((opt) => {
              const active = activeBackStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => customizeSpine(book.id, { backCoverStyle: opt.id })}
                  className="flex min-h-[44px] items-center justify-center rounded-xl border px-2 text-xs font-semibold transition-colors active:scale-[0.98]"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                    color: active ? 'var(--accent-primary)' : 'var(--ink-primary)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary Sage CTA + Skip All */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={handleLooksGood}
            className="flex min-h-[52px] w-full items-center justify-center rounded-2xl px-4 text-[14.5px] font-bold text-white transition-transform active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent-sage)' }}
          >
            {isLastBook ? 'Looks Good → Continue to Paper' : 'Looks Good → Next Book'}
          </button>

          <button
            type="button"
            onClick={handleSkipAll}
            className="flex min-h-[48px] w-full items-center justify-center rounded-2xl border px-4 text-[13.5px] font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            Skip All &amp; Use Auto-Style →
          </button>
        </div>
      </section>

      {/* Bottom Wizard Nav Row */}
      <div className="grid grid-cols-[1fr_1.4fr] gap-2.5">
        <button
          type="button"
          onClick={handleBack}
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
          onClick={() => setCraftStep(3)}
          className="flex min-h-[50px] items-center justify-center rounded-2xl px-4 text-[14px] font-bold text-white transition-transform active:scale-[0.98]"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          Continue →
        </button>
      </div>
    </div>
  );
};
