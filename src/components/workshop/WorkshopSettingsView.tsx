import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type { BambuPrinterId } from '../../types/workshop';
import { BottomSheet } from '../layout/BottomSheet';
import { AdminSetupAccordion } from './AdminSetupAccordion';
import { InkjetCalibrationCard } from './InkjetCalibrationCard';
import { PlateLibraryManager, type PlateCategoryOption } from './PlateLibraryManager';
import { PrinterPickerCard } from './PrinterPickerCard';
import {
  BackCoverSelector,
  BookSizeSelector,
  NfcPairingSelector,
  WrapTrimSelector,
} from './StudioPreferencesCard';

export type SettingsSheetId =
  | 'set-size'
  | 'set-back'
  | 'set-nfc'
  | 'set-trim'
  | 'printers-3d'
  | 'inkjet'
  | 'alignment'
  | 'stl'
  | 'reset';

interface WorkshopSettingsViewProps {
  onBack: () => void;
  initialSheet?: SettingsSheetId | null;
  initialPlateCategory?: PlateCategoryOption;
  onClearInitialSheet?: () => void;
}

const SHEET_META: Record<SettingsSheetId, { title: string; subtitle?: string }> = {
  'set-size': { title: 'Book Sizes', subtitle: 'Choose how book blank thicknesses are grouped' },
  'set-back': { title: 'Back Cover Design', subtitle: 'Default layout for newly printed covers' },
  'set-nfc': { title: 'Tap-to-Open NFC Tags', subtitle: 'Control how books move onto your shelf' },
  'set-trim': { title: 'Sticker Trim Edge', subtitle: 'Adjust print edge overlap for your label paper' },
  'printers-3d': { title: '3D Printers', subtitle: 'Bambu LAN connections & live status' },
  inkjet: { title: 'Sticker Printer (Inkjet)', subtitle: 'CUPS queue or IPP network printer' },
  alignment: { title: 'Sticker Sheet Alignment', subtitle: 'Test grid printouts & PLS504 sheet margins' },
  stl: { title: '3D Files & Custom Plates', subtitle: 'Download STLs or upload custom .gcode.3mf files' },
  reset: { title: 'Reset Book Library', subtitle: 'Manage NFC tag pool & library data' },
};

interface SettingsRowProps {
  label: string;
  subtitle?: string;
  value?: string;
  valueColor?: string;
  labelColor?: string;
  onClick: () => void;
}

