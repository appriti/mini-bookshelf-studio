import React, { useEffect, useRef, useState } from 'react';
import { BookImage, Check, Link2, Palette, Sparkles, Trash2, Upload } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type {
  BackCoverStyle,
  Book,
  CoverMode,
  CoverPattern,
  SpineLayout,
  SpineStyle,
  ThicknessTier,
} from '../../types/book';
import { BACK_COVER_STYLE_LABELS, resolveBackCover } from '../../utils/backCover';
import { getEffectiveTier, TIER_DIMENSIONS } from '../../utils/bookGeometry';
import { extractPaletteFromImageUrl } from '../../utils/extractPalette';
import { BottomSheet } from '../layout/BottomSheet';
import { FlatWrapPreview } from './FlatWrapPreview';

interface SpineCustomizerSheetProps {
  book: Book | null;
  open: boolean;
  onClose: () => void;
}

const SPINE_STYLES: Array<{ id: SpineStyle; label: string; sample: string }> = [
  { id: 'classic-serif', label: 'Classic Serif', sample: 'Literary & timeless' },
  { id: 'modern-bold', label: 'Modern Bold', sample: 'Crisp uppercase' },
  { id: 'minimalist-clean', label: 'Minimalist Clean', sample: 'Airy & quiet' },
];

const SPINE_LAYOUTS: Array<{ id: SpineLayout; label: string; sample: string }> = [
  { id: 'normal', label: 'Normal', sample: 'Fixed type' },
  { id: 'fit', label: 'Fit', sample: 'Auto-sized' },
  { id: 'stacked', label: 'Stacked', sample: 'Even 2-line' },
];

const COVER_MODES: Array<{ id: CoverMode; label: string; icon: typeof BookImage }> = [
  { id: 'publisher', label: 'Publisher', icon: BookImage },
  { id: 'custom', label: 'Upload', icon: Upload },
  { id: 'studio', label: 'Studio Cloth', icon: Sparkles },
];

const STUDIO_MOTIFS: Array<{ id: CoverPattern; label: string }> = [
  { id: 'botanical', label: 'Botanical' },
  { id: 'celestial', label: 'Celestial' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'arch', label: 'Arch' },
  { id: 'waves', label: 'Waves' },
  { id: 'emblem', label: 'Emblem' },
];

