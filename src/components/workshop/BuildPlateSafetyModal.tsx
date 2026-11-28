import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import type { BambuPrinterState, RestockPlate } from '../../types/workshop';

interface BuildPlateSafetyModalProps {
  open: boolean;
  printer?: BambuPrinterState;
  plate: RestockPlate | null;
  onCancel: () => void;
  onConfirmStart: () => void;
}

export const BuildPlateSafetyModal: React.FC<BuildPlateSafetyModalProps> = ({
  open,
  printer,
  plate,
  onCancel,
  onConfirmStart,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [plateClearChecked, setPlateClearChecked] = useState(false);
  const [ivoryLoadedChecked, setIvoryLoadedChecked] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setPlateClearChecked(false);
      setIvoryLoadedChecked(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      if (open) onCancel();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onCancel, open]);

  if (!plate || !printer) {
    return <dialog ref={dialogRef} className="center-dialog" aria-labelledby={titleId} />;
  }

  const spec = plate.countsByPrinter[printer.id];
  const readyToStart = plateClearChecked && ivoryLoadedChecked;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="center-dialog"
      {...({ closedby: 'closerequest' } as Record<string, string>)}
    >
      <div className="p-5 space-y-4">
        <div className="flex items-center gap-3">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h1
              id={titleId}
              className="font-serif-editorial text-lg font-semibold leading-snug"
              style={{ color: 'var(--ink-primary)' }}
            >
              Quick Safety Check
            </h1>
            <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
              {printer.name} • {plate.title} ({spec.total} blanks)
            </p>
          </div>
        </div>

        <p
          className="rounded-2xl border p-3.5 text-sm font-medium leading-snug"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          Is the build plate clear and ivory PLA loaded?
        </p>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setPlateClearChecked((v) => !v)}
            className="w-full flex min-h-[46px] items-center gap-3 rounded-xl border px-3.5 py-2 text-left text-xs font-medium transition-colors"
            style={{
              backgroundColor: plateClearChecked ? 'rgba(94, 114, 97, 0.12)' : 'var(--bg-surface)',
              borderColor: plateClearChecked ? 'var(--accent-sage)' : 'var(--border-hairline)',
            }}
          >
            <span
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
              style={{
                backgroundColor: plateClearChecked ? 'var(--accent-sage)' : 'transparent',
                borderColor: plateClearChecked ? 'var(--accent-sage)' : 'var(--ink-secondary)',
                color: '#FFFDF9',
              }}
            >
              {plateClearChecked && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
            </span>
            <span>Yes, the build plate is empty and clean</span>
          </button>

          <button
            type="button"
            onClick={() => setIvoryLoadedChecked((v) => !v)}
            className="w-full flex min-h-[46px] items-center gap-3 rounded-xl border px-3.5 py-2 text-left text-xs font-medium transition-colors"
            style={{
              backgroundColor: ivoryLoadedChecked ? 'rgba(94, 114, 97, 0.12)' : 'var(--bg-surface)',
              borderColor: ivoryLoadedChecked ? 'var(--accent-sage)' : 'var(--border-hairline)',
            }}
          >
            <span
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
              style={{
                backgroundColor: ivoryLoadedChecked ? 'var(--accent-sage)' : 'transparent',
                borderColor: ivoryLoadedChecked ? 'var(--accent-sage)' : 'var(--ink-secondary)',
                color: '#FFFDF9',
              }}
            >
              {ivoryLoadedChecked && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
            </span>
            <span>Yes, {printer.filamentLabel} is loaded</span>
          </button>
        </div>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close()}
            className="min-h-[46px] flex-1 rounded-xl border text-xs font-semibold"
            style={{
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!readyToStart}
            onClick={onConfirmStart}
            className="min-h-[46px] flex-1 rounded-xl text-xs font-semibold text-white transition-opacity disabled:opacity-40"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            Start Printing
          </button>
        </div>
      </div>
    </dialog>
  );
};
