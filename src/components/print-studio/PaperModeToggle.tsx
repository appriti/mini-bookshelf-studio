import React from 'react';
import { Grid2X2, Scissors } from 'lucide-react';
import type { SheetMode } from '../../types/print';

interface PaperModeToggleProps {
  mode: SheetMode;
  onChangeMode: (mode: SheetMode) => void;
}

export const PaperModeToggle: React.FC<PaperModeToggleProps> = ({ mode, onChangeMode }) => {
  const isLetterMode = mode === 'avery-94237' || mode === 'letter-10up';

  return (
    <section aria-label="Sticker sheet format" className="space-y-2">
      <div
        className="grid grid-cols-2 gap-1.5 rounded-2xl border p-1"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <button
          type="button"
          onClick={() => onChangeMode(isLetterMode ? mode : 'avery-94237')}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-2.5 py-2 text-left transition-colors"
          style={{
            backgroundColor: isLetterMode ? 'var(--accent-soft)' : 'transparent',
            color: isLetterMode ? 'var(--accent-primary)' : 'var(--ink-secondary)',
          }}
        >
          <Grid2X2 className="h-4 w-4 shrink-0" />
          <div>
            <p className="text-xs font-semibold leading-tight">2&quot; × 3&quot; Pre-Cut</p>
            <p className="text-[10px] opacity-85">Zero cutting</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeMode('4x6')}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-2.5 py-2 text-left transition-colors"
          style={{
            backgroundColor: !isLetterMode ? 'var(--accent-soft)' : 'transparent',
            color: !isLetterMode ? 'var(--accent-primary)' : 'var(--ink-secondary)',
          }}
        >
          <Scissors className="h-4 w-4 shrink-0" />
          <div>
            <p className="text-xs font-semibold leading-tight">4&quot; × 6&quot; Card</p>
            <p className="text-[10px] opacity-85">1–2 book backup</p>
          </div>
        </button>
      </div>

      {isLetterMode && (
        <div className="flex items-center gap-2">
          {[
            { id: 'avery-94237' as const, label: 'Avery 94237 (2×4 • 8 labels)' },
            { id: 'letter-10up' as const, label: '10-Up Sheet (2×5 • OL996)' },
          ].map((opt) => {
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeMode(opt.id)}
                className="min-h-[34px] flex-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
