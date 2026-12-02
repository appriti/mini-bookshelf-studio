import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  variant?: 'sheet' | 'center';
  headerAlign?: 'left' | 'center';
  dismissible?: boolean;
  pinnedTop?: React.ReactNode;
  stickyFooter?: React.ReactNode;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  variant = 'sheet',
  headerAlign = 'left',
  dismissible = true,
  pinnedTop,
  stickyFooter,
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { dismissAllToasts } = useStudio();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dismissAllToasts();
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [dismissAllToasts, open]);

  // Reset returnValue on native close & sync state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      if (open) onClose();
    };

    const handleCancel = (e: Event) => {
      if (!dismissible) {
        e.preventDefault();
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [dismissible, onClose, open]);

  // Progressive fallback for browsers without native dialog closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !dismissible || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [dismissible]);

  const closedByProp = { closedby: dismissible ? 'any' : 'none' } as Record<string, string>;
  const isCenteredHeader = headerAlign === 'center' && !dismissible;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={variant === 'center' ? 'center-dialog' : 'sheet-dialog'}
      {...closedByProp}
    >
      {variant === 'sheet' && (
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <span
            className="h-1 w-10 rounded-full"
            style={{ backgroundColor: 'var(--border-hairline)' }}
            aria-hidden="true"
          />
        </div>
      )}

      <div
        className={`flex items-start gap-3 px-5 pt-3 pb-3 shrink-0 border-b ${
          isCenteredHeader ? 'justify-center text-center' : 'justify-between'
        }`}
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className={isCenteredHeader ? 'min-w-0 w-full text-center' : 'min-w-0'}>
          <h1
            id={titleId}
            className="font-serif-editorial text-[19px] font-semibold leading-snug"
            style={{ color: 'var(--ink-primary)' }}
          >
            {title}
          </h1>
          {subtitle && (
            <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-secondary)' }}>
              {subtitle}
            </p>
          )}
        </div>
        {dismissible && (
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={`Close ${title}`}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[#F2E2DA]/60 active:scale-95"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {pinnedTop && (
        <div
          className="shrink-0 border-b px-5 py-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {pinnedTop}
        </div>
      )}

      <div className="studio-scroller flex-1 min-h-0 overflow-y-auto px-5 py-4">{children}</div>

      {stickyFooter && (
        <div
          className="shrink-0 border-t px-5 py-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {stickyFooter}
        </div>
      )}
    </dialog>
  );
};
