import React from 'react';
import { Download, Printer, RefreshCw } from 'lucide-react';
import type { SheetMode } from '../../types/print';

interface PrintActionBarProps {
  sheetCount: number;
  openSlotCount: number;
  sheetMode: SheetMode;
  isSending: boolean;
  onPrintToInkjet: () => void;
  onResetSheet: () => void;
  onDownloadPdf: () => void;
}

export const PrintActionBar: React.FC<PrintActionBarProps> = ({
  sheetCount,
  openSlotCount,
  sheetMode,
  isSending,
  onPrintToInkjet,
  onResetSheet,
  onDownloadPdf,
}) => {
  const sheetFull = openSlotCount === 0 && sheetMode !== '4x6';
  const unitNoun = sheetMode === '4x6' ? 'Card' : 'Sheet';

  return (
    <div
      className="sticky bottom-0 z-20 border-t px-4 py-3 backdrop-blur-md"
      style={{
        backgroundColor: 'rgba(255, 253, 249, 0.94)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex items-center gap-2.5">
        {sheetFull ? (
          <button
            type="button"
            onClick={onResetSheet}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-white transition-transform active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent-sage)' }}
          >
            <RefreshCw className="h-4 w-4" />
            <span>Sheet Full — Load Fresh Sheet</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={sheetCount === 0 || isSending}
            onClick={onPrintToInkjet}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-45"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Printer className="h-4 w-4" />
            <span>
              {isSending
                ? 'Sending to Inkjet...'
                : sheetCount === 0
                  ? 'Pick Books for This Sheet'
                  : `Print ${unitNoun} (${sheetCount} cover${sheetCount === 1 ? '' : 's'})`}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onDownloadPdf}
          aria-label="Download 100%-scale wrap PDF"
          className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border px-3.5 text-xs font-semibold transition-colors hover:bg-[#F2E2DA]/40"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          <Download className="h-4 w-4" style={{ color: 'var(--ink-secondary)' }} />
          <span>PDF</span>
        </button>
      </div>
    </div>
  );
};
