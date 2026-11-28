import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileCode2, Layers, Loader2, Trash2, Upload } from 'lucide-react';
import { RESTOCK_PLATES } from '../../adapters/mock/mockBambuAdapter';
import type {
  BambuPrinterId,
  BambuPrinterState,
  BookSizeMode,
  RestockPlate,
  UploadedPlate,
} from '../../types/workshop';

interface RestockPlateGridProps {
  selectedPrinter?: BambuPrinterState;
  printerId: BambuPrinterId;
  bookSizeMode?: BookSizeMode;
  nfcEnabled?: boolean;
  uploadedPlates?: UploadedPlate[];
  backendConnected?: boolean;
  onUploadPlate?: (formData: FormData) => Promise<UploadedPlate>;
  onDeletePlate?: (plateId: string) => Promise<void>;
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
  nfcEnabled = true,
  uploadedPlates = [],
  backendConnected = false,
  onUploadPlate,
  onDeletePlate,
  onRequestStartPlate,
}) => {
  const [toolsOpen, setToolsOpen] = useState(false);
  const [stlOrientation, setStlOrientation] = useState<'upright' | 'flat'>('upright');
  const [nfcRecess, setNfcRecess] = useState(nfcEnabled);
  const [uploadCategory, setUploadCategory] = useState<'mixed-jar' | 'standard-only' | 'brick-only'>('mixed-jar');
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const plateLibraryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setNfcRecess(nfcEnabled);
  }, [nfcEnabled]);

  const modelKey: BambuPrinterId =
    selectedPrinter?.model ?? (printerId === 'p1s' ? 'p1s' : 'a1-mini');
  const hasReadyPlateForPrinter = uploadedPlates.some((p) => p.printerModel === modelKey);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadPlate) return;

    setUploading(true);
    setUploadErr(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('plateCategory', uploadCategory);
      await onUploadPlate(formData);
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Failed to read .gcode.3mf file');
    } finally {
      setUploading(false);
    }
  };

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
          const spec = plate.countsByPrinter[modelKey] ?? plate.countsByPrinter['a1-mini'];
          const readiness = selectedPrinter?.plateReadiness?.[plate.id];
          const canPrint = readiness ? readiness.compatible : selectedPrinter?.status === 'ready';
          const matchedTray =
            readiness?.compatibleTrays?.find(
              (t) => t.trayIndex === readiness.recommendedTrayIndex
            ) ?? readiness?.compatibleTrays?.[0];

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

                {readiness && !readiness.compatible ? (
                  <p className="text-[10px] leading-snug font-medium" style={{ color: 'var(--accent-primary)' }}>
                    {readiness.blockReason}
                  </p>
                ) : matchedTray ? (
                  <p className="font-mono-stamp text-[10px] flex items-center gap-1.5 flex-wrap" style={{ color: 'var(--accent-sage)' }}>
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: matchedTray.colorHex }}
                      aria-hidden="true"
                    />
                    <span>
                      Auto-picks {matchedTray.label} {matchedTray.subBrand || matchedTray.material} •{' '}
                      {readiness?.matchedNozzle ?? '0.4'}mm • {readiness?.matchedEstHours ?? spec.estHours}
                    </span>
                  </p>
                ) : (
                  <p className="font-mono-stamp text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                    Est. {readiness?.matchedEstHours ?? spec.estHours} • {readiness?.matchedMaterial ?? 'PLA'}
                  </p>
                )}
              </div>

              {(() => {
                const needsPlateUpload = Boolean(
                  readiness &&
                    !readiness.compatible &&
                    !readiness.matchedPlateId &&
                    (readiness.blockReason ?? '').toLowerCase().includes('upload')
                );
                if (needsPlateUpload) {
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setUploadCategory(plate.id as 'mixed-jar' | 'standard-only' | 'brick-only');
                        setToolsOpen(true);
                        window.setTimeout(() => {
                          plateLibraryRef.current?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'nearest',
                          });
                        }, 60);
                      }}
                      className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Setup</span>
                    </button>
                  );
                }
                return (
                  <button
                    type="button"
                    disabled={!canPrint}
                    onClick={() => onRequestStartPlate(plate)}
                    className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white transition-transform active:scale-95 disabled:opacity-40"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>Print</span>
                  </button>
                );
              })()}
            </div>
          );
        })}
      </div>

      {/* Collapsed-by-default Plate Library & STL Models */}
      <div
        ref={plateLibraryRef}
        className="rounded-2xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <button
          type="button"
          onClick={() => setToolsOpen((v) => !v)}
          aria-expanded={toolsOpen}
          className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left"
        >
          <div className="flex items-center gap-2 min-w-0">
            <FileCode2 className="h-4 w-4 shrink-0" style={{ color: 'var(--ink-secondary)' }} />
            <span className="text-xs font-medium truncate" style={{ color: 'var(--ink-primary)' }}>
              Plate Library &amp; STL Models
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {hasReadyPlateForPrinter && (
              <span
                className="font-mono-stamp rounded-full px-2 py-0.5 text-[9px] font-semibold"
                style={{
                  backgroundColor: '#EDF3EE',
                  color: 'var(--accent-sage)',
                }}
              >
                Ready
              </span>
            )}
            <span
              className="font-mono-stamp rounded-full px-2 py-0.5 text-[9px] font-medium"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--ink-secondary)',
              }}
            >
              {uploadedPlates.length} sliced .3mf
            </span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${toolsOpen ? 'rotate-180' : ''}`}
              style={{ color: 'var(--ink-secondary)' }}
            />
          </div>
        </button>

        {toolsOpen && (
          <div
            className="border-t px-3.5 py-3 space-y-4 text-xs"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            {/* 1. Support-Free Exact-Fit STLs */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  1. Download Exact-Fit Blank STLs
                </p>
                <button
                  type="button"
                  onClick={() => setNfcRecess((v) => !v)}
                  className="rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors"
                  style={{
                    backgroundColor: nfcRecess ? '#EDF3EE' : 'var(--bg-canvas)',
                    borderColor: nfcRecess ? 'var(--accent-sage)' : 'var(--border-hairline)',
                    color: nfcRecess ? 'var(--accent-sage)' : 'var(--ink-secondary)',
                  }}
                >
                  25mm NFC Recess: {nfcRecess ? 'On' : 'Off'}
                </button>
              </div>

              <div
                className="grid grid-cols-2 gap-1 rounded-xl border p-1"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                {(
                  [
                    { id: 'upright', label: 'Upright (Curved Spine)' },
                    { id: 'flat', label: 'Flat (Curved + 45°)' },
                  ] as const
                ).map((ori) => {
                  const active = stlOrientation === ori.id;
                  return (
                    <button
                      key={ori.id}
                      type="button"
                      onClick={() => setStlOrientation(ori.id)}
                      className="min-h-[32px] rounded-lg px-2 text-[10px] font-semibold transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                        color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                        boxShadow: active ? '0 1px 2px rgba(36, 31, 28, 0.08)' : 'none',
                      }}
                    >
                      {ori.label}
                    </button>
                  );
                })}
              </div>

              {/* Pre-Arranged Full-Bed Plates for active printer */}
              <div className="space-y-1">
                <p className="text-[10px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                  Ready-to-slice full bed for{' '}
                  <strong style={{ color: 'var(--ink-primary)' }}>
                    {modelKey === 'p1s' ? 'P1S (256mm)' : 'A1 Mini (180mm)'}
                  </strong>
                  :
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { cat: 'mixed-jar', label: 'Mixed Jar' },
                      { cat: 'standard-only', label: 'Standard' },
                      { cat: 'brick-only', label: 'Brick' },
                    ] as const
                  ).map((item) => (
                    <a
                      key={item.cat}
                      href={`/api/workshop/stl-plate?printerModel=${modelKey}&plateCategory=${item.cat}&orientation=${stlOrientation}&nfcRecess=${nfcRecess}`}
                      download
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border px-2 text-[10px] font-semibold transition-colors hover:bg-[#F6F2E9]"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      <Download className="h-3 w-3 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </a>
                  ))}
                </div>
              </div>

              {/* Single-Book STLs */}
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                {(
                  [
                    { tier: 'thin', label: 'Thin (8.3 mm)' },
                    { tier: 'standard', label: 'Standard (12.4 mm)' },
                    { tier: 'brick', label: 'Brick (16.5 mm)' },
                    { tier: 'all', label: 'Single Sizes (.zip)' },
                  ] as const
                ).map((item) => (
                  <a
                    key={item.tier}
                    href={`/api/workshop/stl?tier=${item.tier}&orientation=${stlOrientation}&nfcRecess=${nfcRecess}`}
                    download
                    className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-[10px] font-medium transition-colors hover:bg-[#F6F2E9]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    <Download className="h-3 w-3 shrink-0" />
                    <span>{item.label}</span>
                  </a>
                ))}
              </div>

              <p className="text-[10px] leading-snug" style={{ color: 'var(--ink-secondary)' }}>
                Slice in Bambu Studio: <strong>0.4 mm</strong> nozzle • <strong>PLA</strong> • 0.20 mm •
                2 walls • 15% Gyroid • <em>Export plate sliced file (.gcode.3mf)</em>.
              </p>
            </div>

            {/* 2. Upload Pre-Sliced .gcode.3mf */}
            <div
              className="border-t pt-3 space-y-2.5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <p className="text-[11px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                2. Upload Sliced Plate (.gcode.3mf)
              </p>

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  aria-label="Restock plate category"
                  value={uploadCategory}
                  onChange={(e) =>
                    setUploadCategory(e.target.value as 'mixed-jar' | 'standard-only' | 'brick-only')
                  }
                  className="min-h-[36px] rounded-xl border px-2.5 text-[11px]"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <option value="mixed-jar">Mixed Jar Restock</option>
                  <option value="standard-only">Standard Blanks Only</option>
                  <option value="brick-only">Thick Brick Blanks</option>
                </select>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".3mf"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={!backendConnected || uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-[11px] font-semibold disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>{uploading ? 'Parsing .3mf...' : 'Upload .gcode.3mf'}</span>
                </button>
              </div>

              {uploadErr && (
                <p className="text-[11px] leading-snug" style={{ color: 'var(--accent-primary)' }}>
                  {uploadErr}
                </p>
              )}

              {uploadedPlates.length > 0 && (
                <div className="space-y-1.5">
                  {uploadedPlates.map((up) => (
                    <div
                      key={up.id}
                      className="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold truncate" style={{ color: 'var(--ink-primary)' }}>
                          {up.title}
                        </p>
                        <p className="font-mono-stamp text-[10px] truncate" style={{ color: 'var(--ink-secondary)' }}>
                          {up.printerModel === 'p1s' ? 'P1S' : 'A1 Mini'} • {up.nozzleDiameter}mm •{' '}
                          {up.filamentType}
                          {up.hasNfcRecess !== undefined ? (up.hasNfcRecess ? ' • NFC' : ' • Solid') : ''} •{' '}
                          {up.estHours}
                        </p>
                      </div>
                      {onDeletePlate && (
                        <button
                          type="button"
                          onClick={() => onDeletePlate(up.id)}
                          aria-label={`Delete ${up.filename}`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
                          style={{
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
