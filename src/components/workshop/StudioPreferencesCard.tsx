import React from 'react';
import { BookCopy, BookOpenText, Nfc, Ruler, Scissors } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type { BackCoverStyle } from '../../types/book';

export const StudioPreferencesCard: React.FC = () => {
  const {
    bookSizeMode,
    setBookSizeMode,
    nfcEnabled,
    setNfcEnabled,
    defaultBackCoverStyle,
    setDefaultBackCoverStyle,
    wrapBleedEnabled,
    setWrapBleedEnabled,
  } = useStudio();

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

      {/* Book Size Mode Toggle */}
      <div className="space-y-1.5">
        <p
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--ink-secondary)' }}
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
            onClick={() => setBookSizeMode('dimensional')}
            className="min-h-[46px] rounded-lg px-2.5 py-1.5 text-left transition-all"
            style={{
              backgroundColor:
                bookSizeMode === 'dimensional' ? 'var(--bg-surface)' : 'transparent',
              color:
                bookSizeMode === 'dimensional'
                  ? 'var(--accent-primary)'
                  : 'var(--ink-secondary)',
              boxShadow:
                bookSizeMode === 'dimensional' ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
            }}
          >
            <p className="text-xs font-semibold leading-tight">Dimensional</p>
            <p className="text-[10px] opacity-85">Thin / Std / Brick</p>
          </button>

          <button
            type="button"
            onClick={() => setBookSizeMode('standard-only')}
            className="min-h-[46px] rounded-lg px-2.5 py-1.5 text-left transition-all"
            style={{
              backgroundColor:
                bookSizeMode === 'standard-only' ? 'var(--bg-surface)' : 'transparent',
              color:
                bookSizeMode === 'standard-only'
                  ? 'var(--accent-primary)'
                  : 'var(--ink-secondary)',
              boxShadow:
                bookSizeMode === 'standard-only' ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
            }}
          >
            <p className="text-xs font-semibold leading-tight">Single Standard</p>
            <p className="text-[10px] opacity-85">All 12 mm blanks</p>
          </button>
        </div>
      </div>

      {/* Optional NFC Pairing Toggle */}
      <div className="space-y-1.5">
        <p
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <Nfc className="h-3.5 w-3.5" style={{ color: 'var(--accent-sage)' }} />
          <span>NFC Tag Pairing</span>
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
            onClick={() => setNfcEnabled(true)}
            className="min-h-[46px] rounded-lg px-2.5 py-1.5 text-left transition-all"
            style={{
              backgroundColor: nfcEnabled ? 'var(--bg-surface)' : 'transparent',
              color: nfcEnabled ? 'var(--accent-sage)' : 'var(--ink-secondary)',
              boxShadow: nfcEnabled ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
            }}
          >
            <p className="text-xs font-semibold leading-tight">NFC On</p>
            <p className="text-[10px] opacity-85">Ghost until tapped</p>
          </button>

          <button
            type="button"
            onClick={() => setNfcEnabled(false)}
            className="min-h-[46px] rounded-lg px-2.5 py-1.5 text-left transition-all"
            style={{
              backgroundColor: !nfcEnabled ? 'var(--bg-surface)' : 'transparent',
              color: !nfcEnabled ? 'var(--accent-primary)' : 'var(--ink-secondary)',
              boxShadow: !nfcEnabled ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
            }}
          >
            <p className="text-xs font-semibold leading-tight inline-flex items-center gap-1">
              <BookCopy className="h-3 w-3" />
              <span>NFC Off</span>
            </p>
            <p className="text-[10px] opacity-85">Full shelf colors</p>
          </button>
        </div>
        <p className="text-[11px] leading-snug" style={{ color: 'var(--ink-secondary)' }}>
          {nfcEnabled
            ? 'New books show dashed ghost spines until printed and NFC-tapped.'
            : 'All books appear with full-color solid spines right away—printing marks them shelved automatically.'}
        </p>
      </div>

      {/* Default Back Cover Style */}
      <div className="space-y-1.5">
        <p
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <BookOpenText className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
          <span>Default Back Cover</span>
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
              { id: 'quote' as BackCoverStyle, label: 'Quote', sub: 'Note or review' },
              { id: 'bookplate' as BackCoverStyle, label: 'Bookplate', sub: 'Ex Libris card' },
              { id: 'minimal' as BackCoverStyle, label: 'Minimal', sub: 'Emblem only' },
            ] as const
          ).map((opt) => {
            const active = defaultBackCoverStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDefaultBackCoverStyle(opt.id)}
                className="min-h-[46px] rounded-lg px-2 py-1.5 text-left transition-all"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                  boxShadow: active ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
                }}
              >
                <p className="text-xs font-semibold leading-tight">{opt.label}</p>
                <p className="text-[10px] opacity-85">{opt.sub}</p>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] leading-snug" style={{ color: 'var(--ink-secondary)' }}>
          {defaultBackCoverStyle === 'quote'
            ? 'Prints your favorite quote or Goodreads note on the back—automatically switches to Bookplate when a book has no text.'
            : defaultBackCoverStyle === 'bookplate'
              ? 'Frames each back cover with an Ex Libris bookplate, finish month, star rating, and miniature barcode.'
              : 'Keeps every back cover quiet cloth with a centered colophon diamond and miniature barcode.'}
        </p>
      </div>

      {/* Wrap Edge Bleed Mode */}
      <div className="space-y-1.5">
        <p
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <Scissors className="h-3.5 w-3.5" style={{ color: 'var(--accent-sage)' }} />
          <span>Wrap Edge Trim</span>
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
            onClick={() => setWrapBleedEnabled(false)}
            className="min-h-[46px] rounded-lg px-2.5 py-1.5 text-left transition-all"
            style={{
              backgroundColor: !wrapBleedEnabled ? 'var(--bg-surface)' : 'transparent',
              color: !wrapBleedEnabled ? 'var(--accent-sage)' : 'var(--ink-secondary)',
              boxShadow: !wrapBleedEnabled ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
            }}
          >
            <p className="text-xs font-semibold leading-tight">Exact Trim (0 mm)</p>
            <p className="text-[10px] opacity-85">True 76.2 × 50.8 mm</p>
          </button>

          <button
            type="button"
            onClick={() => setWrapBleedEnabled(true)}
            className="min-h-[46px] rounded-lg px-2.5 py-1.5 text-left transition-all"
            style={{
              backgroundColor: wrapBleedEnabled ? 'var(--bg-surface)' : 'transparent',
              color: wrapBleedEnabled ? 'var(--accent-primary)' : 'var(--ink-secondary)',
              boxShadow: wrapBleedEnabled ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
            }}
          >
            <p className="text-xs font-semibold leading-tight">Die-Cut Bleed</p>
            <p className="text-[10px] opacity-85">+1.5 mm wrap gutter</p>
          </button>
        </div>
      </div>
    </section>
  );
};
