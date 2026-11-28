import React, { useMemo, useState } from 'react';
import { useStudio } from '../../state/StudioContext';
import type { RestockPlate } from '../../types/workshop';
import { AdminSetupAccordion } from './AdminSetupAccordion';
import { BuildPlateSafetyModal } from './BuildPlateSafetyModal';
import { CoverLibraryCard } from './CoverLibraryCard';
import { GoodreadsImportCard } from './GoodreadsImportCard';
import { InkjetCalibrationCard } from './InkjetCalibrationCard';
import { PrinterPickerCard } from './PrinterPickerCard';
import { RestockPlateGrid } from './RestockPlateGrid';
import { StudioPreferencesCard } from './StudioPreferencesCard';

export const WorkshopScreen: React.FC = () => {
  const {
    backendConnected,
    printers,
    uploadedPlates,
    configured3dPrinters,
    selectedPrinterId,
    setSelectedPrinterId,
    startRestock,
    uploadRestockPlate,
    deleteRestockPlate,
    finishActivePrintNow,
    bookSizeMode,
    nfcEnabled,
  } = useStudio();

  const [pendingPlate, setPendingPlate] = useState<RestockPlate | null>(null);

  const selectedPrinter = useMemo(
    () => printers.find((p) => p.id === selectedPrinterId) ?? printers[0],
    [printers, selectedPrinterId]
  );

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

  return (
    <div className="min-h-full pb-10">
      <header
        className="px-4 pt-3.5 pb-2.5 border-b"
        style={{
          backgroundColor: 'rgba(246, 242, 233, 0.94)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <h1 className="font-serif-editorial text-[22px] font-semibold tracking-tight leading-none">
          Workshop
        </h1>
        <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
          Add printers, restock plastic blanks, and import Goodreads
        </p>
      </header>

      <div className="px-4 py-4 space-y-5">
        <StudioPreferencesCard />

        <PrinterPickerCard
          printers={printers}
          selectedPrinterId={selectedPrinter?.id ?? selectedPrinterId}
          onSelectPrinter={setSelectedPrinterId}
          onFinishNow={finishActivePrintNow}
        />

        {(configured3dPrinters.length > 0 || printers.length > 0) && (
          <RestockPlateGrid
            selectedPrinter={selectedPrinter}
            printerId={(selectedPrinter?.id ?? selectedPrinterId) as 'a1-mini' | 'p1s'}
            bookSizeMode={bookSizeMode}
            nfcEnabled={nfcEnabled}
            uploadedPlates={uploadedPlates}
            backendConnected={backendConnected}
            onUploadPlate={uploadRestockPlate}
            onDeletePlate={deleteRestockPlate}
            onRequestStartPlate={setPendingPlate}
          />
        )}

        <GoodreadsImportCard />

        <CoverLibraryCard />

        <InkjetCalibrationCard />

        <AdminSetupAccordion />
      </div>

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
