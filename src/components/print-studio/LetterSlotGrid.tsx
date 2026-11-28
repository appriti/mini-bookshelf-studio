import React, { useMemo } from 'react';
import { RefreshCw } from 'lucide-react';
import type { Book } from '../../types/book';
import { SHEET_CONFIGS } from '../../utils/bookGeometry';
import { BookCoverArt } from '../common/BookCoverArt';

interface LetterSlotGridProps {
  mode: 'avery-94237' | 'letter-10up';
  usedSlots: number[];
  selectedBooks: Book[];
  previewBookId?: string | null;
  onSelectPreview?: (bookId: string) => void;
  onToggleSlotUsed: (slotIdx: number) => void;
  onResetSheet: () => void;
}

export const LetterSlotGrid: React.FC<LetterSlotGridProps> = ({
  mode,
  usedSlots,
  selectedBooks,
  previewBookId,
  onSelectPreview,
  onToggleSlotUsed,
  onResetSheet,
}) => {
  const cfg = SHEET_CONFIGS[mode];
  const slots = useMemo(() => Array.from({ length: cfg.capacity }, (_, i) => i), [cfg.capacity]);

  // Place selected books into open slots top-to-bottom
  const assignedMap = useMemo(() => {
    const map = new Map<number, Book>();
    let bookIdx = 0;
    for (const slotIdx of slots) {
      if (!usedSlots.includes(slotIdx) && bookIdx < selectedBooks.length) {
        map.set(slotIdx, selectedBooks[bookIdx]);
        bookIdx += 1;
      }
    }
    return map;
  }, [selectedBooks, slots, usedSlots]);

  const openSlotsCount = slots.filter((i) => !usedSlots.includes(i)).length;
  const overflowCount = Math.max(0, selectedBooks.length - openSlotsCount);

  return (
    <section
      className="rounded-2xl border p-3.5 space-y-3"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
            {cfg.label} Sheet Map
          </h3>
          <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
            {openSlotsCount} of {cfg.capacity} labels open • Tap a slot to mark used
          </p>
        </div>

        {usedSlots.length === 0 ? (
          <span
            className="inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium"
            style={{
              backgroundColor: 'rgba(94, 114, 97, 0.1)',
              borderColor: 'rgba(94, 114, 97, 0.25)',
              color: 'var(--accent-sage)',
            }}
          >
            Fresh Sheet ✓
          </span>
        ) : (
          <button
            type="button"
            onClick={onResetSheet}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[#F2E2DA]/60"
            style={{
              borderColor: 'var(--border-hairline)',
              color: 'var(--accent-primary)',
            }}
          >
            <RefreshCw className="h-3 w-3" />
            <span>Loaded Fresh Sheet</span>
          </button>
        )}
      </div>

      {overflowCount > 0 && (
        <p
          className="rounded-xl px-3 py-2 text-[11px] font-medium"
          style={{
            backgroundColor: 'var(--accent-soft)',
            color: 'var(--accent-primary)',
          }}
        >
          {overflowCount} extra selected book{overflowCount === 1 ? '' : 's'} will wait for your
          next sheet (or tap &ldquo;Loaded Fresh Sheet&rdquo;).
        </p>
      )}

      {/* Letter Sheet Visual Grid */}
      <div
        className="mx-auto rounded-xl border p-2.5"
        style={{
          backgroundColor: '#FCF9F2',
          borderColor: 'var(--border-hairline)',
          maxWidth: '320px',
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          {slots.map((slotIdx) => {
            const isUsed = usedSlots.includes(slotIdx);
            const assigned = assignedMap.get(slotIdx);
            const isPreviewed = Boolean(assigned && previewBookId && assigned.id === previewBookId);

            return (
              <button
                key={slotIdx}
                type="button"
                onClick={() => {
                  if (assigned && onSelectPreview && !isPreviewed) {
                    onSelectPreview(assigned.id);
                    return;
                  }
                  onToggleSlotUsed(slotIdx);
                }}
                className="relative flex h-[62px] items-center justify-center overflow-hidden rounded-lg border transition-all"
                style={{
                  borderColor: assigned
                    ? 'var(--accent-primary)'
                    : isUsed
                      ? 'var(--border-hairline)'
                      : '#D4CBB8',
                  borderStyle: assigned ? 'solid' : 'dashed',
                  boxShadow: isPreviewed ? '0 0 0 2px rgba(184, 93, 59, 0.25)' : 'none',
                  backgroundColor: isUsed
                    ? 'rgba(229, 220, 203, 0.42)'
                    : assigned
                      ? '#FFFDF9'
                      : 'rgba(255, 253, 249, 0.8)',
                }}
              >
                {isUsed ? (
                  <div className="flex flex-col items-center">
                    <span
                      className="font-mono-stamp text-[9px] uppercase tracking-wider"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      Slot {slotIdx + 1}
                    </span>
                    <span
                      className="text-[10px] font-medium"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      Already Used
                    </span>
                  </div>
                ) : assigned ? (
                  <div className="flex h-full w-full items-stretch p-1 gap-1">
                    <div
                      className="flex-1 rounded-l-sm flex items-center justify-center px-1"
                      style={{ backgroundColor: assigned.spineColor }}
                    >
                      <span className="font-mono-stamp text-[7px] text-white/90 truncate">
                        {assigned.title.slice(0, 7)}
                      </span>
                    </div>
                    <div className="w-2.5 shrink-0" style={{ backgroundColor: assigned.spineColor }} />
                    <div className="flex-1 overflow-hidden rounded-r-sm">
                      <BookCoverArt
                        title={assigned.title}
                        author={assigned.author}
                        paletteSwatches={assigned.paletteSwatches}
                        coverAccent={assigned.coverAccent}
                        coverPattern={assigned.coverPattern}
                        coverMode={assigned.coverMode}
                        publisherCoverUrl={assigned.publisherCoverUrl}
                        customCoverUrl={assigned.customCoverUrl}
                        compact
                        className="h-full w-full"
                      />
                    </div>
                  </div>
                ) : (
                  <span
                    className="font-mono-stamp text-[10px]"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    Open #{slotIdx + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
