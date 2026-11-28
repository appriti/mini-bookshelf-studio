import React, { useEffect, useRef } from 'react';
import { Nfc, Smartphone, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useStudio, type ToastMessage } from '../../state/StudioContext';
import { BottomNav } from './BottomNav';

const ToastItem: React.FC<{ toast: ToastMessage; onDismiss: (id: string) => void }> = ({
  toast,
  onDismiss,
}) => {
  const elRef = useRef<HTMLDivElement>(null);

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

  return (
    <div
      ref={elRef}
      id={toast.id}
      {...({ popover: 'manual' } as Record<string, string>)}
      className="studio-toast"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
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
        <button
          type="button"
          {...({ popovertarget: toast.id, popovertargetaction: 'hide' } as Record<string, string>)}
          onClick={() => onDismiss(toast.id)}
          aria-label="Dismiss notification"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#E5DCCB] hover:bg-white/10"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export const MobileFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { toasts, dismissToast, liveAnnouncement, nfcEnabled } = useStudio();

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
      <div role="region" aria-label="Notifications">
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>

      {/* Mockup Preview Bar (for Phase 1 visual review & NFC tap simulation) */}
      <div className="w-full max-w-[390px] sm:mb-2.5 px-3 py-2 sm:px-0 sm:py-0 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Smartphone className="h-3.5 w-3.5" style={{ color: 'var(--ink-secondary)' }} />
          <span
            className="font-mono-stamp text-[10px] uppercase tracking-wider font-medium"
            style={{ color: 'var(--ink-secondary)' }}
          >
            390×844 Preview
          </span>
        </div>

        {nfcEnabled && (
          <div className="flex items-center gap-1.5">
            <span
              className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <Nfc className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              Simulate NFC Tap:
            </span>
            <button
              type="button"
              onClick={() => navigate('/t/042')}
              className={`min-h-[30px] rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors ${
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
              className={`min-h-[30px] rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors ${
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
          </div>
        )}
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
