import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, RotateCcw, Trash2, Wifi } from 'lucide-react';
import { apiRequest } from '../../adapters/api/apiClient';
import { useStudio } from '../../state/StudioContext';

interface DiscoveredPrinters {
  printers: string[];
  defaultPrinter: string | null;
  source: 'cups' | 'windows' | 'none';
  envPrinterName: string;
}

interface InkjetTestResult {
  ok: boolean;
  reachable: boolean;
  supportsPdf?: boolean;
  message: string;
}

export const AdminSetupAccordion: React.FC = () => {
  const {
    books,
    adminConfig,
    updateAdminConfig,
    resetLibrary,
    togglePrinterOfflineMock,
    backendConnected,
    pushToast,
  } = useStudio();
  const [draft, setDraft] = useState(adminConfig);
  const [discovered, setDiscovered] = useState<DiscoveredPrinters | null>(null);
  const [refreshingPrinters, setRefreshingPrinters] = useState(false);
  const [testingInkjet, setTestingInkjet] = useState(false);
  const [inkjetStatus, setInkjetStatus] = useState<InkjetTestResult | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [isResettingLib, setIsResettingLib] = useState(false);

  useEffect(() => {
    setDraft(adminConfig);
  }, [adminConfig]);

  const loadPrinters = useCallback(async () => {
    if (!backendConnected) return;
    setRefreshingPrinters(true);
    try {
      const res = await apiRequest<DiscoveredPrinters>('/api/workshop/inkjet-printers');
      setDiscovered(res);
    } catch {
      // ignore
    } finally {
      setRefreshingPrinters(false);
    }
  }, [backendConnected]);

  useEffect(() => {
    loadPrinters();
  }, [loadPrinters]);

  const handleSave = async () => {
    await updateAdminConfig(draft);
    pushToast('Saved studio connection settings', 'sage');
  };

  const handleTestInkjet = async () => {
    if (!backendConnected) {
      pushToast('Connect the backend server to test your printer');
      return;
    }
    setTestingInkjet(true);
    try {
      await updateAdminConfig(draft);
      const res = await apiRequest<InkjetTestResult>('/api/workshop/inkjet-test', {
        method: 'POST',
        body: JSON.stringify({
          inkjetIp: draft.inkjetIp ?? '',
          cupsPrinterName: draft.cupsPrinterName,
        }),
      });
      setInkjetStatus(res);
      pushToast(res.message, res.ok ? 'sage' : 'warm');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not test inkjet printer';
      setInkjetStatus({ ok: false, reachable: false, message: msg });
      pushToast(msg);
    } finally {
      setTestingInkjet(false);
    }
  };

  return (
    <section
      className="studio-accordion rounded-2xl border px-4 py-3"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <details>
        <summary className="min-h-[40px] text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
          <span>Studio Setup &amp; Hardware Connections</span>
        </summary>

        <div
          className="mt-3 pt-3 border-t space-y-4 text-xs"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {/* Bambu A1 Mini */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="font-semibold">Bambu Lab A1 Mini (Primary)</p>
              <button
                type="button"
                onClick={() => togglePrinterOfflineMock('a1-mini')}
                className="text-[11px] underline"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Toggle Offline Demo
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  Local IP
                </span>
                <input
                  type="text"
                  value={draft.a1MiniIp}
                  onChange={(e) => setDraft((d) => ({ ...d, a1MiniIp: e.target.value }))}
                  className="font-mono-stamp min-h-[38px] w-full rounded-lg border px-2.5 text-[11px]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  LAN Access Code
                </span>
                <input
                  type="text"
                  value={draft.a1MiniAccessCode}
                  onChange={(e) => setDraft((d) => ({ ...d, a1MiniAccessCode: e.target.value }))}
                  className="font-mono-stamp min-h-[38px] w-full rounded-lg border px-2.5 text-[11px]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                Serial Number
              </span>
              <input
                type="text"
                value={draft.a1MiniSerial}
                onChange={(e) => setDraft((d) => ({ ...d, a1MiniSerial: e.target.value }))}
                className="font-mono-stamp min-h-[38px] w-full rounded-lg border px-2.5 text-[11px]"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              />
            </label>
          </div>

          {/* Bambu P1S */}
          <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="flex items-center justify-between">
              <p className="font-semibold">Bambu Lab P1S (Secondary)</p>
              <button
                type="button"
                onClick={() => togglePrinterOfflineMock('p1s')}
                className="text-[11px] underline"
                style={{ color: 'var(--ink-secondary)' }}
              >
                Toggle Offline Demo
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  Local IP
                </span>
                <input
                  type="text"
                  value={draft.p1sIp}
                  onChange={(e) => setDraft((d) => ({ ...d, p1sIp: e.target.value }))}
                  className="font-mono-stamp min-h-[38px] w-full rounded-lg border px-2.5 text-[11px]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  LAN Access Code
                </span>
                <input
                  type="text"
                  value={draft.p1sAccessCode}
                  onChange={(e) => setDraft((d) => ({ ...d, p1sAccessCode: e.target.value }))}
                  className="font-mono-stamp min-h-[38px] w-full rounded-lg border px-2.5 text-[11px]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </label>
            </div>
          </div>

          {/* Inkjet CUPS / Direct IPP & NFC Pool */}
          <div className="space-y-2.5 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="flex items-center justify-between">
              <span className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                Inkjet Printer (Windows / CUPS)
              </span>
              {backendConnected && (
                <button
                  type="button"
                  onClick={loadPrinters}
                  className="inline-flex items-center gap-1 text-[10px] font-medium"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  <RefreshCw className={`h-3 w-3 ${refreshingPrinters ? 'animate-spin' : ''}`} />
                  <span>Detect Printers</span>
                </button>
              )}
            </div>

            <input
              type="text"
              aria-label="Inkjet Printer Queue (CUPS)"
              value={draft.cupsPrinterName}
              onChange={(e) => setDraft((d) => ({ ...d, cupsPrinterName: e.target.value }))}
              className="font-mono-stamp min-h-[38px] w-full rounded-lg border px-2.5 text-[11px]"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />

            {discovered && discovered.printers.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  Detected via {discovered.source === 'cups' ? 'CUPS' : 'Local System'} (tap to select):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {discovered.printers.map((name) => {
                    const active = draft.cupsPrinterName === name;
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, cupsPrinterName: name }))}
                        className="font-mono-stamp rounded-full border px-2.5 py-1 text-[10px] transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                          borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                          color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                        }}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="inkjet-ip-input"
                  className="text-[10px]"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Inkjet IP (Optional on Windows — used for IPP / Unraid CUPS)
                </label>
                {backendConnected && (
                  <button
                    type="button"
                    onClick={handleTestInkjet}
                    disabled={testingInkjet}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold"
                    style={{ color: 'var(--accent-sage)' }}
                  >
                    <Wifi className={`h-3 w-3 ${testingInkjet ? 'animate-pulse' : ''}`} />
                    <span>{testingInkjet ? 'Testing...' : 'Test Inkjet'}</span>
                  </button>
                )}
              </div>
              <input
                id="inkjet-ip-input"
                type="text"
                value={draft.inkjetIp ?? ''}
                onChange={(e) => {
                  setInkjetStatus(null);
                  setDraft((d) => ({ ...d, inkjetIp: e.target.value }));
                }}
                placeholder="e.g. 192.168.2.55"
                className="font-mono-stamp min-h-[38px] w-full rounded-lg border px-2.5 text-[11px]"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              />
              {inkjetStatus && (
                <div
                  className="flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[10px] leading-snug"
                  style={{
                    backgroundColor: inkjetStatus.ok ? '#F2F5F2' : '#FAF0EC',
                    borderColor: inkjetStatus.ok ? 'var(--accent-sage)' : 'var(--accent-primary)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  {inkjetStatus.ok ? (
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--accent-sage)' }}
                    />
                  ) : (
                    <AlertTriangle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--accent-primary)' }}
                    />
                  )}
                  <span>{inkjetStatus.message}</span>
                </div>
              )}
            </div>

            <div
              className="flex items-center justify-between rounded-xl px-3 py-2"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            >
              <span style={{ color: 'var(--ink-secondary)' }}>NFC Tag Pool</span>
              <span className="font-mono-stamp font-medium">
                {draft.nfcPoolPaired} paired •{' '}
                {draft.nfcPoolTotal - draft.nfcPoolPaired} ready
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="min-h-[42px] w-full rounded-xl text-xs font-semibold text-white"
            style={{ backgroundColor: 'var(--accent-sage)' }}
          >
            Save Connection Settings
          </button>

          {/* Library Reset (Clean Rollout) */}
          <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">Library Data ({books.length} book{books.length === 1 ? '' : 's'})</p>
                <p className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  Clears books &amp; print history without touching your printer settings
                </p>
              </div>
            </div>

            {!confirmClearOpen ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isResettingLib || books.length === 0}
                  onClick={() => setConfirmClearOpen(true)}
                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-[11px] font-semibold disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear Library (Start Fresh)</span>
                </button>

                {books.length === 0 && (
                  <button
                    type="button"
                    disabled={isResettingLib}
                    onClick={async () => {
                      setIsResettingLib(true);
                      try {
                        await resetLibrary('starter');
                      } finally {
                        setIsResettingLib(false);
                      }
                    }}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 text-[11px] font-medium"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Load 16 Sample Books</span>
                  </button>
                )}
              </div>
            ) : (
              <div
                className="rounded-xl border p-3 space-y-2.5"
                style={{
                  backgroundColor: '#FAF0EC',
                  borderColor: 'var(--accent-primary)',
                }}
              >
                <p className="text-[11px] leading-snug" style={{ color: 'var(--ink-primary)' }}>
                  Removes all books, quotes &amp; print history. Your printer &amp; studio settings stay saved.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isResettingLib}
                    onClick={async () => {
                      setIsResettingLib(true);
                      try {
                        await resetLibrary('empty');
                        setConfirmClearOpen(false);
                      } finally {
                        setIsResettingLib(false);
                      }
                    }}
                    className="min-h-[36px] flex-1 rounded-xl px-3 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  >
                    Confirm Clear Library
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(false)}
                    className="min-h-[36px] rounded-xl border px-3 text-[11px] font-medium"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </details>
    </section>
  );
};
