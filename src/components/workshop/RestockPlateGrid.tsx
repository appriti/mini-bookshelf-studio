import React from 'react';
import { Layers, Upload } from 'lucide-react';
import { RESTOCK_PLATES } from '../../adapters/mock/mockBambuAdapter';
import type {
  BambuPrinterId,
  BambuPrinterState,
  BookSizeMode,
  RestockPlate,
} from '../../types/workshop';
import type { PlateCategoryOption } from './PlateLibraryManager';

interface RestockPlateGridProps {
  selectedPrinter?: BambuPrinterState;
  printerId: BambuPrinterId;
  bookSizeMode?: BookSizeMode;
  onRequestStartPlate: (plate: RestockPlate) => void;
  onOpenPlateSetup?: (category: PlateCategoryOption) => void;
}

const FRIENDLY_BATCH_TITLES: Record<string, string> = {
  'mixed-jar': 'Mixed Book Assortment',
  'standard-only': 'All Standard Size',
  'brick-only': 'Thick Hardcovers Only',
};

export function getFriendlyBatchTitle(plate: RestockPlate): string {
  return FRIENDLY_BATCH_TITLES[plate.id] ?? plate.title;
}

function getFriendlyBatchSubtitle(
  plate: RestockPlate,
  total: number,
  estHours: string
): string {
  if (plate.id === 'mixed-jar') {
    return `${total} assorted mini books • Est. ${estHours}`;
  }
  if (plate.id === 'standard-only') {
    return `${total} regular mini books • Est. ${estHours}`;
  }
  if (plate.id === 'brick-only') {
    return `${total} chunky mini books • Est. ${estHours}`;
  }
  return `${total} mini books • Est. ${estHours}`;
}

const PlateSilhouette: React.FC<{ plateId: string; total: number; large?: boolean }> = ({
  plateId,
  total,
  large = false,
}) => {
  const dots = Math.min(total, large ? 12 : 9);
  return (
    <div
      className={`grid grid-cols-3 gap-1 rounded-xl border p-1.5 shrink-0 ${
        large ? 'w-[64px] h-[54px]' : 'w-[52px] h-[44px]'
      }`}
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border-hairline)',
      }}
      aria-hidden="true"
    >
      {Array.from({ length: dots }, (_, idx) => (
        <span
          key={idx}
          className="rounded-[2px]"
          style={{
            backgroundColor:
              plateId === 'brick-only'
                ? '#C8B9A2'
                : plateId === 'mixed-jar' && idx % 4 === 0
                  ? '#B85D3B'
                  : '#DDD1BD',
          }}
        />
      ))}
    </div>
  );
};

