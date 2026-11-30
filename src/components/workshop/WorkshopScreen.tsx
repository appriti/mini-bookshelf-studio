import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  FileSpreadsheet,
  RefreshCw,
  Settings,
  Sparkles,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { BambuPrinterId, RestockPlate } from '../../types/workshop';
import { BottomSheet } from '../layout/BottomSheet';
import { BuildPlateSafetyModal } from './BuildPlateSafetyModal';
import { CoverLibraryCard } from './CoverLibraryCard';
import { GoodreadsImportCard } from './GoodreadsImportCard';
import type { PlateCategoryOption } from './PlateLibraryManager';
import { formatEtaRemaining } from './PrinterPickerCard';
import { RestockPlateGrid } from './RestockPlateGrid';
import {
  BackCoverSelector,
  BookSizeSelector,
  NfcPairingSelector,
  WrapTrimSelector,
} from './StudioPreferencesCard';
import { type SettingsSheetId, WorkshopSettingsView } from './WorkshopSettingsView';

type BenchSheetId = 'goodreads' | 'covers' | 'book-style' | null;

export const WorkshopScreen: React.FC = () => {
  const navigate = useNavigate();
  const {
    backendConnected,
    books,
    printers,
    configured3dPrinters,
    selectedPrinterId,
    setSelectedPrinterId,
    startRestock,
    finishActivePrintNow,
    refreshPrinters,
    bookSizeMode,
    nfcEnabled,
    defaultBackCoverStyle,
    wrapBleedMm,
    coverFetchStatus,
  } = useStudio();

  const [pendingPlate, setPendingPlate] = useState<RestockPlate | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [initialSettingsSheet, setInitialSettingsSheet] = useState<SettingsSheetId | null>(null);
  const [initialPlateCategory, setInitialPlateCategory] = useState<PlateCategoryOption>('mixed-jar');
  const [benchSheet, setBenchSheet] = useState<BenchSheetId>(null);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const settingsBtnRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const wasSettingsOpen = useRef(false);

  const selectedPrinter = useMemo(
    () => printers.find((p) => p.id === selectedPrinterId) ?? printers[0],
    [printers, selectedPrinterId]
  );

  const coverStats = useMemo(() => {
    const cached = books.filter(
      (b) =>
        b.coverMode === 'custom' ||
        (b.coverMode === 'publisher' && b.publisherCoverUrl?.startsWith('/api/books/'))
    ).length;
    return {
      cached,
      missing: Math.max(0, books.length - cached),
      total: books.length,
    };
  }, [books]);

  useEffect(() => {
    const scroller = rootRef.current?.closest('.studio-scroller');
    if (scroller) scroller.scrollTop = 0;

    if (wasSettingsOpen.current && !settingsOpen) {
      settingsBtnRef.current?.focus();
    }
    wasSettingsOpen.current = settingsOpen;
  }, [settingsOpen]);

  const handleConfirmRestock = async (amsTrayIndex?: number, uploadedPlateId?: string) => {
    if (!pendingPlate) return;
    try {
      await startRestock(selectedPrinter?.id ?? selectedPrinterId, pendingPlate.id, {
        amsTrayIndex,
        uploadedPlateId,
      });
    } catch {
      // toast already shown by StudioContext
    } finally {
      setPendingPlate(null);
    }
  };

  if (settingsOpen) {
    return (
      <div ref={rootRef} className="min-h-full">
        <WorkshopSettingsView
          onBack={() => setSettingsOpen(false)}
          initialSheet={initialSettingsSheet}
          initialPlateCategory={initialPlateCategory}
          onClearInitialSheet={() => setInitialSettingsSheet(null)}
        />
      </div>
    );
  }

  const hasPrinterSetup = configured3dPrinters.length > 0 || printers.length > 0;
  const isPrinting = selectedPrinter?.status === 'printing';
  const isOffline = selectedPrinter?.status === 'offline';
  const loadedTray = selectedPrinter?.amsTrays?.[0];
  const loadedColorName =
    loadedTray?.subBrand || loadedTray?.material || selectedPrinter?.filamentLabel || 'PLA ready';

  const backCoverSummary =
    defaultBackCoverStyle === 'quote'
      ? 'Favorite Quote'
      : defaultBackCoverStyle === 'bookplate'
        ? 'Library Bookplate'
        : 'Minimal Back';

  const bleedSummary =
    wrapBleedMm === 0 ? 'Exact Trim' : wrapBleedMm === 0.75 ? '0.75 mm Bleed' : '1.5 mm Bleed';

  const coverBadgeText = coverFetchStatus.running
    ? 'Syncing...'
    : coverStats.missing > 0
      ? `${coverStats.missing} missing`
      : 'All caught up ✓';

  return (
    <div ref={rootRef} className="min-h-full pb-10">
      <header
        className="sticky top-0 z-20 px-4 pt-3 pb-3 border-b backdrop-blur-sm space-y-2.5"
        style={{
          backgroundColor: 'rgba(246, 242, 233, 0.94)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate('/print')}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors hover:bg-[#F2E2DA]/40 active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            <ArrowLeft className="h-4 w-4" style={{ color: 'var(--ink-secondary)' }} aria-hidden="true" />
            <span>Craft Lane</span>
          </button>

          <button
            ref={settingsBtnRef}
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors hover:bg-[#F2E2DA]/40 active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            <Settings className="h-4 w-4" style={{ color: 'var(--ink-secondary)' }} aria-hidden="true" />
            <span>Settings</span>
          </button>
        </div>

        <div className="min-w-0">
          <h1
            className="font-serif-editorial text-[22px] font-semibold tracking-tight leading-none"
            style={{ color: 'var(--ink-primary)' }}
          >
            Workshop
          </h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
            Print mini books &amp; update your shelf
          </p>
        </div>
      </header>

      <div className="px-4 py-4 space-y-5">
        {/* Section 1: Printer Status + 1-Tap Mini Book Blanks */}
        {!hasPrinterSetup ? (
          <section
            aria-label="Connect your 3D printer"
            className="rounded-2xl border p-4 space-y-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--accent-primary)',
            }}
          >
            <div className="space-y-1">
              <h2
                className="font-serif-editorial text-[17px] font-semibold"
                style={{ color: 'var(--ink-primary)' }}
              >
                Connect Your 3D Printer
              </h2>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                Once connected, you&apos;ll be able to print mini book blanks straight from your phone in one tap.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setInitialSettingsSheet('printers-3d');
                setSettingsOpen(true);
              }}
              className="flex min-h-[46px] w-full items-center justify-center rounded-xl text-[13.5px] font-semibold text-white transition-transform active:scale-[0.99]"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Set Up My Printer Now
            </button>
          </section>
        ) : (
          <div className="space-y-4">
            {/* Live Printing Hero OR Calm Ready Strip */}
            {isPrinting && selectedPrinter ? (
              <div className="space-y-2">
                {printers.length > 1 && (
                  <div className="flex items-center justify-end gap-1.5">
                    {printers.map((p) => {
                      const active = p.id === selectedPrinter.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSelectedPrinterId(p.id)}
                          className="min-h-[44px] rounded-full border px-3.5 text-xs font-semibold transition-colors"
                          style={{
                            backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                            borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                            color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                          }}
                        >
                          {p.name.replace(/^Bambu\s+/i, '')}
                        </button>
                      );
                    })}
                  </div>
                )}

                {(() => {
                  const pct = selectedPrinter.progressPercent ?? 10;
                  const etaText = formatEtaRemaining(selectedPrinter.etaMinutes);
                  return (
                    <section
                      aria-label="Active 3D print status"
                      className="rounded-2xl border p-4 space-y-3"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--accent-primary)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p
                            className="text-[11px] font-semibold uppercase tracking-wider"
                            style={{ color: 'var(--accent-primary)' }}
                          >
                            Now Printing • {selectedPrinter.name}
                          </p>
                          <p
                            className="font-serif-editorial text-[16px] font-semibold truncate mt-0.5"
                            style={{ color: 'var(--ink-primary)' }}
                          >
                            {selectedPrinter.activePlateTitle || 'Mini Book Batch'}
                          </p>
                        </div>
                        {etaText && (
                          <span
                            className="font-mono-stamp shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold"
                            style={{
                              backgroundColor: 'var(--accent-soft)',
                              color: 'var(--accent-primary)',
                            }}
                          >
                            {etaText}
                          </span>
                        )}
                      </div>

                      <div
                        role="progressbar"
                        aria-label="3D print progress"
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="h-2.5 w-full overflow-hidden rounded-full"
                        style={{ backgroundColor: 'var(--bg-canvas)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: 'var(--accent-primary)',
                          }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate" style={{ color: 'var(--ink-secondary)' }}>
                          {selectedPrinter.statusLabel || `Printing ${pct}%`}
                        </span>
                        {!selectedPrinter.telemetryLive && (
                          <button
                            type="button"
                            onClick={() => finishActivePrintNow(selectedPrinter.id as BambuPrinterId)}
                            className="inline-flex min-h-[44px] shrink-0 items-center px-2 font-semibold underline"
                            style={{ color: 'var(--accent-primary)' }}
                          >
                            Finish Demo
                          </button>
                        )}
                      </div>
                    </section>
                  );
                })()}
              </div>
            ) : (
              selectedPrinter && (
                <div className="space-y-2">
                  <div
                    className="rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: isOffline
                            ? 'var(--accent-primary)'
                            : 'var(--accent-sage)',
                        }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p
                          className="text-[13px] font-semibold leading-tight truncate"
                          style={{ color: 'var(--ink-primary)' }}
                        >
                          {selectedPrinter.name} {isOffline ? 'is offline' : 'is ready'}
                        </p>
                        <p
                          className="text-xs flex items-center gap-1.5 truncate mt-0.5"
                          style={{ color: 'var(--ink-secondary)' }}
                        >
                          {loadedTray && (
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full border border-black/15 shrink-0"
                              style={{ backgroundColor: loadedTray.colorHex }}
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate">{loadedColorName}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {printers.length > 1 && (
                        <div
                          className="flex items-center gap-0.5 rounded-xl border p-0.5"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--border-hairline)',
                          }}
                          role="group"
                          aria-label="Choose active 3D printer"
                        >
                          {printers.map((p) => {
                            const active = p.id === selectedPrinter.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setSelectedPrinterId(p.id)}
                                className="min-h-[44px] rounded-lg px-3 text-xs font-semibold transition-all"
                                style={{
                                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                                  color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                                  boxShadow: active ? '0 1px 2px rgba(36, 31, 28, 0.08)' : 'none',
                                }}
                              >
                                {p.name.replace(/^Bambu\s+/i, '')}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {backendConnected && (
                        <button
                          type="button"
                          disabled={refreshingStatus}
                          aria-label="Refresh printer status"
                          onClick={async () => {
                            setRefreshingStatus(true);
                            await refreshPrinters(true);
                            setRefreshingStatus(false);
                          }}
                          className="flex h-11 w-11 items-center justify-center rounded-xl border"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
                        </button>
                      )}
                    </div>
                  </div>

                  {selectedPrinter.lastError && (
                    <div
                      className="flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-snug"
                      style={{
                        backgroundColor: '#FAF0EC',
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--ink-primary)',
                      }}
                    >
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0"
                        style={{ color: 'var(--accent-primary)' }}
                      />
                      <span>{selectedPrinter.lastError}</span>
                    </div>
                  )}
                </div>
              )
            )}

            <RestockPlateGrid
              selectedPrinter={selectedPrinter}
              printerId={(selectedPrinter?.id ?? selectedPrinterId) as BambuPrinterId}
              bookSizeMode={bookSizeMode}
              onRequestStartPlate={setPendingPlate}
              onOpenPlateSetup={(cat) => {
                setInitialPlateCategory(cat);
                setInitialSettingsSheet('stl');
                setSettingsOpen(true);
              }}
            />
          </div>
        )}

        {/* Section 2: Keep Your Library Fresh (Bento Grid) */}
        <section aria-label="Library updates" className="space-y-2.5">
          <h2 className="font-serif-editorial text-[17px] font-semibold px-0.5">
            Keep Your Library Fresh
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setBenchSheet('goodreads')}
              className="rounded-2xl border p-3.5 text-left flex flex-col justify-between min-h-[108px] transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center justify-between">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: 'var(--accent-sage-soft)',
                    color: 'var(--accent-sage-ink)',
                  }}
                >
                  <FileSpreadsheet className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2.5">
                <p className="text-[13.5px] font-semibold leading-tight" style={{ color: 'var(--ink-primary)' }}>
                  Import from Goodreads
                </p>
                <p className="text-[11.5px] mt-1 leading-tight" style={{ color: 'var(--ink-secondary)' }}>
                  Bring in books &amp; notes
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setBenchSheet('covers')}
              className="rounded-2xl border p-3.5 text-left flex flex-col justify-between min-h-[108px] transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-xl"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                >
                  <Sparkles className="h-4 w-4" />
                </span>
                <span
                  className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold truncate"
                  style={{
                    backgroundColor:
                      coverStats.missing > 0 && !coverFetchStatus.running
                        ? 'var(--accent-soft)'
                        : 'var(--accent-sage-soft)',
                    color:
                      coverStats.missing > 0 && !coverFetchStatus.running
                        ? 'var(--accent-primary)'
                        : 'var(--accent-sage-ink)',
                  }}
                >
                  {coverBadgeText}
                </span>
              </div>
              <div className="mt-2.5">
                <p className="text-[13.5px] font-semibold leading-tight" style={{ color: 'var(--ink-primary)' }}>
                  Update Book Covers
                </p>
                <p className="text-[11.5px] mt-1 leading-tight" style={{ color: 'var(--ink-secondary)' }}>
                  {coverStats.cached} of {coverStats.total} saved
                </p>
              </div>
            </button>
          </div>
        </section>

        {/* Section 3: My Book Style Summary */}
        <button
          type="button"
          onClick={() => setBenchSheet('book-style')}
          className="w-full min-h-[58px] rounded-2xl border px-4 py-3 flex items-center justify-between gap-2 text-left transition-colors hover:bg-[#FFFDF9]/80"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
              My Book Style
            </p>
            <p className="text-xs truncate mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
              {bookSizeMode === 'dimensional' ? 'Assorted Sizes' : 'All Same Size'} ·{' '}
              {backCoverSummary} · {bleedSummary} · {nfcEnabled ? 'Tap-to-Open NFC' : 'No NFC Needed'}
            </p>
          </div>
          <span
            className="inline-flex items-center gap-0.5 shrink-0 text-xs font-semibold"
            style={{ color: 'var(--accent-primary)' }}
          >
            <span>Customize</span>
            <ChevronRight className="h-4 w-4" />
          </span>
        </button>
      </div>

      {/* Bench Bottom Sheets */}
      <BottomSheet
        open={benchSheet === 'goodreads'}
        onClose={() => setBenchSheet(null)}
        title="Import from Goodreads"
        subtitle="Add finished books, ratings & notes to To Print"
      >
        <GoodreadsImportCard variant="sheet" onImportComplete={() => setBenchSheet(null)} />
      </BottomSheet>

      <BottomSheet
        open={benchSheet === 'covers'}
        onClose={() => setBenchSheet(null)}
        title="Update Book Covers"
        subtitle="Fetches missing publisher covers in the background"
      >
        <CoverLibraryCard variant="sheet" />
      </BottomSheet>

      <BottomSheet
        open={benchSheet === 'book-style'}
        onClose={() => setBenchSheet(null)}
        title="My Book Style"
        subtitle="Controls blank sizes, back covers, and NFC pairing"
      >
        <div className="space-y-5">
          <BookSizeSelector />
          <BackCoverSelector />
          <WrapTrimSelector />
          <NfcPairingSelector />
        </div>
      </BottomSheet>

      {/* Safe Print Confirmation Modal */}
      <BuildPlateSafetyModal
        open={Boolean(pendingPlate)}
        printer={selectedPrinter}
        plate={pendingPlate}
        onCancel={() => setPendingPlate(null)}
        onConfirmStart={handleConfirmRestock}
      />
    </div>
  );
};
