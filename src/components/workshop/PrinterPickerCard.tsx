import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiRequest } from '../../adapters/api/apiClient';
import { useStudio } from '../../state/StudioContext';
import type { BambuPrinterId, BambuPrinterState, Configured3dPrinter } from '../../types/workshop';
import { BottomSheet } from '../layout/BottomSheet';

interface PrinterPickerCardProps {
  printers: BambuPrinterState[];
  selectedPrinterId: string;
  onSelectPrinter: (id: BambuPrinterId) => void;
  onFinishNow: (id: BambuPrinterId) => void;
  mode?: 'all' | '3d' | 'inkjet';
  embeddedInSheet?: boolean;
}

interface BambuTestResult {
  ok: boolean;
  mqttConnected: boolean;
  ftpsReachable: boolean;
  message: string;
}

interface DiscoveredPrinters {
  printers: string[];
  defaultPrinter: string | null;
  discoveredNetworkUris?: string[];
  source: 'cups' | 'windows' | 'none';
  envPrinterName: string;
}

interface InkjetTestResult {
  ok: boolean;
  reachable: boolean;
  supportsPdf?: boolean;
  message: string;
}

export function formatEtaRemaining(minutes?: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs > 0) {
    return `~${hrs}h ${mins.toString().padStart(2, '0')}m left`;
  }
  return `~${mins}m left`;
}

