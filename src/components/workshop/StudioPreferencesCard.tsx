import React from 'react';
import { BookCopy, BookOpenText, Nfc, Ruler, Scissors } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type { BackCoverStyle } from '../../types/book';
import type { WrapBleedMm } from '../../types/print';

export const BookSizeSelector: React.FC = () => {
  const { bookSizeMode, setBookSizeMode } = useStudio();
  return (
    <div className="space-y-1.5">
      <p
        className="flex items-center gap-1.5 text-xs font-semibold"
        style={{ color: 'var(--ink-primary)' }}
      >
        <Ruler className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
        <span>Book Blank Sizes</span>
      </p>
      <div
        className="grid grid-cols-2 gap-1.5 rounded-xl border p-1"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <button
          type="button"
          aria-pressed={bookSizeMode === 'dimensional'}
          onClick={() => setBookSizeMode('dimensional')}
          className="min-h-[48px] rounded-lg px-3 py-1.5 text-left transition-all"
          style={{
            backgroundColor: bookSizeMode === 'dimensional' ? 'var(--bg-surface)' : 'transparent',
            color: bookSizeMode === 'dimensional' ? 'var(--accent-primary)' : 'var(--ink-secondary)',
            boxShadow: bookSizeMode === 'dimensional' ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
          }}
        >
          <p className="text-[13px] font-semibold leading-tight">Assorted Sizes</p>
          <p className="text-[11px] opacity-85">Thin, regular &amp; thick</p>
        </button>

        <button
          type="button"
          aria-pressed={bookSizeMode === 'standard-only'}
          onClick={() => setBookSizeMode('standard-only')}
          className="min-h-[48px] rounded-lg px-3 py-1.5 text-left transition-all"
          style={{
            backgroundColor: bookSizeMode === 'standard-only' ? 'var(--bg-surface)' : 'transparent',
            color: bookSizeMode === 'standard-only' ? 'var(--accent-primary)' : 'var(--ink-secondary)',
            boxShadow: bookSizeMode === 'standard-only' ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
          }}
        >
          <p className="text-[13px] font-semibold leading-tight">All Same Size</p>
          <p className="text-[11px] opacity-85">Every book uses regular size</p>
        </button>
      </div>
    </div>
  );
};

export const NfcPairingSelector: React.FC = () => {
  const { nfcEnabled, setNfcEnabled } = useStudio();
  return (
    <div className="space-y-1.5">
      <p
        className="flex items-center gap-1.5 text-xs font-semibold"
        style={{ color: 'var(--ink-primary)' }}
      >
        <Nfc className="h-3.5 w-3.5" style={{ color: 'var(--accent-sage)' }} />
        <span>Tap-to-Open NFC Tags</span>
      </p>
      <div
        className="grid grid-cols-2 gap-1.5 rounded-xl border p-1"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <button
          type="button"
          aria-pressed={nfcEnabled}
          onClick={() => setNfcEnabled(true)}
          className="min-h-[48px] rounded-lg px-3 py-1.5 text-left transition-all"
          style={{
            backgroundColor: nfcEnabled ? 'var(--bg-surface)' : 'transparent',
            color: nfcEnabled ? 'var(--accent-sage)' : 'var(--ink-secondary)',
            boxShadow: nfcEnabled ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
          }}
        >
          <p className="text-[13px] font-semibold leading-tight">On (Tap book)</p>
          <p className="text-[11px] opacity-85">Faded until tapped</p>
        </button>

        <button
          type="button"
          aria-pressed={!nfcEnabled}
          onClick={() => setNfcEnabled(false)}
          className="min-h-[48px] rounded-lg px-3 py-1.5 text-left transition-all"
          style={{
            backgroundColor: !nfcEnabled ? 'var(--bg-surface)' : 'transparent',
            color: !nfcEnabled ? 'var(--accent-primary)' : 'var(--ink-secondary)',
            boxShadow: !nfcEnabled ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
          }}
        >
          <p className="text-[13px] font-semibold leading-tight inline-flex items-center gap-1">
            <BookCopy className="h-3.5 w-3.5" />
            <span>Off (Simple)</span>
          </p>
          <p className="text-[11px] opacity-85">Solid once printed</p>
        </button>
      </div>
      <p className="text-xs leading-snug" style={{ color: 'var(--ink-secondary)' }}>
        {nfcEnabled
          ? 'New books stay faded on your shelf until you stick and tap an NFC tag.'
          : 'New books stay solid as soon as you print their cover — no NFC tags needed.'}
      </p>
    </div>
  );
};