export const SpineCustomizerSheet: React.FC<SpineCustomizerSheetProps> = ({
  book,
  open,
  onClose,
}) => {
  const {
    customizeSpine,
    uploadCoverFile,
    fetchPublisherCover,
    pushToast,
    bookSizeMode,
    defaultBackCoverStyle,
  } = useStudio();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [urlDraft, setUrlDraft] = useState('');
  const [backTextDraft, setBackTextDraft] = useState('');
  const [isSampling, setIsSampling] = useState(false);

  useEffect(() => {
    setBackTextDraft(book?.backCoverText ?? '');
  }, [book?.id, book?.backCoverText]);

  if (!book) return null;

  const activeRequestedBack = book.backCoverStyle ?? defaultBackCoverStyle;
  const resolvedBack = resolveBackCover(book, defaultBackCoverStyle);

  const activeCoverMode: CoverMode = book.coverMode ?? 'studio';
  const tiers: ThicknessTier[] = ['thin', 'standard', 'brick'];

  const applyExtractedPalette = async (imageUrl: string, successText: string) => {
    setIsSampling(true);
    try {
      const extracted = await extractPaletteFromImageUrl(imageUrl);
      if (extracted) {
        await customizeSpine(book.id, {
          paletteSwatches: extracted,
          spineColor: extracted[0],
        });
      }
      pushToast(successText, 'sage');
    } finally {
      setIsSampling(false);
    }
  };

  const handleSelectCoverMode = async (mode: CoverMode) => {
    if (mode === 'publisher') {
      setIsSampling(true);
      try {
        await fetchPublisherCover(book.id);
      } finally {
        setIsSampling(false);
      }
      return;
    }
    await customizeSpine(book.id, { coverMode: mode });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsSampling(true);
    try {
      await uploadCoverFile(book.id, file);
    } finally {
      setIsSampling(false);
    }
    e.target.value = '';
  };

  const handleApplyUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    await customizeSpine(book.id, {
      coverMode: 'custom',
      customCoverUrl: trimmed,
    });
    setUrlDraft('');
    await applyExtractedPalette(trimmed, 'Applied custom cover URL');
  };

  const handleClearUpload = async () => {
    await customizeSpine(book.id, {
      coverMode: 'studio',
      customCoverUrl: undefined,
    });
    pushToast('Switched back to Studio Cloth cover');
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Customize Wrap & Spine"
      subtitle={`${book.title} — ${book.author}`}
    >
      <div className="space-y-5">
        {/* Live 1:1 Flat Wrap Preview */}
        <FlatWrapPreview book={book} showBleedGuide />

        {/* Front Cover Artwork Switcher */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Front Cover Artwork
            </h2>
            {isSampling && (
              <span className="font-mono-stamp text-[10px]" style={{ color: 'var(--accent-primary)' }}>
                Matching spine colors...
              </span>
            )}
          </div>

          <div
            className="grid grid-cols-3 gap-1 rounded-xl border p-1"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
            }}
            role="tablist"
            aria-label="Front cover source"
          >
            {COVER_MODES.map((mode) => {
              const Icon = mode.icon;
              const active = activeCoverMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectCoverMode(mode.id)}
                  className="flex min-h-[38px] items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-all"
                  style={{
                    backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                    color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                    boxShadow: active ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
                  }}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>

          {/* Mode-specific controls */}
          {activeCoverMode === 'publisher' && (
            <div
              className="rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              <p>
                Auto-fetches the publisher edition by ISBN ({book.isbn}) and falls back smoothly to
                Studio Cloth if an indie KU edition isn&apos;t indexed.
              </p>
            </div>
          )}

          {activeCoverMode === 'custom' && (
            <div
              className="rounded-xl border p-3 space-y-2.5"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="sr-only"
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors hover:bg-[#FFFDF9]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{book.customCoverUrl ? 'Replace Cover Image' : 'Upload Cover Image'}</span>
                </button>

                {book.customCoverUrl && (
                  <button
                    type="button"
                    onClick={handleClearUpload}
                    aria-label="Remove uploaded cover"
                    className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border transition-colors hover:bg-[#F2E2DA]/50"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <form onSubmit={handleApplyUrl} className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Link2
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                    style={{ color: 'var(--ink-secondary)' }}
                  />
                  <input
                    type="url"
                    value={urlDraft}
                    onChange={(e) => setUrlDraft(e.target.value)}
                    placeholder="Or paste cover image URL..."
                    className="min-h-[38px] w-full rounded-xl border pl-8 pr-2.5 text-[11px]"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-primary)',
                    }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={!urlDraft.trim()}
                  className="min-h-[38px] shrink-0 rounded-xl px-3 text-[11px] font-semibold text-white disabled:opacity-40"
                  style={{ backgroundColor: 'var(--ink-primary)' }}
                >
                  Apply
                </button>
              </form>
            </div>
          )}

          {activeCoverMode === 'studio' && (
            <div className="flex flex-wrap gap-1.5">
              {STUDIO_MOTIFS.map((motif) => {
                const active = book.coverPattern === motif.id;
                return (
                  <button
                    key={motif.id}
                    type="button"
                    onClick={() => customizeSpine(book.id, { coverPattern: motif.id })}
                    className="min-h-[32px] rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                      color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                    }}
                  >
                    {motif.label}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Spine Typography Style */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
            Spine Typography
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {SPINE_STYLES.map((style) => {
              const active = book.spineStyle === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => customizeSpine(book.id, { spineStyle: style.id })}
                  className="min-h-[54px] rounded-xl border p-2 text-left transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  }}
                >
                  <p
                    className={`text-xs ${
                      style.id === 'classic-serif'
                        ? 'font-serif-editorial font-semibold'
                        : style.id === 'modern-bold'
                          ? 'font-sans-ui font-bold uppercase'
                          : 'font-sans-ui font-medium'
                    }`}
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {style.label}
                  </p>
                  <p className="mt-0.5 text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                    {style.sample}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Spine Text Fit Mode (Normal / Fit / Stacked) */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
            Spine Text Fit
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {SPINE_LAYOUTS.map((layout) => {
              const active = (book.spineLayout ?? 'fit') === layout.id;
              return (
                <button
                  key={layout.id}
                  type="button"
                  onClick={() => customizeSpine(book.id, { spineLayout: layout.id })}
                  className="min-h-[50px] rounded-xl border p-2 text-left transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  }}
                >
                  <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                    {layout.label}
                  </p>
                  <p className="mt-0.5 text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                    {layout.sample}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Extracted Cover Color Swatches */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
            Cover-Matched Spine Color
          </h2>
          <div className="flex items-center gap-3">
            {book.paletteSwatches.map((swatch) => {
              const active = book.spineColor.toLowerCase() === swatch.toLowerCase();
              return (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => customizeSpine(book.id, { spineColor: swatch })}
                  aria-label={`Select spine color ${swatch}`}
                  className="relative flex h-11 w-11 items-center justify-center rounded-full border-2 transition-transform active:scale-95"
                  style={{
                    backgroundColor: swatch,
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  }}
                >
                  {active && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/90 text-[#241F1C]">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </span>
                  )}
                </button>
              );
            })}

            <label
              className="relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-dashed"
              style={{
                borderColor: 'var(--ink-secondary)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--ink-secondary)',
              }}
              title="Custom tint"
            >
              <Palette className="h-4 w-4" />
              <input
                type="color"
                value={book.spineColor}
                onChange={(e) => customizeSpine(book.id, { spineColor: e.target.value })}
                aria-label="Pick custom spine color"
                className="sr-only"
              />
            </label>
          </div>
        </section>

        {/* Physical Blank Thickness Tier */}
        <section className="space-y-2">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
              Matching Blank Size
            </h2>
            <span className="font-mono-stamp text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
              {bookSizeMode === 'standard-only' ? 'Single Standard Mode' : `${book.pageCount} pages`}
            </span>
          </div>
          {bookSizeMode === 'standard-only' ? (
            <div
              className="rounded-xl border px-3 py-2.5 text-[11px]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              Locked to <strong style={{ color: 'var(--ink-primary)' }}>Standard (12 mm)</strong>.
              Switch to Dimensional Sizes in Workshop → Studio Craft Mode to vary Thin/Standard/Brick.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {tiers.map((tierId) => {
                const spec = TIER_DIMENSIONS[tierId];
                const active = getEffectiveTier(book.thicknessTier, bookSizeMode) === tierId;
                return (
                  <button
                    key={tierId}
                    type="button"
                    onClick={() => customizeSpine(book.id, { thicknessTier: tierId })}
                    className="min-h-[54px] rounded-xl border p-2 text-center transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                    }}
                  >
                    <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                      {spec.label}
                    </p>
                    <p className="font-mono-stamp text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                      {spec.spineMm} mm
                    </p>
                    <p className="text-[9px]" style={{ color: 'var(--ink-secondary)' }}>
                      {spec.pageRange}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Back Cover Style & Optional Custom Note */}
        <section className="space-y-2.5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-secondary)' }}>
              Back Cover Style
            </h2>
            <span className="font-mono-stamp text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
              {book.backCoverStyle ? 'Custom choice' : `Default: ${BACK_COVER_STYLE_LABELS[defaultBackCoverStyle]}`}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: null, label: 'Default', sub: BACK_COVER_STYLE_LABELS[defaultBackCoverStyle] },
                { id: 'quote' as BackCoverStyle, label: 'Quote', sub: 'Note / blurb' },
                { id: 'bookplate' as BackCoverStyle, label: 'Bookplate', sub: 'Ex Libris' },
                { id: 'minimal' as BackCoverStyle, label: 'Minimal', sub: 'Colophon' },
              ] as const
            ).map((opt) => {
              const active = (book.backCoverStyle ?? null) === opt.id;
              return (
                <button
                  key={opt.id ?? 'default'}
                  type="button"
                  onClick={() => customizeSpine(book.id, { backCoverStyle: opt.id })}
                  className="min-h-[48px] rounded-xl border px-1.5 py-1.5 text-center transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  }}
                >
                  <p className="text-[11px] font-semibold leading-tight" style={{ color: 'var(--ink-primary)' }}>
                    {opt.label}
                  </p>
                  <p className="mt-0.5 text-[9px] leading-tight" style={{ color: 'var(--ink-secondary)' }}>
                    {opt.sub}
                  </p>
                </button>
              );
            })}
          </div>

          {activeRequestedBack === 'quote' && (
            <div
              className="rounded-xl border p-2.5 space-y-2"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="back-cover-note-input"
                  className="text-[11px] font-semibold"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  Back Cover Note (Optional)
                </label>
                {resolvedBack.usedBookplateFallback && (
                  <span className="text-[10px]" style={{ color: 'var(--accent-primary)' }}>
                    Auto-uses Bookplate until note added
                  </span>
                )}
              </div>
              <textarea
                id="back-cover-note-input"
                rows={2}
                maxLength={180}
                value={backTextDraft}
                onChange={(e) => setBackTextDraft(e.target.value)}
                placeholder="Write a 1–2 line favorite quote or reading memory (leave blank to auto-use saved quote or Goodreads review)..."
                className="w-full resize-none rounded-xl border px-2.5 py-2 text-[11px] leading-snug"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                  {backTextDraft.trim().length}/180 chars
                </span>
                <div className="flex items-center gap-1.5">
                  {(book.backCoverText || backTextDraft.trim()) && (
                    <button
                      type="button"
                      onClick={async () => {
                        setBackTextDraft('');
                        await customizeSpine(book.id, { backCoverText: null });
                        pushToast('Cleared custom back cover note');
                      }}
                      className="min-h-[30px] rounded-lg border px-2.5 text-[11px] font-medium"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={backTextDraft.trim() === (book.backCoverText ?? '').trim()}
                    onClick={async () => {
                      const trimmed = backTextDraft.trim();
                      await customizeSpine(book.id, { backCoverText: trimmed || null });
                      pushToast(
                        trimmed ? 'Updated back cover note' : 'Cleared custom back cover note',
                        'sage'
                      );
                    }}
                    className="min-h-[30px] rounded-lg px-3 text-[11px] font-semibold text-white disabled:opacity-40"
                    style={{ backgroundColor: 'var(--ink-primary)' }}
                  >
                    Apply Note
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        <button
          type="button"
          onClick={onClose}
          className="min-h-[48px] w-full rounded-2xl font-semibold text-sm text-white transition-transform active:scale-[0.99]"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          Save Wrap Look
        </button>
      </div>
    </BottomSheet>
  );
};