export const PrinterPickerCard: React.FC<PrinterPickerCardProps> = ({
  printers,
  selectedPrinterId,
  onSelectPrinter,
  onFinishNow,
  mode = 'all',
  embeddedInSheet = false,
}) => {
  const {
    backendConnected,
    adminConfig,
    configured3dPrinters,
    save3dPrinter,
    remove3dPrinter,
    updateAdminConfig,
    removeInkjetPrinter,
    refreshPrinters,
    pushToast,
  } = useStudio();
  const [refreshingTelemetry, setRefreshingTelemetry] = useState(false);

  // 3D Printer Add/Edit modal state
  const [bambuModalOpen, setBambuModalOpen] = useState(false);
  const [editing3dId, setEditing3dId] = useState<string | null>(null);
  const [model3d, setModel3d] = useState<BambuPrinterId>('a1-mini');
  const [name3d, setName3d] = useState('Bambu A1 Mini');
  const [ip3d, setIp3d] = useState('');
  const [code3d, setCode3d] = useState('');
  const [serial3d, setSerial3d] = useState('');
  const [testing3dId, setTesting3dId] = useState<string | null>(null);
  const [status3dById, setStatus3dById] = useState<Record<string, BambuTestResult>>({});
  const [modal3dTest, setModal3dTest] = useState<BambuTestResult | null>(null);

  // Inkjet Add/Edit modal state
  const [inkjetModalOpen, setInkjetModalOpen] = useState(false);
  const [inkjetQueueDraft, setInkjetQueueDraft] = useState('');
  const [inkjetIpDraft, setInkjetIpDraft] = useState('');
  const [discovered, setDiscovered] = useState<DiscoveredPrinters | null>(null);
  const [detectingInkjet, setDetectingInkjet] = useState(false);
  const [testingInkjet, setTestingInkjet] = useState(false);
  const [inkjetStatus, setInkjetStatus] = useState<InkjetTestResult | null>(null);

  const show3d = mode === 'all' || mode === '3d';
  const showInkjet = mode === 'all' || mode === 'inkjet';

  const hasInkjetConfigured = Boolean(
    adminConfig.cupsPrinterName?.trim() || adminConfig.inkjetIp?.trim()
  );

  const loadDiscoveredPrinters = useCallback(async () => {
    if (!backendConnected) return;
    setDetectingInkjet(true);
    try {
      const res = await apiRequest<DiscoveredPrinters>('/api/workshop/inkjet-printers');
      setDiscovered(res);
    } catch {
      // ignore
    } finally {
      setDetectingInkjet(false);
    }
  }, [backendConnected]);

  useEffect(() => {
    if (inkjetModalOpen) {
      loadDiscoveredPrinters();
    }
  }, [inkjetModalOpen, loadDiscoveredPrinters]);

  const openAdd3dModal = () => {
    setEditing3dId(null);
    setModel3d('a1-mini');
    setName3d('Bambu A1 Mini');
    setIp3d(adminConfig.a1MiniIp !== '192.168.1.44' ? adminConfig.a1MiniIp : '');
    setCode3d(adminConfig.a1MiniAccessCode !== '84920173' ? adminConfig.a1MiniAccessCode : '');
    setSerial3d(adminConfig.a1MiniSerial !== '0309BA481200491' ? adminConfig.a1MiniSerial : '');
    setModal3dTest(null);
    setBambuModalOpen(true);
  };

  const openEdit3dModal = (entry: Configured3dPrinter) => {
    setEditing3dId(entry.id);
    setModel3d(entry.model);
    setName3d(entry.name);
    setIp3d(entry.ip);
    setCode3d(entry.accessCode);
    setSerial3d(entry.serial);
    setModal3dTest(null);
    setBambuModalOpen(true);
  };

  const runBambuTest = async (ip: string, accessCode: string, serial: string, targetId: string) => {
    if (!backendConnected) {
      pushToast('Connect the backend to test Bambu LAN');
      return;
    }
    setTesting3dId(targetId);
    try {
      const res = await apiRequest<BambuTestResult>('/api/workshop/bambu-test', {
        method: 'POST',
        body: JSON.stringify({ ip, accessCode, serial }),
      });
      if (targetId === '__modal__') {
        setModal3dTest(res);
      } else {
        setStatus3dById((prev) => ({ ...prev, [targetId]: res }));
      }
      pushToast(res.message, res.ok ? 'sage' : 'warm');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bambu test failed';
      const fail: BambuTestResult = { ok: false, mqttConnected: false, ftpsReachable: false, message: msg };
      if (targetId === '__modal__') {
        setModal3dTest(fail);
      } else {
        setStatus3dById((prev) => ({ ...prev, [targetId]: fail }));
      }
    } finally {
      setTesting3dId(null);
    }
  };

  const handleSave3dPrinter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ip3d.trim() || !code3d.trim()) {
      pushToast('Enter your Bambu printer Local IP and LAN Access Code');
      return;
    }
    const id =
      editing3dId ??
      (configured3dPrinters.some((p) => p.id === model3d)
        ? `${model3d}-${Date.now().toString().slice(-4)}`
        : model3d);
    await save3dPrinter({
      id,
      model: model3d,
      name: name3d.trim() || (model3d === 'p1s' ? 'Bambu P1S' : 'Bambu A1 Mini'),
      ip: ip3d.trim(),
      accessCode: code3d.trim(),
      serial: serial3d.trim(),
      filamentLabel: 'Matte Ivory PLA',
    });
    setBambuModalOpen(false);
  };

  const openInkjetModal = () => {
    setInkjetQueueDraft(adminConfig.cupsPrinterName || '');
    setInkjetIpDraft(adminConfig.inkjetIp || '');
    setInkjetStatus(null);
    setInkjetModalOpen(true);
  };

  const runInkjetTest = async (queueName: string, ip: string) => {
    if (!backendConnected) {
      pushToast('Connect the backend to test your inkjet');
      return;
    }
    setTestingInkjet(true);
    try {
      const res = await apiRequest<InkjetTestResult>('/api/workshop/inkjet-test', {
        method: 'POST',
        body: JSON.stringify({ cupsPrinterName: queueName, inkjetIp: ip }),
      });
      setInkjetStatus(res);
      pushToast(res.message, res.ok ? 'sage' : 'warm');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not test inkjet';
      setInkjetStatus({ ok: false, reachable: false, message: msg });
    } finally {
      setTestingInkjet(false);
    }
  };

  const handleSaveInkjet = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateAdminConfig({
      cupsPrinterName: inkjetQueueDraft.trim(),
      inkjetIp: inkjetIpDraft.trim(),
    });
    pushToast('Saved Inkjet printer settings', 'sage');
    setInkjetModalOpen(false);
  };

  const printerCards = configured3dPrinters.map((cfg) => ({
    cfg,
    live: printers.find((p) => p.id === cfg.id),
  }));

  const renderBambuForm = () => (
    <form onSubmit={handleSave3dPrinter} className="space-y-3.5 text-xs">
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            { id: 'a1-mini' as const, label: 'Bambu A1 Mini', sub: '180 × 180 mm' },
            { id: 'p1s' as const, label: 'Bambu P1S', sub: '256 × 256 mm' },
          ] as const
        ).map((opt) => {
          const active = model3d === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setModel3d(opt.id);
                if (!editing3dId) setName3d(opt.label);
              }}
              className="min-h-[48px] rounded-xl border p-2.5 text-left"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
              }}
            >
              <p className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                {opt.label}
              </p>
              <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                {opt.sub}
              </p>
            </button>
          );
        })}
      </div>

      <label className="block space-y-1">
        <span className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
          Display Name
        </span>
        <input
          type="text"
          value={name3d}
          onChange={(e) => setName3d(e.target.value)}
          className="min-h-[40px] w-full rounded-xl border px-3 text-xs"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
            Local IP
          </span>
          <input
            type="text"
            value={ip3d}
            onChange={(e) => setIp3d(e.target.value)}
            placeholder="192.168.2.12"
            className="font-mono-stamp min-h-[40px] w-full rounded-xl border px-3 text-xs"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
            LAN Access Code
          </span>
          <input
            type="text"
            value={code3d}
            onChange={(e) => setCode3d(e.target.value)}
            placeholder="8-char code"
            className="font-mono-stamp min-h-[40px] w-full rounded-xl border px-3 text-xs"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          />
        </label>
      </div>

      <label className="block space-y-1">
        <span className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
          Serial Number
        </span>
        <input
          type="text"
          value={serial3d}
          onChange={(e) => setSerial3d(e.target.value)}
          placeholder="e.g. 0309CA3A1900698"
          className="font-mono-stamp min-h-[40px] w-full rounded-xl border px-3 text-xs"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        />
      </label>

      {modal3dTest && (
        <div
          className="flex items-start gap-1.5 rounded-xl border px-3 py-2 text-xs"
          style={{
            backgroundColor: modal3dTest.ok ? '#F2F5F2' : '#FAF0EC',
            borderColor: modal3dTest.ok ? 'var(--accent-sage)' : 'var(--accent-primary)',
            color: 'var(--ink-primary)',
          }}
        >
          {modal3dTest.ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent-sage)' }} />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          )}
          <span>{modal3dTest.message}</span>
        </div>
      )}

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          disabled={testing3dId === '__modal__'}
          onClick={() => runBambuTest(ip3d, code3d, serial3d, '__modal__')}
          className="min-h-[44px] rounded-xl border px-3.5 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--accent-sage)',
          }}
        >
          {testing3dId === '__modal__' ? 'Testing...' : 'Test LAN'}
        </button>
        <button
          type="submit"
          className="min-h-[44px] flex-1 rounded-xl px-4 text-xs font-semibold text-white"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          Save 3D Printer
        </button>
      </div>
    </form>
  );

  const renderInkjetForm = () => (
    <form onSubmit={handleSaveInkjet} className="space-y-3.5 text-xs">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor="inkjet-queue-input" className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
            Printer Queue Name
          </label>
          {backendConnected && (
            <button
              type="button"
              onClick={loadDiscoveredPrinters}
              className="inline-flex min-h-[28px] items-center gap-1 text-[11px] font-medium"
              style={{ color: 'var(--accent-primary)' }}
            >
              <RefreshCw className={`h-3 w-3 ${detectingInkjet ? 'animate-spin' : ''}`} />
              <span>Detect Printers</span>
            </button>
          )}
        </div>
        <input
          id="inkjet-queue-input"
          type="text"
          value={inkjetQueueDraft}
          onChange={(e) => setInkjetQueueDraft(e.target.value)}
          placeholder="e.g. EPSON7E11EA"
          className="font-mono-stamp min-h-[40px] w-full rounded-xl border px-3 text-xs"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        />
      </div>

      {discovered && discovered.printers.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
            Active {discovered.source === 'cups' ? 'CUPS' : 'Local'} queues (tap to use):
          </p>
          <div className="flex flex-wrap gap-1.5">
            {discovered.printers.map((name) => {
              const active = inkjetQueueDraft === name;
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setInkjetQueueDraft(name)}
                  className="font-mono-stamp min-h-[34px] rounded-full border px-3 py-1 text-[11px]"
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

      <label className="block space-y-1">
        <span className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
          Inkjet IP Address (Optional — registers IPP/IPPS in Unraid CUPS)
        </span>
        <input
          type="text"
          value={inkjetIpDraft}
          onChange={(e) => {
            setInkjetStatus(null);
            setInkjetIpDraft(e.target.value);
          }}
          placeholder="e.g. 192.168.2.20"
          className="font-mono-stamp min-h-[40px] w-full rounded-xl border px-3 text-xs"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        />
      </label>

      {inkjetStatus && (
        <div
          className="flex items-start gap-1.5 rounded-xl border px-3 py-2 text-xs"
          style={{
            backgroundColor: inkjetStatus.ok ? '#F2F5F2' : '#FAF0EC',
            borderColor: inkjetStatus.ok ? 'var(--accent-sage)' : 'var(--accent-primary)',
            color: 'var(--ink-primary)',
          }}
        >
          {inkjetStatus.ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent-sage)' }} />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          )}
          <span>{inkjetStatus.message}</span>
        </div>
      )}

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          disabled={testingInkjet}
          onClick={() => runInkjetTest(inkjetQueueDraft, inkjetIpDraft)}
          className="min-h-[44px] rounded-xl border px-3.5 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--accent-sage)',
          }}
        >
          {testingInkjet ? 'Testing...' : 'Test Inkjet'}
        </button>
        <button
          type="submit"
          className="min-h-[44px] flex-1 rounded-xl px-4 text-xs font-semibold text-white"
          style={{ backgroundColor: 'var(--accent-sage)' }}
        >
          Save Inkjet
        </button>
      </div>
    </form>
  );

  // If embedded inside a BottomSheet and editing/adding a printer, render inline to avoid nested <dialog>
  if (embeddedInSheet && bambuModalOpen) {
    return (
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setBambuModalOpen(false)}
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold"
            style={{ color: 'var(--accent-primary)' }}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to 3D Printers</span>
          </button>
          <span className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
            {editing3dId ? 'Edit 3D Printer' : 'Add 3D Printer'}
          </span>
        </div>
        <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
          Turn on <strong>LAN Only Mode</strong> on your Bambu printer screen first to view its IP &amp; Access Code.
        </p>
        {renderBambuForm()}
      </div>
    );
  }

  if (embeddedInSheet && inkjetModalOpen) {
    return (
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setInkjetModalOpen(false)}
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold"
            style={{ color: 'var(--accent-primary)' }}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Inkjet Setup</span>
          </button>
          <span className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
            Inkjet Connection
          </span>
        </div>
        {renderInkjetForm()}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {!embeddedInSheet && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif-editorial text-base font-semibold">Studio Printers</h2>
          <div className="flex items-center gap-1.5">
            {show3d && (
              <button
                type="button"
                onClick={openAdd3dModal}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary)',
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add 3D Printer</span>
              </button>
            )}
            {showInkjet && (
              <button
                type="button"
                onClick={openInkjetModal}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{hasInkjetConfigured ? 'Inkjet Setup' : 'Add Inkjet'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3D Book Blank Printers */}
      {show3d && (
        <div className="space-y-2.5">
          {printerCards.length === 0 ? (
            <div
              className="rounded-2xl border border-dashed p-4 flex items-center justify-between gap-3"
              style={{
                backgroundColor: 'rgba(255, 253, 249, 0.72)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="space-y-0.5">
                <p className="text-[13px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  No 3D printer added yet
                </p>
                <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                  Connect your Bambu A1 Mini or P1S in LAN mode to print mini book blanks.
                </p>
              </div>
              <button
                type="button"
                onClick={openAdd3dModal}
                className="shrink-0 min-h-[42px] rounded-xl px-3.5 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                + Add 3D
              </button>
            </div>
          ) : (
            printerCards.map(({ cfg, live }) => {
              const selected = selectedPrinterId === cfg.id;
              const status = live?.status ?? 'ready';
              const isPrinting = status === 'printing';
              const isOffline = status === 'offline';
              const testState = status3dById[cfg.id];
              const isTesting = testing3dId === cfg.id;
              const amsTrays = live?.amsTrays ?? [];

              return (
                <div
                  key={cfg.id}
                  className="rounded-2xl border p-3.5 space-y-2.5 transition-all"
                  style={{
                    backgroundColor: embeddedInSheet ? 'var(--bg-canvas)' : 'var(--bg-surface)',
                    borderColor: selected ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectPrinter(cfg.id as BambuPrinterId)}
                      className="min-w-0 flex-1 text-left space-y-1"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                          {cfg.name}
                        </p>
                        <span
                          className="font-mono-stamp rounded-full px-2 py-0.5 text-[10px] font-medium"
                          style={{
                            backgroundColor: embeddedInSheet ? 'var(--bg-surface)' : 'var(--bg-canvas)',
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          {cfg.model === 'p1s' ? '256mm bed' : '180mm bed'}
                        </span>
                        {live?.nozzleDiameter && (
                          <span
                            className="font-mono-stamp rounded-full px-2 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: 'rgba(94, 114, 97, 0.12)',
                              color: 'var(--accent-sage)',
                            }}
                          >
                            {live.nozzleDiameter} mm
                          </span>
                        )}
                        {live && (
                          <span
                            className="font-mono-stamp rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            style={{
                              backgroundColor: isOffline
                                ? '#FAF0EC'
                                : isPrinting
                                  ? 'var(--accent-soft)'
                                  : '#EDF3EE',
                              color: isOffline || isPrinting
                                ? 'var(--accent-primary)'
                                : 'var(--accent-sage)',
                            }}
                          >
                            {isOffline
                              ? 'Offline'
                              : isPrinting
                                ? `Printing ${live.progressPercent ?? 0}%`
                                : 'Ready'}
                          </span>
                        )}
                      </div>
                      <p className="font-mono-stamp text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                        {cfg.ip}
                        {amsTrays.length === 0 ? ` • ${cfg.filamentLabel || 'Matte Ivory PLA'}` : ''}
                      </p>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {backendConnected && (
                        <button
                          type="button"
                          disabled={refreshingTelemetry}
                          aria-label={`Refresh live status for ${cfg.name}`}
                          onClick={async () => {
                            setRefreshingTelemetry(true);
                            await refreshPrinters(true);
                            setRefreshingTelemetry(false);
                          }}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${refreshingTelemetry ? 'animate-spin' : ''}`} />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isTesting}
                        onClick={() => runBambuTest(cfg.ip, cfg.accessCode, cfg.serial, cfg.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--accent-sage)',
                        }}
                      >
                        {isTesting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Wifi className="h-3.5 w-3.5" />
                        )}
                        <span>Test</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit3dModal(cfg)}
                        aria-label={`Edit ${cfg.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove3dPrinter(cfg.id)}
                        aria-label={`Remove ${cfg.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {amsTrays.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {amsTrays.map((tray) => (
                        <span
                          key={tray.trayIndex}
                          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px]"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--ink-primary)',
                          }}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: tray.colorHex }}
                            aria-hidden="true"
                          />
                          <span className="font-semibold">{tray.subBrand || tray.material}</span>
                          <span className="font-mono-stamp text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                            {tray.isExternal ? 'Ext' : tray.label}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}

                  {testState && (
                    <div
                      className="flex items-start gap-1.5 rounded-xl border px-2.5 py-2 text-xs leading-snug"
                      style={{
                        backgroundColor: testState.ok ? '#F2F5F2' : '#FAF0EC',
                        borderColor: testState.ok ? 'var(--accent-sage)' : 'var(--accent-primary)',
                        color: 'var(--ink-primary)',
                      }}
                    >
                      {testState.ok ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-sage)' }} />
                      ) : (
                        <WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                      )}
                      <span>{testState.message}</span>
                    </div>
                  )}

                  {live?.lastError && !isPrinting && (
                    <div
                      className="flex items-start gap-1.5 rounded-xl border px-2.5 py-2 text-xs leading-snug"
                      style={{
                        backgroundColor: '#FAF0EC',
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--ink-primary)',
                      }}
                    >
                      <AlertTriangle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--accent-primary)' }}
                      />
                      <span>{live.lastError}</span>
                    </div>
                  )}

                  {isPrinting && live && (() => {
                    const etaText = formatEtaRemaining(live.etaMinutes);
                    return (
                      <div className="space-y-1.5 pt-1">
                        <div
                          className="h-1.5 w-full overflow-hidden rounded-full"
                          style={{ backgroundColor: 'var(--bg-surface)' }}
                        >
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${live.progressPercent ?? 10}%`,
                              backgroundColor: 'var(--accent-primary)',
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate" style={{ color: 'var(--ink-secondary)' }}>
                            {live.statusLabel || `Printing ${live.progressPercent ?? 0}%`}
                            {live.activePlateTitle ? ` · ${live.activePlateTitle}` : ''}
                          </span>
                          <div className="flex shrink-0 items-center gap-2">
                            {etaText && (
                              <span
                                className="font-mono-stamp"
                                style={{ color: 'var(--ink-secondary)' }}
                              >
                                {etaText}
                              </span>
                            )}
                            {!live.telemetryLive && (
                              <button
                                type="button"
                                onClick={() => onFinishNow(cfg.id as BambuPrinterId)}
                                className="font-semibold underline"
                                style={{ color: 'var(--accent-primary)' }}
                              >
                                Finish Demo
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })
          )}

          {embeddedInSheet && printerCards.length > 0 && (
            <button
              type="button"
              onClick={openAdd3dModal}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold"
              style={{
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              <Plus className="h-4 w-4" />
              <span>Add Another 3D Printer</span>
            </button>
          )}
        </div>
      )}

      {/* Inkjet Printer Card */}
      {showInkjet && (
        hasInkjetConfigured ? (
          <div
            className="rounded-2xl border p-3.5 space-y-2.5"
            style={{
              backgroundColor: embeddedInSheet ? 'var(--bg-canvas)' : 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Printer className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                  <p className="text-[13px] font-semibold truncate" style={{ color: 'var(--ink-primary)' }}>
                    {adminConfig.cupsPrinterName || adminConfig.inkjetIp}
                  </p>
                </div>
                <p className="font-mono-stamp mt-0.5 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                  {adminConfig.inkjetIp ? `IPP ${adminConfig.inkjetIp}` : 'Using active printer queue'}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={testingInkjet}
                  onClick={() =>
                    runInkjetTest(adminConfig.cupsPrinterName, adminConfig.inkjetIp ?? '')
                  }
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--accent-sage)',
                  }}
                >
                  {testingInkjet ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wifi className="h-3.5 w-3.5" />
                  )}
                  <span>Test</span>
                </button>
                <button
                  type="button"
                  onClick={openInkjetModal}
                  aria-label="Edit Inkjet printer"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={removeInkjetPrinter}
                  aria-label="Remove Inkjet printer"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {inkjetStatus && !inkjetModalOpen && (
              <div
                className="flex items-start gap-1.5 rounded-xl border px-2.5 py-2 text-xs leading-snug"
                style={{
                  backgroundColor: inkjetStatus.ok ? '#F2F5F2' : '#FAF0EC',
                  borderColor: inkjetStatus.ok ? 'var(--accent-sage)' : 'var(--accent-primary)',
                  color: 'var(--ink-primary)',
                }}
              >
                {inkjetStatus.ok ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-sage)' }} />
                ) : (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                )}
                <span>{inkjetStatus.message}</span>
              </div>
            )}
          </div>
        ) : (
          <div
            className="rounded-2xl border border-dashed p-4 flex items-center justify-between gap-3"
            style={{
              backgroundColor: 'rgba(255, 253, 249, 0.72)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="space-y-0.5">
              <p className="text-[13px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                No Inkjet configured yet
              </p>
              <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                Connect your sticker inkjet via CUPS or Windows queue for 1-tap sheet printing.
              </p>
            </div>
            <button
              type="button"
              onClick={openInkjetModal}
              className="shrink-0 min-h-[42px] rounded-xl border px-3.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              + Add Inkjet
            </button>
          </div>
        )
      )}

      {!embeddedInSheet && (
        <>
          <BottomSheet
            open={bambuModalOpen}
            onClose={() => setBambuModalOpen(false)}
            title={editing3dId ? 'Edit 3D Printer' : 'Add 3D Printer'}
            subtitle="Enable LAN Only Mode on your Bambu printer first"
          >
            {renderBambuForm()}
          </BottomSheet>

          <BottomSheet
            open={inkjetModalOpen}
            onClose={() => setInkjetModalOpen(false)}
            title="Inkjet Printer Setup"
            subtitle="Pick a detected printer or enter an IPP address (supports HTTP/HTTPS)"
          >
            {renderInkjetForm()}
          </BottomSheet>
        </>
      )}
    </div>
  );
};
