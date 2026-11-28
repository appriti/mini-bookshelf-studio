import React from 'react';
import { CheckCircle2, Loader2, WifiOff } from 'lucide-react';
import type { BambuPrinterId, BambuPrinterState } from '../../types/workshop';

interface PrinterPickerCardProps {
  printers: BambuPrinterState[];
  selectedPrinterId: BambuPrinterId;
  onSelectPrinter: (id: BambuPrinterId) => void;
  onFinishNow: (id: BambuPrinterId) => void;
}

export const PrinterPickerCard: React.FC<PrinterPickerCardProps> = ({
  printers,
  selectedPrinterId,
  onSelectPrinter,
  onFinishNow,
}) => {
  return (
    <section aria-label="3D Book Blank Printers" className="space-y-2.5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-serif-editorial text-base font-semibold">3D Printers</h2>
        <span className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
          Tap to choose printer
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {printers.map((printer) => {
          const selected = selectedPrinterId === printer.id;
          const isReady = printer.status === 'ready';
          const isPrinting = printer.status === 'printing';

          return (
            <div
              key={printer.id}
              className="rounded-2xl border p-3 transition-all"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: selected ? 'var(--accent-primary)' : 'var(--border-hairline)',
                boxShadow: selected ? '0 4px 14px rgba(184, 93, 59, 0.12)' : 'none',
              }}
            >
              <button
                type="button"
                onClick={() => onSelectPrinter(printer.id)}
                className="w-full text-left space-y-2"
              >
                <div className="flex items-start justify-between gap-1">
                  <div>
                    <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                      {printer.name}
                    </p>
                    <p className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                      {printer.roleLabel}
                    </p>
                  </div>
                </div>

                {/* Plain Human Status Pill */}
                <div
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: isReady
                      ? 'rgba(94, 114, 97, 0.14)'
                      : isPrinting
                        ? 'var(--accent-soft)'
                        : 'rgba(107, 98, 89, 0.12)',
                    color: isReady
                      ? 'var(--accent-sage)'
                      : isPrinting
                        ? 'var(--accent-primary)'
                        : 'var(--ink-secondary)',
                  }}
                >
                  {isReady && <CheckCircle2 className="h-3 w-3" />}
                  {isPrinting && <Loader2 className="h-3 w-3 animate-spin" />}
                  {!isReady && !isPrinting && <WifiOff className="h-3 w-3" />}
                  <span>
                    {isReady
                      ? 'Ready'
                      : isPrinting
                        ? `Printing ${printer.progressPercent ?? 0}%`
                        : 'Offline'}
                  </span>
                </div>

                <p className="font-mono-stamp text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  {printer.filamentLabel}
                </p>
              </button>

              {isPrinting && (
                <div className="mt-2 space-y-1.5">
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--bg-canvas)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${printer.progressPercent ?? 10}%`,
                        backgroundColor: 'var(--accent-primary)',
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span style={{ color: 'var(--ink-secondary)' }}>
                      {printer.etaMinutes ? `~${Math.ceil(printer.etaMinutes / 60)}h left` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => onFinishNow(printer.id)}
                      className="font-semibold underline"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      Finish Demo
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
