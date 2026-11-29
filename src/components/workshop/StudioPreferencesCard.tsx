import React from 'react';
import { BookCopy, BookOpenText, Nfc, Ruler, Scissors } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type { BackCoverStyle } from '../../types/book';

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

export const WrapTrimSelector: React.FC = () => {
  const { wrapBleedEnabled, setWrapBleedEnabled } = useStudio();
  return (
    <div className="space-y-1.5">
      <p
        className="flex items-center gap-1.5 text-xs font-semibold"
        style={{ color: 'var(--ink-primary)' }}
      >
        <Scissors className="h-3.5 w-3.5" style={{ color: 'var(--accent-sage)' }} />
        <span>Sticker Trim Edge</span>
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
          aria-pressed={!wrapBleedEnabled}
          onClick={() => setWrapBleedEnabled(false)}
          className="min-h-[48px] rounded-lg px-3 py-1.5 text-left transition-all"
          style={{
            backgroundColor: !wrapBleedEnabled ? 'var(--bg-surface)' : 'transparent',
            color: !wrapBleedEnabled ? 'var(--accent-sage)' : 'var(--ink-secondary)',
            boxShadow: !wrapBleedEnabled ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
          }}
        >
          <p className="text-[13px] font-semibold leading-tight">Exact Trim (0 mm)</p>
          <p className="text-[11px] opacity-85">For pre-cut sheets</p>
        </button>

        <button
          type="button"
          aria-pressed={wrapBleedEnabled}
          onClick={() => setWrapBleedEnabled(true)}
          className="min-h-[48px] rounded-lg px-3 py-1.5 text-left transition-all"
          style={{
            backgroundColor: wrapBleedEnabled ? 'var(--bg-surface)' : 'transparent',
            color: wrapBleedEnabled ? 'var(--accent-primary)' : 'var(--ink-secondary)',
            boxShadow: wrapBleedEnabled ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
          }}
        >
          <p className="text-[13px] font-semibold leading-tight">Extra Bleed</p>
          <p className="text-[11px] opacity-85">+1.5 mm wrap gutter</p>
        </button>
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
