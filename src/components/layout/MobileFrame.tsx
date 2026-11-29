import React, { useEffect, useRef, useState } from 'react';
import { Coffee, Nfc, Smartphone, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useStudio, type ToastMessage } from '../../state/StudioContext';
import { BottomNav } from './BottomNav';

const ToastItem: React.FC<{
  toast: ToastMessage;
  onDismiss: (id: string) => void;
  onRestoreFocus: (dismissedId: string) => void;
}> = ({ toast, onDismiss, onRestoreFocus }) => {
  const elRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const htmlEl = el as HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void };
    if (typeof htmlEl.showPopover === 'function') {
      try {
        if (!el.matches(':popover-open')) htmlEl.showPopover();
      } catch {
        el.classList.add(':popover-open');
      }
    } else {
      el.classList.add(':popover-open');
    }

    const handleToggle = (e: Event) => {
      const ev = e as Event & { newState?: string };
      if (ev.newState === 'closed') {
        onDismiss(toast.id);
      }
    };
    el.addEventListener('toggle', handleToggle);
    return () => el.removeEventListener('toggle', handleToggle);
  }, [onDismiss, toast.id]);

  // Auto-dismiss timer paused while user hovers or focuses controls inside the toast
  useEffect(() => {
    if (paused) return;
    const delay = toast.durationMs ?? 4600;
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [onDismiss, paused, toast.durationMs, toast.id]);

  const handleManualDismiss = () => {
    const hadFocus = Boolean(elRef.current?.contains(document.activeElement));
    onDismiss(toast.id);
    if (hadFocus) {
      onRestoreFocus(toast.id);
    }
  };

  return (
    <div
      ref={elRef}
      id={toast.id}
      popover="manual"
      className="studio-toast"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
    >
      <div className="flex items-center justify-between gap-2 px-4 py-1.5">
        <div className="flex items-center gap-2.5 min-w-0 py-1.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{
              backgroundColor:
                toast.tone === 'sage' ? '#8FC197' : 'var(--accent-primary)',
            }}
            aria-hidden="true"
          />
          <p className="text-xs font-medium leading-snug text-[#FFFDF9]">{toast.text}</p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {toast.action && (
            <button
              type="button"
              onClick={async () => {
                const hadFocus = Boolean(elRef.current?.contains(document.activeElement));
                const actionFn = toast.action?.onClick;
                onDismiss(toast.id);
                if (hadFocus) {
                  onRestoreFocus(toast.id);
                }
                await actionFn?.();
              }}
              className="min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-colors hover:opacity-95 active:scale-95"
              style={{
                backgroundColor: '#F2E2DA',
                color: '#241F1C',
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            popoverTarget={toast.id}
            popoverTargetAction="hide"
            onClick={handleManualDismiss}
            aria-label="Dismiss notification"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#E5DCCB] hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const MobileFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    toasts,
    dismissToast,
    liveAnnouncement,
    nfcEnabled,
    recoveryBookmark,
    triggerDistractionRecovery,
  } = useStudio();
  const regionRef = useRef<HTMLDivElement>(null);
  const priorFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (toasts.length > 0 && document.activeElement instanceof HTMLElement) {
      if (!regionRef.current?.contains(document.activeElement)) {
        priorFocusRef.current = document.activeElement;
      }
    }
  }, [toasts.length]);

  const handleRestoreFocus = (dismissedId: string) => {
    window.requestAnimationFrame(() => {
      const remaining = toasts.filter((t) => t.id !== dismissedId);
      if (remaining.length > 0) {
        const nextBtn = document.querySelector<HTMLElement>(
          `#${CSS.escape(remaining[0].id)} button`
        );
        if (nextBtn) {
          nextBtn.focus();
          return;
        }
      }
      if (priorFocusRef.current?.isConnected) {
        priorFocusRef.current.focus();
      }
    });
  };

  return (
    <div
      className="min-h-dvh w-full flex flex-col items-center justify-center sm:py-5 sm:px-4"
      style={{ backgroundColor: '#EAE3D4' }}
    >
      {/* Screen-reader live region fallback (per persistent-toast-notifications) */}
      <p className="inclusively-hidden">Studio notifications</p>
      <div id="studio-aria-live" className="inclusively-hidden" aria-live="polite">
        {liveAnnouncement}
      </div>

      {/* Persistent toast notification region */}
      <div ref={regionRef} role="region" aria-label="Notifications">
        {toasts.map((toast) => (
          <ToastItem
            key={toast.id}
            toast={toast}
            onDismiss={dismissToast}
            onRestoreFocus={handleRestoreFocus}
          />
        ))}
      </div>

      {/* Mockup Preview Bar (for Phase 1 visual review & NFC tap simulation) */}
      <div className="w-full max-w-[390px] sm:mb-2.5 px-3 py-2 sm:px-0 sm:py-0 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 shrink-0">
          <Smartphone className="h-3.5 w-3.5" style={{ color: 'var(--ink-secondary)' }} aria-hidden="true" />
          <span
            className="font-mono-stamp text-[10px] uppercase tracking-wider font-medium"
            style={{ color: 'var(--ink-secondary)' }}
          >
            390×844 Preview
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {nfcEnabled && (
            <>
              <Nfc
                className="hidden sm:inline-block h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--accent-primary)' }}
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={() => navigate('/t/042')}
                className={`min-h-[34px] rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors ${
                  location.pathname === '/t/042' ? 'font-semibold' : ''
                }`}
                style={{
                  backgroundColor:
                    location.pathname === '/t/042' ? 'var(--accent-primary)' : 'var(--bg-surface)',
                  color: location.pathname === '/t/042' ? '#FFFDF9' : 'var(--ink-primary)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                New #042
              </button>
              <button
                type="button"
                onClick={() => navigate('/t/007')}
                className={`min-h-[34px] rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors ${
                  location.pathname === '/t/007' ? 'font-semibold' : ''
                }`}
                style={{
                  backgroundColor:
                    location.pathname === '/t/007' ? 'var(--accent-sage)' : 'var(--bg-surface)',
                  color: location.pathname === '/t/007' ? '#FFFDF9' : 'var(--ink-primary)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                Paired #007
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => triggerDistractionRecovery('Picked right back up after a short break')}
            aria-label="Simulate Break"
            title="Simulate Break"
            className="inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors"
            style={{
              backgroundColor: recoveryBookmark?.active ? 'var(--accent-sage)' : 'var(--bg-surface)',
              color: recoveryBookmark?.active ? '#FFFDF9' : 'var(--accent-sage-ink)',
              borderColor: recoveryBookmark?.active ? 'var(--accent-sage)' : 'var(--border-hairline)',
            }}
          >
            <Coffee className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Break</span>
          </button>
        </div>
      </div>

      {/* Android PWA 390x844 Mobile Frame */}
      <div
        className="paper-grain relative flex w-full max-w-[390px] flex-1 sm:flex-none sm:h-[844px] flex-col overflow-hidden sm:rounded-[34px] sm:border-[6px]"
        style={{
          borderColor: '#2E2723',
          boxShadow: '0 24px 60px rgba(36, 31, 28, 0.22)',
        }}
      >
        <main className="studio-scroller relative flex-1 overflow-y-auto overflow-x-hidden">
          {children}
        </main>
        <BottomNav />
      </div>
    </div>
  );
};