export const RestockPlateGrid: React.FC<RestockPlateGridProps> = ({
  selectedPrinter,
  printerId,
  bookSizeMode = 'dimensional',
  onRequestStartPlate,
  onOpenPlateSetup,
}) => {
  const modelKey: BambuPrinterId =
    selectedPrinter?.model ?? (printerId === 'p1s' ? 'p1s' : 'a1-mini');

  const recommendedId = bookSizeMode === 'standard-only' ? 'standard-only' : 'mixed-jar';
  const featuredPlate = RESTOCK_PLATES.find((p) => p.id === recommendedId) ?? RESTOCK_PLATES[0];
  const otherPlates = RESTOCK_PLATES.filter((p) => p.id !== featuredPlate.id);

  const renderPlateStatus = (plate: RestockPlate) => {
    const spec = plate.countsByPrinter[modelKey] ?? plate.countsByPrinter['a1-mini'];
    const readiness = selectedPrinter?.plateReadiness?.[plate.id];
    const canPrint = readiness ? readiness.compatible : selectedPrinter?.status === 'ready';
    const matchedTray =
      readiness?.compatibleTrays?.find((t) => t.trayIndex === readiness.recommendedTrayIndex) ??
      readiness?.compatibleTrays?.[0];
    const needsPlateUpload = Boolean(
      readiness &&
        !readiness.compatible &&
        !readiness.matchedPlateId &&
        (readiness.blockReason ?? '').toLowerCase().includes('upload')
    );

    return {
      spec,
      readiness,
      canPrint,
      matchedTray,
      needsPlateUpload,
      estHours: readiness?.matchedEstHours ?? spec.estHours,
    };
  };

  const featured = renderPlateStatus(featuredPlate);

  return (
    <section aria-label="Print mini book blanks" className="space-y-3">
      <div className="flex items-baseline justify-between px-0.5">
        <h2 className="font-serif-editorial text-[17px] font-semibold leading-tight">
          Print Mini Book Blanks
        </h2>
        <span className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
          Pick a batch
        </span>
      </div>

      {/* Featured Recommended Batch */}
      <div
        className="rounded-2xl border p-4 space-y-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--accent-sage)',
        }}
      >
        <div className="flex items-center gap-3">
          <PlateSilhouette plateId={featuredPlate.id} total={featured.spec.total} large />
          <div className="min-w-0 flex-1 space-y-1">
            <span
              className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: 'rgba(94, 114, 97, 0.14)',
                color: 'var(--accent-sage)',
              }}
            >
              Recommended for Your Books
            </span>
            <p className="text-[15px] font-semibold leading-tight" style={{ color: 'var(--ink-primary)' }}>
              {getFriendlyBatchTitle(featuredPlate)}
            </p>
            <p className="text-xs leading-snug" style={{ color: 'var(--ink-secondary)' }}>
              {getFriendlyBatchSubtitle(featuredPlate, featured.spec.total, featured.estHours)}
            </p>
            {featured.readiness && !featured.readiness.compatible ? (
              <p className="text-xs font-medium leading-snug" style={{ color: 'var(--accent-primary)' }}>
                {featured.readiness.blockReason}
              </p>
            ) : featured.matchedTray ? (
              <p className="text-xs flex items-center gap-1.5" style={{ color: 'var(--accent-sage)' }}>
                <span
                  className="inline-block h-3 w-3 rounded-full border border-black/15 shrink-0"
                  style={{ backgroundColor: featured.matchedTray.colorHex }}
                  aria-hidden="true"
                />
                <span className="truncate">
                  Ready with {featured.matchedTray.subBrand || featured.matchedTray.material}
                </span>
              </p>
            ) : null}
          </div>
        </div>

        {featured.needsPlateUpload && onOpenPlateSetup ? (
          <button
            type="button"
            onClick={() => onOpenPlateSetup(featuredPlate.id as PlateCategoryOption)}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border text-[13.5px] font-semibold transition-transform active:scale-[0.99]"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent-primary)',
              color: 'var(--accent-primary)',
            }}
          >
            <Upload className="h-4 w-4" />
            <span>Set Up Batch File</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={!featured.canPrint}
            onClick={() => onRequestStartPlate(featuredPlate)}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl text-[13.5px] font-semibold text-white transition-transform active:scale-[0.99] disabled:opacity-45"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Layers className="h-4 w-4" />
            <span>
              {selectedPrinter?.status === 'printing' ? 'Printer Busy Right Now' : 'Print This Batch'}
            </span>
          </button>
        )}
      </div>

      {/* Other 2 Batches */}
      <div className="space-y-2">
        {otherPlates.map((plate) => {
          const info = renderPlateStatus(plate);
          return (
            <div
              key={plate.id}
              className="flex items-center gap-3 rounded-2xl border p-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <PlateSilhouette plateId={plate.id} total={info.spec.total} />

              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-[13.5px] font-semibold leading-tight" style={{ color: 'var(--ink-primary)' }}>
                  {getFriendlyBatchTitle(plate)}
                </p>
                <p className="text-xs leading-snug" style={{ color: 'var(--ink-secondary)' }}>
                  {getFriendlyBatchSubtitle(plate, info.spec.total, info.estHours)}
                </p>
                {info.readiness && !info.readiness.compatible ? (
                  <p className="text-[11px] font-medium leading-snug" style={{ color: 'var(--accent-primary)' }}>
                    {info.readiness.blockReason}
                  </p>
                ) : info.matchedTray ? (
                  <p className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--accent-sage)' }}>
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: info.matchedTray.colorHex }}
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {info.matchedTray.subBrand || info.matchedTray.material} ({info.matchedTray.label})
                    </span>
                  </p>
                ) : null}
              </div>

              {info.needsPlateUpload && onOpenPlateSetup ? (
                <button
                  type="button"
                  onClick={() => onOpenPlateSetup(plate.id as PlateCategoryOption)}
                  className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Setup</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!info.canPrint}
                  onClick={() => onRequestStartPlate(plate)}
                  className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-transform active:scale-95 disabled:opacity-40"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <span>Print</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
