import React, { useMemo, useState } from 'react';
import { Library, Nfc, PenLine, Plus } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import { TapBookSheet } from '../common/TapBookSheet';
import { QuickAddSheet } from '../shelf/QuickAddSheet';

export const BottomNav: React.FC = () => {
  const { books, queuedCount, nfcEnabled } = useStudio();
  const location = useLocation();
  const [tapSheetOpen, setTapSheetOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const printedCount = useMemo(
    () => books.filter((b) => b.status === 'printed').length,
    [books]
  );

  const craftBadgeCount = nfcEnabled ? queuedCount + printedCount : queuedCount;

  const isBookcaseActive =
    location.pathname === '/shelf' ||
    location.pathname === '/' ||
    location.pathname.startsWith('/book/') ||
    location.pathname.startsWith('/t/');

  const isCraftActive =
    location.pathname === '/print' || location.pathname === '/workshop';

  return (
    <>
      <nav
        aria-label="Primary studio navigation"
        className="relative z-20 shrink-0 border-t px-3 pt-1.5 pb-2"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          boxShadow: '0 -4px 16px rgba(36, 31, 28, 0.05)',
        }}
      >
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <NavLink
            to="/shelf"
            aria-current={isBookcaseActive ? 'page' : undefined}
            className="relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1.5 transition-colors"
            style={{
              color: isBookcaseActive ? 'var(--accent-primary)' : 'var(--ink-secondary)',
              backgroundColor: isBookcaseActive ? 'var(--accent-soft)' : 'transparent',
            }}
          >
            <Library
              className="h-[19px] w-[19px]"
              strokeWidth={isBookcaseActive ? 2.3 : 1.9}
              aria-hidden="true"
            />
            <span className="text-[11.5px] font-semibold tracking-tight leading-none">
              Bookcase
            </span>
          </NavLink>

          <button
            type="button"
            onClick={() => {
              if (nfcEnabled) {
                setTapSheetOpen(true);
              } else {
                setQuickAddOpen(true);
              }
            }}
            className="-mt-3.5 inline-flex min-h-[48px] min-w-[116px] items-center justify-center gap-1.5 rounded-full border-[3px] px-4 text-[13px] font-semibold text-[#FFFDF9] transition-transform active:scale-95"
            style={{
              backgroundColor: 'var(--accent-primary)',
              borderColor: 'var(--bg-canvas)',
              boxShadow: '0 8px 18px rgba(184, 93, 59, 0.30)',
            }}
          >
            {nfcEnabled ? (
              <>
                <Nfc className="h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                <span>Tap Book</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                <span>Add Book</span>
              </>
            )}
          </button>

          <NavLink
            to="/print"
            aria-current={isCraftActive ? 'page' : undefined}
            className="relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1.5 transition-colors"
            style={{
              color: isCraftActive ? 'var(--accent-primary)' : 'var(--ink-secondary)',
              backgroundColor: isCraftActive ? 'var(--accent-soft)' : 'transparent',
            }}
          >
            <div className="relative">
              <PenLine
                className="h-[19px] w-[19px]"
                strokeWidth={isCraftActive ? 2.3 : 1.9}
                aria-hidden="true"
              />
              {craftBadgeCount > 0 && (
                <span
                  className="font-mono-stamp absolute -top-1.5 -right-3 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-semibold text-[#FFFDF9]"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  {craftBadgeCount}
                </span>
              )}
            </div>
            <span className="text-[11.5px] font-semibold tracking-tight leading-none">
              Craft Lane
            </span>
          </NavLink>
        </div>
      </nav>

      <TapBookSheet open={tapSheetOpen} onClose={() => setTapSheetOpen(false)} />
      <QuickAddSheet open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
    </>
  );
};