const SettingsRow: React.FC<SettingsRowProps> = ({
  label,
  subtitle,
  value,
  valueColor = 'var(--accent-primary)',
  labelColor = 'var(--ink-primary)',
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors hover:bg-[#F6F2E9]/70"
    style={{ borderColor: 'var(--border-hairline)' }}
  >
    <div className="min-w-0">
      <p className="text-[13.5px] font-medium leading-snug" style={{ color: labelColor }}>
        {label}
      </p>
      {subtitle && (
        <p className="text-[11.5px] leading-snug truncate mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
          {subtitle}
        </p>
      )}
    </div>
    <span className="flex items-center gap-1 shrink-0 text-xs font-semibold" style={{ color: valueColor }}>
      {value && <span>{value}</span>}
      <ChevronRight className="h-4 w-4" style={{ color: 'var(--ink-secondary)' }} />
    </span>
  </button>
);

export const WorkshopSettingsView: React.FC<WorkshopSettingsViewProps> = ({
  onBack,
  initialSheet = null,
  initialPlateCategory = 'mixed-jar',
  onClearInitialSheet,
}) => {
  const {
    backendConnected,
    books,
    printers,
    uploadedPlates,
    configured3dPrinters,
    selectedPrinterId,
    setSelectedPrinterId,
    uploadRestockPlate,
    deleteRestockPlate,
    finishActivePrintNow,
    bookSizeMode,
    nfcEnabled,
    defaultBackCoverStyle,
    wrapBleedMm,
    sheetMode,
    adminConfig,
  } = useStudio();

  const [activeSheet, setActiveSheet] = useState<SettingsSheetId | null>(initialSheet);
  const backButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    backButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (initialSheet) {
      setActiveSheet(initialSheet);
      onClearInitialSheet?.();
    }
  }, [initialSheet, onClearInitialSheet]);

  const selectedPrinter = printers.find((p) => p.id === selectedPrinterId) ?? printers[0];

  const backCoverLabel =
    defaultBackCoverStyle === 'quote'
      ? 'Favorite Quote'
      : defaultBackCoverStyle === 'bookplate'
        ? 'Bookplate'
        : 'Minimal';

  const printerNamesSummary =
    configured3dPrinters.length > 0
      ? configured3dPrinters.map((p) => p.name.replace(/^Bambu\s+/i, '')).join(', ')
      : 'Not connected yet';

  const inkjetSummary =
    adminConfig.cupsPrinterName?.trim() || adminConfig.inkjetIp?.trim() || 'Not set up yet';

  const alignmentSummary =
    sheetMode === 'avery-94237' ? 'Avery 94237' : 'PLS504 / OL996';

  return (
    <div className="min-h-full pb-10">
      <header
        className="sticky top-0 z-20 px-4 pt-3.5 pb-3 border-b backdrop-blur-sm flex items-center gap-3"
        style={{
          backgroundColor: 'rgba(246, 242, 233, 0.94)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <button
          ref={backButtonRef}
          type="button"
          onClick={onBack}
          aria-label="Back to Workshop"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors hover:bg-[#F2E2DA]/40"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)',
          }}
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <h1
            className="font-serif-editorial text-[22px] font-semibold tracking-tight leading-none"
            style={{ color: 'var(--ink-primary)' }}
          >
            Settings
          </h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
            One-time setup &amp; preferences
          </p>
        </div>
      </header>

      <div className="px-4 py-4 space-y-6">
        {/* Group 1: Book & Sticker Style */}
        <section className="space-y-2">
          <h2
            className="px-1 text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ink-secondary)' }}
          >
            Book &amp; Sticker Style
          </h2>
          <div
            className="rounded-2xl border divide-y overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <SettingsRow
              label="Book Sizes"
              value={bookSizeMode === 'dimensional' ? 'Assorted' : 'All Same'}
              onClick={() => setActiveSheet('set-size')}
            />
            <SettingsRow
              label="Back Cover Design"
              value={backCoverLabel}
              onClick={() => setActiveSheet('set-back')}
            />
            <SettingsRow
              label="Tap-to-Open NFC Tags"
              value={nfcEnabled ? 'On' : 'Off'}
              valueColor={nfcEnabled ? 'var(--accent-sage)' : 'var(--accent-primary)'}
              onClick={() => setActiveSheet('set-nfc')}
            />
            <SettingsRow
              label="Sticker Trim Edge"
              value={
                wrapBleedMm === 0
                  ? 'Exact (0 mm)'
                  : wrapBleedMm === 0.75
                    ? 'Gentle (0.75 mm)'
                    : 'Full (1.5 mm)'
              }
              onClick={() => setActiveSheet('set-trim')}
            />
          </div>
        </section>

        {/* Group 2: My Printers */}
        <section className="space-y-2">
          <h2
            className="px-1 text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ink-secondary)' }}
          >
            My Printers
          </h2>
          <div
            className="rounded-2xl border divide-y overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <SettingsRow
              label="3D Printers"
              subtitle={printerNamesSummary}
              onClick={() => setActiveSheet('printers-3d')}
            />
            <SettingsRow
              label="Sticker Printer (Inkjet)"
              subtitle={inkjetSummary}
              onClick={() => setActiveSheet('inkjet')}
            />
            <SettingsRow
              label="Sticker Sheet Alignment"
              subtitle={alignmentSummary}
              value="Test"
              onClick={() => setActiveSheet('alignment')}
            />
          </div>
        </section>

        {/* Group 3: Advanced & Troubleshooting */}
        <section className="space-y-2">
          <div className="px-1 space-y-0.5">
            <h2
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Advanced &amp; Troubleshooting
            </h2>
            <p className="text-[11.5px]" style={{ color: 'var(--ink-secondary)' }}>
              Rarely needed — for custom 3D files or resetting shelf data
            </p>
          </div>
          <div
            className="rounded-2xl border divide-y overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <SettingsRow
              label="3D Files & Custom Plates"
              subtitle={`${uploadedPlates.length} sliced plate${uploadedPlates.length === 1 ? '' : 's'} • Download STLs`}
              onClick={() => setActiveSheet('stl')}
            />
            <SettingsRow
              label="Reset Book Library"
              labelColor="var(--accent-primary)"
              subtitle={`${books.length} books • ${adminConfig.nfcPoolPaired}/${adminConfig.nfcPoolTotal} NFC tags`}
              onClick={() => setActiveSheet('reset')}
            />
          </div>
        </section>
      </div>

      {/* Focused Drill-Down Sheet */}
      <BottomSheet
        open={Boolean(activeSheet)}
        onClose={() => setActiveSheet(null)}
        title={activeSheet ? SHEET_META[activeSheet].title : ''}
        subtitle={activeSheet ? SHEET_META[activeSheet].subtitle : undefined}
      >
        {activeSheet === 'set-size' && <BookSizeSelector />}
        {activeSheet === 'set-back' && <BackCoverSelector />}
        {activeSheet === 'set-nfc' && <NfcPairingSelector />}
        {activeSheet === 'set-trim' && <WrapTrimSelector />}
        {activeSheet === 'printers-3d' && (
          <PrinterPickerCard
            mode="3d"
            embeddedInSheet
            printers={printers}
            selectedPrinterId={selectedPrinter?.id ?? selectedPrinterId}
            onSelectPrinter={setSelectedPrinterId}
            onFinishNow={finishActivePrintNow}
          />
        )}
        {activeSheet === 'inkjet' && (
          <PrinterPickerCard
            mode="inkjet"
            embeddedInSheet
            printers={printers}
            selectedPrinterId={selectedPrinter?.id ?? selectedPrinterId}
            onSelectPrinter={setSelectedPrinterId}
            onFinishNow={finishActivePrintNow}
          />
        )}
        {activeSheet === 'alignment' && <InkjetCalibrationCard variant="sheet" />}
        {activeSheet === 'stl' && (
          <PlateLibraryManager
            selectedPrinter={selectedPrinter}
            printerId={(selectedPrinter?.id ?? selectedPrinterId) as BambuPrinterId}
            nfcEnabled={nfcEnabled}
            uploadedPlates={uploadedPlates}
            backendConnected={backendConnected}
            initialCategory={initialPlateCategory}
            onUploadPlate={uploadRestockPlate}
            onDeletePlate={deleteRestockPlate}
          />
        )}
        {activeSheet === 'reset' && <AdminSetupAccordion variant="sheet" />}
      </BottomSheet>
    </div>
  );
};
