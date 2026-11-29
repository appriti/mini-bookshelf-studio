import React, { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';

interface AdminSetupAccordionProps {
  variant?: 'accordion' | 'sheet';
}

export const AdminSetupAccordion: React.FC<AdminSetupAccordionProps> = ({
  variant = 'accordion',
}) => {
  const { books, adminConfig, resetLibrary } = useStudio();
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [isResettingLib, setIsResettingLib] = useState(false);

  const innerContent = (
    <div className="space-y-4 text-xs">
      {/* NFC Pool */}
      <div
        className="flex items-center justify-between rounded-xl px-3.5 py-3"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      >
        <span style={{ color: 'var(--ink-secondary)' }}>NFC Tag Pool</span>
        <span className="font-mono-stamp font-medium">
          {adminConfig.nfcPoolPaired} paired •{' '}
          {adminConfig.nfcPoolTotal - adminConfig.nfcPoolPaired} ready
        </span>
      </div>

      {/* Library Reset (Clean Rollout) */}
      <div className="space-y-2.5">
        <div>
          <p className="text-[13px] font-semibold">
            Library Data ({books.length} book{books.length === 1 ? '' : 's'})
          </p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
            Removes books &amp; print history without touching your printer connections.
          </p>
        </div>

        {!confirmClearOpen ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isResettingLib || books.length === 0}
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold disabled:opacity-45"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--accent-primary)',
              }}
            >
              <Trash2 className="h-4 w-4" />
              <span>Clear All Books &amp; Start Fresh</span>
            </button>

            {books.length === 0 && (
              <button
                type="button"
                disabled={isResettingLib}
                onClick={async () => {
                  setIsResettingLib(true);
                  try {
                    await resetLibrary('starter');
                  } finally {
                    setIsResettingLib(false);
                  }
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-secondary)',
                }}
              >
                <RotateCcw className="h-4 w-4" />
                <span>Load 16 Sample Books</span>
              </button>
            )}
          </div>
        ) : (
          <div
            className="rounded-xl border p-3.5 space-y-3"
            style={{
              backgroundColor: '#FAF0EC',
              borderColor: 'var(--accent-primary)',
            }}
          >
            <p className="text-xs leading-snug" style={{ color: 'var(--ink-primary)' }}>
              Are you sure? This removes all books, quotes, and print history. Your printer settings stay saved.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmClearOpen(false)}
                className="min-h-[42px] flex-1 rounded-xl border px-3 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-secondary)',
                }}
              >
                Keep Books
              </button>
              <button
                type="button"
                disabled={isResettingLib}
                onClick={async () => {
                  setIsResettingLib(true);
                  try {
                    await resetLibrary('empty');
                    setConfirmClearOpen(false);
                  } finally {
                    setIsResettingLib(false);
                  }
                }}
                className="min-h-[42px] flex-1 rounded-xl px-3 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                Yes, Clear Library
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (variant === 'sheet') {
    return innerContent;
  }

  return (
    <section
      className="studio-accordion rounded-2xl border px-4 py-3"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <details>
        <summary
          className="min-h-[40px] text-sm font-semibold"
          style={{ color: 'var(--ink-primary)' }}
        >
          <span>NFC Pool &amp; Library Data</span>
        </summary>

        <div
          className="mt-3 pt-3 border-t"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {innerContent}
        </div>
      </details>
    </section>
  );
};
