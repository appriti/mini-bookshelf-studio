import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import type { BambuPrinterId, BambuPrinterState, RestockPlate } from '../../types/workshop';
import { getFriendlyBatchTitle } from './RestockPlateGrid';

interface BuildPlateSafetyModalProps {
  open: boolean;
  printer?: BambuPrinterState;
  plate: RestockPlate | null;
  onCancel: () => void;
  onConfirmStart: (amsTrayIndex?: number, uploadedPlateId?: string) => Promise<void> | void;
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
  const [selectedTrayIndex, setSelectedTrayIndex] = useState<number | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const readiness = plate && printer ? printer.plateReadiness?.[plate.id] : undefined;
  const compatibleTrays = readiness?.compatibleTrays ?? [];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const fallbackTray =
      readiness?.recommendedTrayIndex !== null && readiness?.recommendedTrayIndex !== undefined
        ? readiness.recommendedTrayIndex
        : compatibleTrays[0]?.trayIndex;

    if (open && !dialog.open) {
      setPlateClearChecked(false);
      setSubmitting(false);
      setSelectedTrayIndex(fallbackTray);
      dialog.showModal();
    } else if (open && dialog.open && selectedTrayIndex === undefined && fallbackTray !== undefined) {
      setSelectedTrayIndex(fallbackTray);
    } else if (!open && dialog.open) {
      setSubmitting(false);
      dialog.close();
    }
  }, [open, readiness?.recommendedTrayIndex, compatibleTrays, selectedTrayIndex]);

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

  const modelKey: BambuPrinterId =
    printer.model ?? (printer.id.includes('p1s') ? 'p1s' : 'a1-mini');
  const spec = plate.countsByPrinter[modelKey] ?? plate.countsByPrinter['a1-mini'];
  const selectedTray = compatibleTrays.find((t) => t.trayIndex === selectedTrayIndex);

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
          <div className="min-w-0">
            <h1
              id={titleId}
              className="font-serif-editorial text-[19px] font-semibold leading-snug"
              style={{ color: 'var(--ink-primary)' }}
            >
              Ready to Print?
            </h1>
            <p className="text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
              {getFriendlyBatchTitle(plate)} ({spec.total} mini books) on {printer.name}
            </p>
          </div>
        </div>

        {/* Visual Filament Color Picker */}
        {compatibleTrays.length > 0 && (
          <div
            className="rounded-2xl border p-3.5 space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Pick a Plastic Color
              </span>
              {selectedTray && (
                <span className="font-mono-stamp text-[11px]" style={{ color: 'var(--accent-sage)' }}>
                  Auto: {selectedTray.label}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {compatibleTrays.map((tray) => {
                const active = tray.trayIndex === selectedTrayIndex;
                return (
                  <button
                    key={tray.trayIndex}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedTrayIndex(tray.trayIndex)}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all"
                    style={{
                      backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                      borderColor: active ? 'var(--accent-sage)' : 'var(--border-hairline)',
                      color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                      boxShadow: active ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
                    }}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: tray.colorHex }}
                      aria-hidden="true"
                    />
                    <span>{tray.subBrand || tray.material}</span>
                    <span className="font-mono-stamp text-[10px] opacity-75">{tray.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          aria-pressed={plateClearChecked}
          onClick={() => setPlateClearChecked((v) => !v)}
          className="w-full flex min-h-[48px] items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-[13px] font-medium transition-colors"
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
          <span>Yes, the print plate is empty and clean</span>
        </button>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close()}
            className="min-h-[46px] flex-1 rounded-xl border text-[13px] font-semibold"
            style={{
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!plateClearChecked || submitting}
            onClick={async () => {
              setSubmitting(true);
              const effectiveTrayIndex =
                selectedTrayIndex ??
                readiness?.recommendedTrayIndex ??
                compatibleTrays[0]?.trayIndex;
              try {
                await onConfirmStart(effectiveTrayIndex, readiness?.matchedPlateId ?? undefined);
              } finally {
                setSubmitting(false);
              }
            }}
            className="min-h-[46px] flex-1 rounded-xl text-[13px] font-semibold text-white transition-opacity disabled:opacity-40"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            {submitting ? 'Starting...' : 'Start Printing Now'}
          </button>
        </div>
      </div>
    </dialog>
  );
};
