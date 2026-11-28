import React from 'react';
import { Layers } from 'lucide-react';
import { RESTOCK_PLATES } from '../../adapters/mock/mockBambuAdapter';
import type {
  BambuPrinterId,
  BambuPrinterState,
  BookSizeMode,
  RestockPlate,
} from '../../types/workshop';

interface RestockPlateGridProps {
  selectedPrinter?: BambuPrinterState;
  printerId: BambuPrinterId;
  bookSizeMode?: BookSizeMode;
  onRequestStartPlate: (plate: RestockPlate) => void;
}

const PlateSilhouette: React.FC<{ plateId: string; total: number }> = ({ plateId, total }) => {
  const dots = Math.min(total, 18);
  return (
    <div
      className="grid grid-cols-6 gap-1 rounded-xl border p-2 shrink-0"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border-hairline)',
        width: '74px',
        height: '58px',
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
}) => {
  const canPrint = selectedPrinter?.status === 'ready';

  return (
    <section aria-label="Restock blank plates" className="space-y-2.5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-serif-editorial text-base font-semibold">Restock Book Blanks</h2>
        <span className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
          For {selectedPrinter?.name ?? 'A1 Mini'}
        </span>
      </div>

      <div className="space-y-2.5">
        {RESTOCK_PLATES.map((plate) => {
          const modelKey: BambuPrinterId =
            (selectedPrinter as { model?: BambuPrinterId } | undefined)?.model ??
            (printerId === 'p1s' ? 'p1s' : 'a1-mini');
          const spec = plate.countsByPrinter[modelKey] ?? plate.countsByPrinter['a1-mini'];
          const isSingleStd = bookSizeMode === 'standard-only';
          const isRecommended = isSingleStd && plate.id === 'standard-only';
          const isOtherInSingleMode = isSingleStd && plate.id !== 'standard-only';

          return (
            <div
              key={plate.id}
              className={`flex items-center gap-3 rounded-2xl border p-3 transition-opacity ${
                isOtherInSingleMode ? 'opacity-65' : ''
              }`}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: isRecommended ? 'var(--accent-sage)' : 'var(--border-hairline)',
              }}
            >
              <PlateSilhouette plateId={plate.id} total={spec.total} />

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-sm font-semibold leading-tight">{plate.title}</p>
                  {isRecommended && (
                    <span
                      className="font-mono-stamp rounded-full px-2 py-0.5 text-[9px] font-semibold"
                      style={{
                        backgroundColor: 'rgba(94, 114, 97, 0.14)',
                        color: 'var(--accent-sage)',
                      }}
                    >
                      Recommended
                    </span>
                  )}
                </div>
                <p className="text-[11px] leading-snug" style={{ color: 'var(--ink-secondary)' }}>
                  {spec.total} blanks •{' '}
                  {plate.id === 'mixed-jar'
                    ? `${spec.standard} Standard, ${spec.thin} Thin, ${spec.brick} Brick`
                    : plate.subtitle}
                </p>
                <p className="font-mono-stamp text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  Est. {spec.estHours} • Ivory PLA
                </p>
              </div>

              <button
                type="button"
                disabled={!canPrint}
                onClick={() => onRequestStartPlate(plate)}
                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white transition-transform active:scale-95 disabled:opacity-45"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Print</span>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};
