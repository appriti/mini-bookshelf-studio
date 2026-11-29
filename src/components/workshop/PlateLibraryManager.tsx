import React, { useEffect, useRef, useState } from 'react';
import { Download, Loader2, Trash2, Upload } from 'lucide-react';
import type { BambuPrinterId, BambuPrinterState, UploadedPlate } from '../../types/workshop';

export type PlateCategoryOption = 'mixed-jar' | 'standard-only' | 'brick-only';

interface PlateLibraryManagerProps {
  selectedPrinter?: BambuPrinterState;
  printerId: BambuPrinterId;
  nfcEnabled?: boolean;
  uploadedPlates?: UploadedPlate[];
  backendConnected?: boolean;
  initialCategory?: PlateCategoryOption;
  onUploadPlate?: (formData: FormData) => Promise<UploadedPlate>;
  onDeletePlate?: (plateId: string) => Promise<void>;
}

export const PlateLibraryManager: React.FC<PlateLibraryManagerProps> = ({
  selectedPrinter,
  printerId,
  nfcEnabled = true,
  uploadedPlates = [],
  backendConnected = false,
  initialCategory = 'mixed-jar',
  onUploadPlate,
  onDeletePlate,
}) => {
  const [stlOrientation, setStlOrientation] = useState<'upright' | 'flat'>('upright');
  const [nfcRecess, setNfcRecess] = useState(nfcEnabled);
  const [uploadCategory, setUploadCategory] = useState<PlateCategoryOption>(initialCategory);
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNfcRecess(nfcEnabled);
  }, [nfcEnabled]);

  useEffect(() => {
    setUploadCategory(initialCategory);
  }, [initialCategory]);

  const modelKey: BambuPrinterId =
    selectedPrinter?.model ?? (printerId === 'p1s' ? 'p1s' : 'a1-mini');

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
    <div className="space-y-4 text-xs">
      <p className="leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
        Pre-sliced mini book plates are already bundled for your printer. Use these tools only if you want to slice your own custom files in Bambu Studio.
      </p>

      {/* 1. Download Exact-Fit STLs */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
            1. Download 3D Models (STL)
          </p>
          <button
            type="button"
            aria-pressed={nfcRecess}
            onClick={() => setNfcRecess((v) => !v)}
            className="min-h-[44px] rounded-full border px-3.5 text-[11px] font-medium transition-colors"
            style={{
              backgroundColor: nfcRecess ? 'var(--accent-sage-soft)' : 'var(--bg-canvas)',
              borderColor: nfcRecess ? 'var(--accent-sage)' : 'var(--border-hairline)',
              color: nfcRecess ? 'var(--accent-sage-ink)' : 'var(--ink-secondary)',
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
                aria-pressed={active}
                onClick={() => setStlOrientation(ori.id)}
                className="min-h-[44px] rounded-lg px-2 text-[11px] font-semibold transition-colors"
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

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
            Full-bed layouts for{' '}
            <strong style={{ color: 'var(--ink-primary)' }}>
              {modelKey === 'p1s' ? 'P1S (256mm)' : 'A1 Mini (180mm)'}
            </strong>
            :
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { cat: 'mixed-jar', label: 'Mixed' },
                { cat: 'standard-only', label: 'Regular' },
                { cat: 'brick-only', label: 'Thick' },
              ] as const
            ).map((item) => (
              <a
                key={item.cat}
                href={`/api/workshop/stl-plate?printerModel=${modelKey}&plateCategory=${item.cat}&orientation=${stlOrientation}&nfcRecess=${nfcRecess}`}
                download
                className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-semibold transition-colors hover:bg-[#F6F2E9]"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary)',
                }}
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </a>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          {(
            [
              { tier: 'thin', label: 'Thin Blank' },
              { tier: 'standard', label: 'Regular Blank' },
              { tier: 'brick', label: 'Thick Blank' },
              { tier: 'all', label: 'All Single Sizes (.zip)' },
            ] as const
          ).map((item) => (
            <a
              key={item.tier}
              href={`/api/workshop/stl?tier=${item.tier}&orientation=${stlOrientation}&nfcRecess=${nfcRecess}`}
              download
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-medium transition-colors hover:bg-[#F6F2E9]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span>{item.label}</span>
            </a>
          ))}
        </div>

        <p className="text-[11px] leading-snug" style={{ color: 'var(--ink-secondary)' }}>
          Slice in Bambu Studio: <strong>0.4 mm</strong> nozzle • <strong>PLA</strong> • 0.20 mm • 2 walls • 15% Gyroid • <em>Export plate sliced file (.gcode.3mf)</em>.
        </p>
      </div>

      {/* 2. Upload Pre-Sliced .gcode.3mf */}
      <div className="border-t pt-3.5 space-y-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
        <p className="text-[13px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
          2. Upload Custom Sliced Plate (.gcode.3mf)
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="plate-category-select">
            Restock plate category
          </label>
          <select
            id="plate-category-select"
            value={uploadCategory}
            onChange={(e) => setUploadCategory(e.target.value as PlateCategoryOption)}
            className="min-h-[44px] w-full sm:w-auto rounded-xl border px-3 py-2 text-xs leading-normal"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          >
            <option value="mixed-jar">Mixed Book Assortment</option>
            <option value="standard-only">All Standard Size</option>
            <option value="brick-only">Thick Hardcovers Only</option>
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
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold disabled:opacity-45"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--accent-primary)',
              color: 'var(--accent-primary)',
            }}
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            <span>{uploading ? 'Reading .3mf...' : 'Upload .gcode.3mf'}</span>
          </button>
        </div>

        {uploadErr && (
          <p className="text-xs leading-snug" style={{ color: 'var(--accent-primary)' }}>
            {uploadErr}
          </p>
        )}

        {uploadedPlates.length > 0 && (
          <div className="space-y-2 pt-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
              Saved Plates ({uploadedPlates.length})
            </p>
            {uploadedPlates.map((up) => (
              <div
                key={up.id}
                className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate" style={{ color: 'var(--ink-primary)' }}>
                    {up.title}
                  </p>
                  <p className="font-mono-stamp text-[10px] truncate" style={{ color: 'var(--ink-secondary)' }}>
                    {up.printerModel === 'p1s' ? 'P1S' : 'A1 Mini'} • {up.nozzleDiameter}mm • {up.filamentType}
                    {up.hasNfcRecess !== undefined ? (up.hasNfcRecess ? ' • NFC' : ' • Solid') : ''} • {up.estHours}
                  </p>
                </div>
                {onDeletePlate && (
                  <button
                    type="button"
                    onClick={() => onDeletePlate(up.id)}
                    aria-label={`Delete ${up.filename}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
