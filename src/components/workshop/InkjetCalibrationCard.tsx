import React, { useEffect, useState } from 'react';
import { Download, Ruler, SlidersHorizontal } from 'lucide-react';
import { apiRequest } from '../../adapters/api/apiClient';
import { useStudio } from '../../state/StudioContext';

export const InkjetCalibrationCard: React.FC = () => {
  const { backendConnected, adminConfig, updateAdminConfig, sheetMode, pushToast } = useStudio();
  const [tuningOpen, setTuningOpen] = useState(false);
  const [topMm, setTopMm] = useState(String(adminConfig.plsTopMarginMm ?? 6.35));
  const [leftMm, setLeftMm] = useState(String(adminConfig.plsLeftMarginMm ?? 30.16));
  const [colGapMm, setColGapMm] = useState(String(adminConfig.plsColGapMm ?? 3.18));
  const [rowGapMm, setRowGapMm] = useState(String(adminConfig.plsRowGapMm ?? 3.18));

  useEffect(() => {
    setTopMm(String(adminConfig.plsTopMarginMm ?? 6.35));
    setLeftMm(String(adminConfig.plsLeftMarginMm ?? 30.16));
    setColGapMm(String(adminConfig.plsColGapMm ?? 3.18));
    setRowGapMm(String(adminConfig.plsRowGapMm ?? 3.18));
  }, [
    adminConfig.plsTopMarginMm,
    adminConfig.plsLeftMarginMm,
    adminConfig.plsColGapMm,
    adminConfig.plsRowGapMm,
  ]);

  const activeGridLabel = sheetMode === 'avery-94237' ? 'Avery 94237 (8-Up)' : 'PLS504 / OL996 (10-Up)';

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
          pushToast('Opened 100%-scale alignment grid PDF — print at Actual Size (100%)', 'sage');
          return;
        }
        pushToast(`Sent ${activeGridLabel} alignment grid to Inkjet`, 'sage');
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not reach printer for calibration';
        pushToast(msg);
        return;
      }
    }
    pushToast(`Sent ${activeGridLabel} alignment grid to Inkjet`, 'sage');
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
      pushToast('Downloaded 100%-scale alignment grid PDF', 'sage');
    }
  };

  const applyPreset = async (preset: 'ol996' | 'butt-cut') => {
    const patch =
      preset === 'ol996'
        ? { plsTopMarginMm: 6.35, plsLeftMarginMm: 30.16, plsColGapMm: 3.18, plsRowGapMm: 3.18 }
        : { plsTopMarginMm: 12.7, plsLeftMarginMm: 31.75, plsColGapMm: 0.0, plsRowGapMm: 0.0 };
    await updateAdminConfig(patch);
    pushToast(
      preset === 'ol996'
        ? 'Applied PLS504 / OL996 (1/8" gaps) margins'
        : 'Applied PLS504 Butt-Cut (0.5" top, 0 mm gap) margins',
      'sage'
    );
  };

  const handleSaveMargins = async (e: React.FormEvent) => {
    e.preventDefault();
    const parseOr = (raw: string, fallback: number) => {
      const n = parseFloat(raw);
      return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(2)) : fallback;
    };
    await updateAdminConfig({
      plsTopMarginMm: parseOr(topMm, 6.35),
      plsLeftMarginMm: parseOr(leftMm, 30.16),
      plsColGapMm: parseOr(colGapMm, 3.18),
      plsRowGapMm: parseOr(rowGapMm, 3.18),
    });
    pushToast('Saved PLS504 sheet margins', 'sage');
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
            Prints full-sheet outlines ({activeGridLabel}) — hold behind a blank sheet to verify fit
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
          <span>Print Sheet Alignment Grid</span>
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

      {/* Collapsible PLS504 Margin Presets & Fine-Tune */}
      <div className="pt-1 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
        <button
          type="button"
          onClick={() => setTuningOpen((v) => !v)}
          className="inline-flex min-h-[30px] items-center gap-1.5 text-[11px] font-medium"
          style={{ color: 'var(--accent-primary)' }}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>{tuningOpen ? 'Hide PLS504 Grid Margins' : 'PLS504 Grid Margins (Fine-Tune)'}</span>
        </button>

        {tuningOpen && (
          <form onSubmit={handleSaveMargins} className="mt-2.5 space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => applyPreset('ol996')}
                className="min-h-[40px] rounded-xl border px-2 py-1 text-left"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <p className="text-[11px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  1/8&quot; Gaps (OL996)
                </p>
                <p className="font-mono-stamp text-[9px]" style={{ color: 'var(--ink-secondary)' }}>
                  6.35 / 30.16 / 3.18 mm
                </p>
              </button>
              <button
                type="button"
                onClick={() => applyPreset('butt-cut')}
                className="min-h-[40px] rounded-xl border px-2 py-1 text-left"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <p className="text-[11px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  Butt-Cut (0 mm Gap)
                </p>
                <p className="font-mono-stamp text-[9px]" style={{ color: 'var(--ink-secondary)' }}>
                  12.70 / 31.75 / 0 mm
                </p>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  Top Margin (mm)
                </span>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  value={topMm}
                  onChange={(e) => setTopMm(e.target.value)}
                  className="font-mono-stamp min-h-[36px] w-full rounded-lg border px-2.5 text-[11px]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  Left Margin (mm)
                </span>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  value={leftMm}
                  onChange={(e) => setLeftMm(e.target.value)}
                  className="font-mono-stamp min-h-[36px] w-full rounded-lg border px-2.5 text-[11px]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  Col Gap (mm)
                </span>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  value={colGapMm}
                  onChange={(e) => setColGapMm(e.target.value)}
                  className="font-mono-stamp min-h-[36px] w-full rounded-lg border px-2.5 text-[11px]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  Row Gap (mm)
                </span>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  value={rowGapMm}
                  onChange={(e) => setRowGapMm(e.target.value)}
                  className="font-mono-stamp min-h-[36px] w-full rounded-lg border px-2.5 text-[11px]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </label>
            </div>

            <button
              type="submit"
              className="min-h-[38px] w-full rounded-xl text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--accent-sage)' }}
            >
              Save Sheet Grid
            </button>
          </form>
        )}
      </div>
    </section>
  );
};
