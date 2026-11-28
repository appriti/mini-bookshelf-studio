import React, { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';

export const AdminSetupAccordion: React.FC = () => {
  const { books, adminConfig, resetLibrary } = useStudio();
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [isResettingLib, setIsResettingLib] = useState(false);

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
          className="mt-3 pt-3 border-t space-y-4 text-xs"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {/* NFC Pool */}
          <div
            className="flex items-center justify-between rounded-xl px-3 py-2.5"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          >
            <span style={{ color: 'var(--ink-secondary)' }}>NFC Tag Pool</span>
            <span className="font-mono-stamp font-medium">
              {adminConfig.nfcPoolPaired} paired •{' '}
              {adminConfig.nfcPoolTotal - adminConfig.nfcPoolPaired} ready
            </span>
          </div>

          {/* Library Reset (Clean Rollout) */}
          <div className="space-y-2">
            <div>
              <p className="font-semibold">
                Library Data ({books.length} book{books.length === 1 ? '' : 's'})
              </p>
              <p className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                Clears books &amp; print history without touching your printer settings
              </p>
            </div>

            {!confirmClearOpen ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isResettingLib || books.length === 0}
                  onClick={() => setConfirmClearOpen(true)}
                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-[11px] font-semibold disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear Library (Start Fresh)</span>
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
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 text-[11px] font-medium"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Load 16 Sample Books</span>
                  </button>
                )}
              </div>
            ) : (
              <div
                className="rounded-xl border p-3 space-y-2.5"
                style={{
                  backgroundColor: '#FAF0EC',
                  borderColor: 'var(--accent-primary)',
                }}
              >
                <p className="text-[11px] leading-snug" style={{ color: 'var(--ink-primary)' }}>
                  Removes all books, quotes &amp; print history. Your printer &amp; studio settings stay saved.
                </p>
                <div className="flex gap-2">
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
                    className="min-h-[36px] flex-1 rounded-xl px-3 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  >
                    Confirm Clear Library
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(false)}
                    className="min-h-[36px] rounded-xl border px-3 text-[11px] font-medium"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </details>
    </section>
  );
};
