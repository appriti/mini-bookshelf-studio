import React from 'react';
import { Download, Ruler } from 'lucide-react';
import { apiRequest } from '../../adapters/api/apiClient';
import { useStudio } from '../../state/StudioContext';

export const InkjetCalibrationCard: React.FC = () => {
  const { backendConnected, pushToast } = useStudio();

  const handleRunCalibration = async () => {
    if (backendConnected) {
      try {
        const res = await apiRequest<{
          ok?: boolean;
          needsBrowserPrint?: boolean;
          message?: string;
        }>('/api/print/calibration-inkjet', { method: 'POST' });

        if (res.needsBrowserPrint) {
          window.open('/api/print/calibration-pdf', '_blank', 'noopener,noreferrer');
          pushToast('Opened 100%-scale calibration PDF — print at Actual Size (100%)', 'sage');
          return;
        }
        pushToast('Sent 100%-scale alignment ruler page to Inkjet', 'sage');
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not reach printer for calibration';
        pushToast(msg);
        return;
      }
    }
    pushToast('Sent 100%-scale alignment ruler page to Inkjet', 'sage');
  };

  const handleDownloadPdf = async () => {
    if (!backendConnected) {
      pushToast('Connect backend server to download calibration PDF');
      return;
    }
    const resp = await fetch('/api/print/calibration-pdf');
    if (resp.ok) {
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ex-libris-100pct-calibration.pdf';
      a.click();
      URL.revokeObjectURL(url);
      pushToast('Downloaded 100%-scale calibration PDF', 'sage');
    }
  };

  return (
    <section
      className="rounded-2xl border p-4 space-y-3"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-serif-editorial text-base font-semibold">Inkjet Alignment Check</h2>
          <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
            One-time 100%-scale ruler sheet to verify 2&quot; × 3&quot; label edges match
          </p>
        </div>
        <Ruler className="h-5 w-5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleRunCalibration}
          className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors hover:bg-[#F6F2E9]"
          style={{
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          <Ruler className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          <span>Print 100%-Scale Ruler Check</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadPdf}
          aria-label="Download calibration PDF"
          className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[#F6F2E9]"
          style={{
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-secondary)',
          }}
        >
          <Download className="h-4 w-4" />
          <span>PDF</span>
        </button>
      </div>
    </section>
  );
};
