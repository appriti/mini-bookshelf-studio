import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, FileSpreadsheet, Sparkles, Upload } from 'lucide-react';
import { previewGoodreadsCsvText } from '../../adapters/api/apiIntakeAdapter';
import {
  parseGoodreadsCsvPreview,
  SAMPLE_GOODREADS_CSV,
  type CsvImportPreview,
} from '../../adapters/mock/mockIntakeAdapter';
import { useStudio } from '../../state/StudioContext';
import { BottomSheet } from '../layout/BottomSheet';

type ImportFilterScope = '2026' | 'recent2' | 'five-star' | 'all';

interface GoodreadsImportCardProps {
  variant?: 'card' | 'sheet';
  onImportComplete?: () => void;
}

export const GoodreadsImportCard: React.FC<GoodreadsImportCardProps> = ({
  variant = 'card',
  onImportComplete,
}) => {
  const { books, importBooksFromDrafts } = useStudio();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<CsvImportPreview | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [filterScope, setFilterScope] = useState<ImportFilterScope>('2026');

  const handleCsvText = async (text: string, label: string) => {
    const serverParsed = await previewGoodreadsCsvText(text);
    const parsed = serverParsed ?? parseGoodreadsCsvPreview(text, books);
    setFileName(label);
    const has2026 = parsed.newDrafts.some((d) =>
      (d.finishDate || '').startsWith('2026')
    );
    setFilterScope(has2026 ? '2026' : 'all');
    setPreview(parsed);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await handleCsvText(text, file.name);
    e.target.value = '';
  };

  const scopeCounts = useMemo(() => {
    if (!preview) {
      return { y2026: 0, recent2: 0, fiveStar: 0, all: 0 };
    }
    let y2026 = 0;
    let recent2 = 0;
    let fiveStar = 0;
    for (const d of preview.newDrafts) {
      const yr = parseInt((d.finishDate || '2026').slice(0, 4), 10);
      if (yr === 2026) y2026 += 1;
      if (yr >= 2025) recent2 += 1;
      if ((d.rating ?? 0) >= 5) fiveStar += 1;
    }
    return { y2026, recent2, fiveStar, all: preview.newDrafts.length };
  }, [preview]);

  const scopedDrafts = useMemo(() => {
    if (!preview) return [];
    if (filterScope === 'all') return preview.newDrafts;
    return preview.newDrafts.filter((d) => {
      const yr = parseInt((d.finishDate || '2026').slice(0, 4), 10);
      if (filterScope === '2026') return yr === 2026;
      if (filterScope === 'recent2') return yr >= 2025;
      return (d.rating ?? 0) >= 5;
    });
  }, [preview, filterScope]);

  const handleConfirmImport = async () => {
    if (!preview) return;
    await importBooksFromDrafts(scopedDrafts, 'queued');
    setPreview(null);
    onImportComplete?.();
  };

  const renderPreviewBody = () => {
    if (!preview) return null;
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div
            className="rounded-xl border p-2.5"
            style={{
              backgroundColor: 'rgba(94, 114, 97, 0.12)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <p
              className="font-mono-stamp text-lg font-semibold"
              style={{ color: 'var(--accent-sage)' }}
            >
              {scopedDrafts.length}
            </p>
            <p className="text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
              To Import
            </p>
          </div>
          <div
            className="rounded-xl border p-2.5"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <p className="font-mono-stamp text-lg font-semibold">{preview.updated}</p>
            <p className="text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
              Notes Updated
            </p>
          </div>
          <div
            className="rounded-xl border p-2.5"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <p
              className="font-mono-stamp text-lg font-semibold"
              style={{ color: 'var(--ink-secondary)' }}
            >
              {preview.skipped}
            </p>
            <p className="text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
              Already Shelved
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <p
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ink-secondary)' }}
          >
            Which Books to Import
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: '2026' as const, label: `2026 Only (${scopeCounts.y2026})` },
              { id: 'recent2' as const, label: `2025–2026 (${scopeCounts.recent2})` },
              { id: 'five-star' as const, label: `5★ Favorites (${scopeCounts.fiveStar})` },
              { id: 'all' as const, label: `All Years (${scopeCounts.all})` },
            ].map((opt) => {
              const active = filterScope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilterScope(opt.id)}
                  className="min-h-[40px] rounded-xl border px-2.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                    color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-secondary)',
          }}
        >
          <Sparkles
            className="h-4 w-4 shrink-0 mt-0.5"
            style={{ color: 'var(--accent-primary)' }}
          />
          <span>
            Imported books go into <strong>To Print</strong> (never marked printed yet) and fetch cover art in the background.
          </span>
        </div>

        {scopedDrafts.length > 0 && (
          <div className="space-y-1.5">
            <p
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Preview ({Math.min(4, scopedDrafts.length)} of {scopedDrafts.length})
            </p>
            <ul className="space-y-1">
              {scopedDrafts.slice(0, 4).map((d, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between rounded-xl border px-3 py-1.5 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <span className="font-serif-editorial font-semibold truncate pr-2">
                    {d.title}
                  </span>
                  <span
                    className="font-mono-stamp shrink-0 text-[10px]"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {(d.finishDate || '2026').slice(0, 4)} • {d.rating?.toFixed(1)}★
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={() => setPreview(null)}
            className="min-h-[44px] flex-1 rounded-xl border text-xs font-semibold"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            {variant === 'sheet' ? 'Back' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={scopedDrafts.length === 0}
            onClick={handleConfirmImport}
            className="min-h-[44px] flex-1 rounded-xl text-xs font-semibold text-white disabled:opacity-45"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            Import {scopedDrafts.length} Book{scopedDrafts.length === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    );
  };

  const renderPickerControls = () => (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleFileChange}
        className="sr-only"
      />

      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="w-full flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed px-4 py-5 text-center transition-colors hover:bg-[#F6F2E9]"
        style={{
          borderColor: '#CBBFA9',
          backgroundColor: 'rgba(246, 242, 233, 0.5)',
        }}
      >
        <Upload className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
        <span className="text-[13px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
          Choose Goodreads File (.csv)
        </span>
        <span className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
          Export from Goodreads → My Books → Import and Export
        </span>
      </button>

      <button
        type="button"
        onClick={() => handleCsvText(SAMPLE_GOODREADS_CSV, 'goodreads_library_export.csv')}
        className="min-h-[44px] w-full rounded-xl border text-xs font-medium transition-colors hover:bg-[#F2E2DA]/40"
        style={{
          borderColor: 'var(--border-hairline)',
          color: 'var(--accent-primary)',
        }}
      >
        Try With Sample Book List
      </button>
    </>
  );

  if (variant === 'sheet') {
    return (
      <div className="space-y-3.5">
        {preview ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="inline-flex min-h-[34px] items-center gap-1 text-xs font-semibold"
              style={{ color: 'var(--accent-primary)' }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Choose a different file</span>
            </button>
            {renderPreviewBody()}
          </div>
        ) : (
          <>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              Your finished books, star ratings, and notes come into your <strong>To Print</strong> queue automatically.
            </p>
            {renderPickerControls()}
          </>
        )}
      </div>
    );
  }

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
          <h2 className="font-serif-editorial text-base font-semibold">Import Goodreads Library</h2>
          <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
            Keeps ratings, dates &amp; reviews, and auto-fetches cover art
          </p>
        </div>
        <FileSpreadsheet className="h-5 w-5 shrink-0" style={{ color: 'var(--accent-sage)' }} />
      </div>

      {renderPickerControls()}

      <BottomSheet
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title="Goodreads Import Summary"
        subtitle={fileName}
        variant="center"
      >
        {renderPreviewBody()}
      </BottomSheet>
    </section>
  );
};