export const BackCoverSelector: React.FC = () => {
  const { defaultBackCoverStyle, setDefaultBackCoverStyle } = useStudio();
  return (
    <div className="space-y-1.5">
      <p
        className="flex items-center gap-1.5 text-xs font-semibold"
        style={{ color: 'var(--ink-primary)' }}
      >
        <BookOpenText className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
        <span>Back Cover Design</span>
      </p>
      <div
        className="grid grid-cols-3 gap-1.5 rounded-xl border p-1"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {(
          [
            { id: 'quote' as BackCoverStyle, label: 'Quote', sub: 'Note / review' },
            { id: 'bookplate' as BackCoverStyle, label: 'Bookplate', sub: 'Ex Libris' },
            { id: 'minimal' as BackCoverStyle, label: 'Minimal', sub: 'Emblem' },
          ] as const
        ).map((opt) => {
          const active = defaultBackCoverStyle === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => setDefaultBackCoverStyle(opt.id)}
              className="min-h-[48px] rounded-lg px-2 py-1.5 text-left transition-all"
              style={{
                backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                boxShadow: active ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
              }}
            >
              <p className="text-[12.5px] font-semibold leading-tight">{opt.label}</p>
              <p className="text-[10.5px] opacity-85">{opt.sub}</p>
            </button>
          );
        })}
      </div>
      <p className="text-xs leading-snug" style={{ color: 'var(--ink-secondary)' }}>
        {defaultBackCoverStyle === 'quote'
          ? 'Prints your favorite quote or Goodreads note on the back — switches to Bookplate if a book has no text.'
          : defaultBackCoverStyle === 'bookplate'
            ? 'Frames each back cover with an Ex Libris bookplate, finish month, star rating, and miniature barcode.'
            : 'Keeps every back cover quiet cloth with a centered colophon emblem and miniature barcode.'}
      </p>
    </div>
  );
};

const BLEED_OPTIONS: Array<{
  mm: WrapBleedMm;
  label: string;
  shortLabel: string;
  sub: string;
  padPx: number;
}> = [
  { mm: 0, label: 'Exact 0 mm', shortLabel: 'Exact', sub: '0 mm', padPx: 0 },
  { mm: 0.75, label: 'Gentle 0.75 mm', shortLabel: 'Gentle', sub: '0.75 mm', padPx: 5 },
  { mm: 1.5, label: 'Full 1.5 mm', shortLabel: 'Full', sub: '1.5 mm', padPx: 10 },
];

export const WrapTrimSelector: React.FC = () => {
  const { wrapBleedMm, setWrapBleedMm } = useStudio();
  const activeOption = BLEED_OPTIONS.find((o) => o.mm === wrapBleedMm) ?? BLEED_OPTIONS[0];

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <p
          className="flex items-center gap-1.5 text-xs font-semibold"
          style={{ color: 'var(--ink-primary)' }}
        >
          <Scissors className="h-3.5 w-3.5" style={{ color: 'var(--accent-sage)' }} />
          <span>Sticker Trim Edge</span>
        </p>
        <div
          className="grid grid-cols-3 gap-1.5 rounded-xl border p-1"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {BLEED_OPTIONS.map((opt) => {
            const active = wrapBleedMm === opt.mm;
            return (
              <button
                key={opt.mm}
                type="button"
                aria-pressed={active}
                onClick={() => setWrapBleedMm(opt.mm)}
                className="min-h-[52px] rounded-lg px-2 py-1.5 text-center transition-all"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--accent-sage-ink)' : 'var(--ink-secondary)',
                  boxShadow: active ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
                }}
              >
                <p className="text-[12.5px] font-semibold leading-tight">{opt.label}</p>
                <p className="text-[10.5px] opacity-85">{opt.shortLabel}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Trim-Line Cover Preview (fixed height for 0px layout shift) */}
      <div
        className="rounded-2xl border p-3 space-y-2.5"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
            Live Trim-Line Cover Preview
          </span>
          <span
            className="font-mono-stamp text-[11px] font-semibold"
            style={{ color: 'var(--accent-sage-ink)' }}
          >
            {activeOption.label}
          </span>
        </div>

        <div
          className="flex h-[140px] items-center justify-center rounded-xl border border-dashed"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div
            className="rounded-[7px] transition-all"
            style={{
              padding: `${activeOption.padPx}px`,
              backgroundColor: '#2B4240',
            }}
          >
            <div
              className="relative flex h-[100px] w-[150px] overflow-hidden rounded-[4px] border border-dashed"
              style={{ borderColor: 'rgba(255, 253, 249, 0.86)' }}
            >
              {/* Back Cover */}
              <div
                className="flex w-[36%] flex-col justify-between border-r p-1.5"
                style={{
                  backgroundColor: '#2B4240',
                  color: '#FFFDF9',
                  borderColor: 'rgba(255, 255, 255, 0.18)',
                }}
              >
                <span className="font-mono-stamp text-[6px] tracking-widest opacity-80">
                  EX LIBRIS
                </span>
                <span className="font-serif-editorial text-[7px] italic leading-tight opacity-90">
                  &ldquo;Infinite kindness.&rdquo;
                </span>
                <span className="font-mono-stamp text-[6px] opacity-75">5.0/5</span>
              </div>

              {/* Spine */}
              <div
                className="flex w-[18%] items-center justify-center border-r px-0.5"
                style={{
                  backgroundColor: '#2B4240',
                  color: '#FFFDF9',
                  borderColor: 'rgba(255, 255, 255, 0.18)',
                }}
              >
                <span
                  className="font-serif-editorial text-[8px] font-bold whitespace-nowrap"
                  style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                >
                  Piranesi
                </span>
              </div>

              {/* Front Cover */}
              <div
                className="flex flex-1 flex-col justify-between p-1.5"
                style={{
                  background: 'linear-gradient(155deg, #2B4240 0%, #5E7C76 100%)',
                  color: '#FFFDF9',
                }}
              >
                <div
                  className="flex h-full flex-col justify-between border p-1"
                  style={{ borderColor: 'rgba(234, 219, 192, 0.55)' }}
                >
                  <span className="font-serif-editorial text-[9px] font-bold leading-tight">
                    Piranesi
                  </span>
                  <span className="font-sans-ui text-[6.5px] uppercase tracking-wider opacity-85">
                    Susanna Clarke
                  </span>
                </div>
              </div>

              {/* Always-on 0.5 mm feed-shift dashed overlay */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute rounded-[4px] border border-dashed"
                style={{
                  inset: '2px -3px -2px 3px',
                  borderColor: 'rgba(184, 93, 59, 0.85)',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const StudioPreferencesCard: React.FC = () => {
  return (
    <section
      aria-label="Studio Craft Preferences"
      className="rounded-2xl border p-4 space-y-4"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div>
        <h2 className="font-serif-editorial text-base font-semibold">Studio Craft Mode</h2>
        <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
          Controls book blank sizing, sticker wraps, and NFC behavior everywhere
        </p>
      </div>

      <BookSizeSelector />
      <NfcPairingSelector />
      <BackCoverSelector />
      <WrapTrimSelector />
    </section>
  );
};
