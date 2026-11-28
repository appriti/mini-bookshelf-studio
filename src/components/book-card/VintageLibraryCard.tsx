import React, { useState } from 'react';
import { ArrowLeft, Nfc, Printer, SlidersHorizontal, Star, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import { getEffectiveTier, TIER_DIMENSIONS } from '../../utils/bookGeometry';
import { getSpineInkColor } from '../../utils/colorContrast';
import { BookCoverArt } from '../common/BookCoverArt';
import { SpineTitleText } from '../common/SpineTitleText';
import { BottomSheet } from '../layout/BottomSheet';
import { SpineCustomizerSheet } from '../print-studio/SpineCustomizerSheet';
import { QuotesScratchpad } from './QuotesScratchpad';

interface VintageLibraryCardProps {
  book: Book;
}

export const VintageLibraryCard: React.FC<VintageLibraryCardProps> = ({ book }) => {
  const navigate = useNavigate();
  const {
    updateBook,
    deleteBook,
    queueBookForReprint,
    claimNfcTag,
    pushToast,
    bookSizeMode,
    nfcEnabled,
  } = useStudio();
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [repairOpen, setRepairOpen] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [tagDraft, setTagDraft] = useState(book.nfcTagId || '042');

  const effectiveTier = getEffectiveTier(book.thicknessTier, bookSizeMode);
  const tier = TIER_DIMENSIONS[effectiveTier];
  const spineInk = getSpineInkColor(book.spineColor);
  const catalogNum = nfcEnabled && book.nfcTagId ? `TAG #${book.nfcTagId}` : `NO. ${book.id.slice(-3).toUpperCase()}`;

  const ratingChoices = [3.0, 3.5, 4.0, 4.5, 5.0];

  const handleReprint = () => {
    queueBookForReprint(book.id);
    navigate('/print');
  };

  const handleRepairTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tagDraft.replace(/[^0-9A-Za-z]/g, '').padStart(3, '0');
    await claimNfcTag(cleaned, book.id);
    setRepairOpen(false);
  };

  return (
    <div className="px-4 py-4 pb-10 space-y-4">
      {/* Top Back Strip */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/shelf')}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors hover:bg-[#FFFDF9]"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Shelf</span>
        </button>

        {nfcEnabled && (
          <span
            className="font-mono-stamp inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium"
            style={{
              backgroundColor: book.nfcTagId ? 'rgba(94, 114, 97, 0.14)' : 'var(--accent-soft)',
              borderColor: book.nfcTagId ? 'rgba(94, 114, 97, 0.32)' : 'rgba(184, 93, 59, 0.25)',
              color: book.nfcTagId ? 'var(--accent-sage)' : 'var(--accent-primary)',
            }}
          >
            <Nfc className="h-3 w-3" />
            <span>{book.nfcTagId ? `NFC #${book.nfcTagId} • Paired` : 'Waiting for NFC Tap'}</span>
          </span>
        )}
      </div>

      {/* Vintage Catalog Card Header + 3D Hero */}
      <article
        className="rounded-3xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          boxShadow: '0 8px 28px rgba(36, 31, 28, 0.08)',
        }}
      >
        {/* Classic Library Catalog Card Double Rule */}
        <div
          className="flex items-center justify-between border-b px-5 py-2.5"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'rgba(246, 242, 233, 0.55)',
          }}
        >
          <span
            className="font-mono-stamp text-[10px] uppercase tracking-widest"
            style={{ color: 'var(--ink-secondary)' }}
          >
            EX LIBRIS • {book.finishYear}
          </span>
          <span
            className="font-mono-stamp text-[10px] font-semibold"
            style={{ color: 'var(--accent-primary)' }}
          >
            {catalogNum}
          </span>
        </div>
        <div className="h-[2px] border-b" style={{ borderColor: 'rgba(184, 93, 59, 0.28)' }} />

        {/* 3D Tilted Miniature Book Preview */}
        <div
          className="book-3d-stage flex justify-center py-6 px-4"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(255,253,249,1) 0%, rgba(246,242,233,0.75) 100%)',
          }}
        >
          <div className="book-3d-object">
            {/* Angled left convex spine */}
            <div
              className="book-3d-spine book-spine-convex flex flex-col items-center justify-between py-2.5"
              style={{
                width: `${Math.round(tier.spinePx * 0.72)}px`,
                height: '164px',
                backgroundColor: book.spineColor,
                color: spineInk,
              }}
            >
              <span className="w-2/3 h-px opacity-40" style={{ backgroundColor: spineInk }} />
              <div className="flex-1 flex items-center justify-center overflow-hidden my-1">
                <SpineTitleText
                  title={book.title}
                  spineStyle={book.spineStyle}
                  spineLayout={book.spineLayout ?? 'fit'}
                  tier={effectiveTier}
                  maxLengthPx={116}
                  baseFontSizePx={9}
                />
              </div>
              <span className="font-mono-stamp text-[7px] opacity-80">
                {String(book.finishYear).slice(-2)}
              </span>
            </div>

            {/* Front Cover */}
            <div className="relative h-[164px] w-[112px] overflow-hidden rounded-r-md shadow-md">
              <BookCoverArt
                title={book.title}
                author={book.author}
                paletteSwatches={book.paletteSwatches}
                coverAccent={book.coverAccent}
                coverPattern={book.coverPattern}
                coverMode={book.coverMode}
                publisherCoverUrl={book.publisherCoverUrl}
                customCoverUrl={book.customCoverUrl}
                className="h-full w-full"
              />
              <div className="book-3d-pages" aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* Title, Author & Stamp Bar */}
        <div className="px-5 pb-5 space-y-4">
          <div className="text-center space-y-1">
            <h1
              className="font-serif-editorial text-[22px] font-semibold leading-tight"
              style={{ color: 'var(--ink-primary)' }}
            >
              {book.title}
            </h1>
            <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
              {book.author}
            </p>
          </div>

          {/* Interactive Half-Star Rating Strip */}
          <div className="flex items-center justify-center gap-1.5">
            {ratingChoices.map((val) => {
              const active = book.rating === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => updateBook(book.id, { rating: val })}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-mono-stamp transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                    color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                    fontWeight: active ? 600 : 400,
                  }}
                >
                  <Star className={`h-3 w-3 ${active ? 'fill-current' : ''}`} />
                  <span>{val.toFixed(1)}</span>
                </button>
              );
            })}
          </div>

          {/* Metadata Stamp Grid */}
          <div
            className="grid grid-cols-3 gap-2 rounded-2xl border p-3 text-center"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div>
              <p className="font-mono-stamp text-[9px] uppercase" style={{ color: 'var(--ink-secondary)' }}>
                Finished
              </p>
              <p className="font-mono-stamp text-xs font-medium mt-0.5">{book.finishDate}</p>
            </div>
            <div>
              <p className="font-mono-stamp text-[9px] uppercase" style={{ color: 'var(--ink-secondary)' }}>
                Pages
              </p>
              <p className="font-mono-stamp text-xs font-medium mt-0.5">{book.pageCount} pp</p>
            </div>
            <div>
              <p className="font-mono-stamp text-[9px] uppercase" style={{ color: 'var(--ink-secondary)' }}>
                Blank Size
              </p>
              <p className="font-mono-stamp text-xs font-medium mt-0.5">
                {tier.label} ({tier.spineMm}mm)
              </p>
            </div>
          </div>

          {/* Genre + Kindle Unlimited Stamp */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span
              className="font-mono-stamp rounded-full border px-2.5 py-0.5 text-[10px]"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}
            >
              {book.genre}
            </span>
            {book.isKindleUnlimited && (
              <span
                className="font-mono-stamp rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                KINDLE UNLIMITED
              </span>
            )}
          </div>

          {/* Imported Goodreads Notes */}
          <div
            className="rounded-2xl border p-3.5 space-y-1.5"
            style={{
              backgroundColor: 'rgba(246, 242, 233, 0.55)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <p
              className="font-mono-stamp text-[10px] uppercase tracking-wider"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Reading Note (from Goodreads)
            </p>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
              {book.goodreadsReview ||
                'Imported without a public review—add your favorite quotes or memories below.'}
            </p>
          </div>

          {/* Minimalist Status Override Pill */}
          {(() => {
            const statusOptions: { value: 'queued' | 'printed' | 'shelved'; label: string }[] = nfcEnabled
              ? [
                  { value: 'queued', label: 'To Print' },
                  { value: 'printed', label: 'Printed' },
                  { value: 'shelved', label: 'Shelved' },
                ]
              : [
                  { value: 'queued', label: 'To Print' },
                  { value: 'shelved', label: 'Shelved' },
                ];
            const activeStatus =
              !nfcEnabled && book.status === 'printed' ? 'shelved' : book.status;

            return (
              <div
                role="group"
                aria-label="Physical shelf status"
                className={`grid gap-1 rounded-xl border p-1 ${
                  nfcEnabled ? 'grid-cols-3' : 'grid-cols-2'
                }`}
                style={{
                  backgroundColor: 'rgba(246, 242, 233, 0.55)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                {statusOptions.map((opt) => {
                  const isActive = activeStatus === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        if (isActive) return;
                        const shelfLocation =
                          opt.value === 'shelved'
                            ? `${book.finishYear} Top Ledge`
                            : opt.value === 'printed'
                              ? 'Waiting to Pair'
                              : 'Print Queue';
                        updateBook(book.id, { status: opt.value, shelfLocation });
                        pushToast(
                          opt.value === 'shelved'
                            ? `Marked "${book.title}" shelved`
                            : opt.value === 'printed'
                              ? `Marked "${book.title}" printed`
                              : `Moved "${book.title}" to To Print`,
                          opt.value === 'shelved' ? 'sage' : 'warm'
                        );
                      }}
                      className="min-h-[34px] rounded-lg px-2 py-1 text-[11px] font-medium transition-all"
                      style={{
                        backgroundColor: isActive ? 'var(--bg-surface)' : 'transparent',
                        color: isActive
                          ? opt.value === 'shelved'
                            ? 'var(--accent-sage)'
                            : opt.value === 'queued'
                              ? 'var(--accent-primary)'
                              : 'var(--ink-primary)'
                          : 'var(--ink-secondary)',
                        boxShadow: isActive ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            );
          })()}

          {/* Quiet Actions Row */}
          <div className={`grid gap-2 pt-1 ${nfcEnabled ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <button
              type="button"
              onClick={handleReprint}
              className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-medium transition-colors hover:bg-[#F6F2E9]"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
            >
              <Printer className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>Reprint</span>
            </button>
            <button
              type="button"
              onClick={() => setCustomizerOpen(true)}
              className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-medium transition-colors hover:bg-[#F6F2E9]"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>Edit Spine</span>
            </button>
            {nfcEnabled && (
              <button
                type="button"
                onClick={() => setRepairOpen(true)}
                className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-medium transition-colors hover:bg-[#F6F2E9]"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
              >
                <Nfc className="h-3.5 w-3.5" style={{ color: 'var(--accent-sage)' }} />
                <span>Re-pair NFC</span>
              </button>
            )}
          </div>
        </div>
      </article>

      {/* Local Favorite Quotes & Shelf Location */}
      <QuotesScratchpad book={book} />

      <div className="pt-1 flex justify-center">
        <button
          type="button"
          onClick={() => setConfirmRemoveOpen(true)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors hover:bg-[#F2E2DA]/60"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Remove book from shelf</span>
        </button>
      </div>

      <SpineCustomizerSheet
        book={book}
        open={customizerOpen}
        onClose={() => setCustomizerOpen(false)}
      />

      <BottomSheet
        open={confirmRemoveOpen}
        onClose={() => setConfirmRemoveOpen(false)}
        title="Remove this book?"
        subtitle={book.title}
        variant="center"
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            This removes <strong>{book.title}</strong> and its saved quotes from your shelf and
            print queue. You can always add or re-import it later.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => setConfirmRemoveOpen(false)}
              className="min-h-[44px] flex-1 rounded-xl border text-xs font-semibold"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                setConfirmRemoveOpen(false);
                await deleteBook(book.id);
                navigate('/shelf');
              }}
              className="min-h-[44px] flex-1 rounded-xl text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Remove Book
            </button>
          </div>
        </div>
      </BottomSheet>

      <BottomSheet
        open={repairOpen}
        onClose={() => setRepairOpen(false)}
        title="Pair or Update NFC Tag"
        subtitle={`Choose which pre-encoded tag sits inside "${book.title}"`}
        variant="center"
      >
        <form onSubmit={handleRepairTag} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
              Tag Number (001 – 999)
            </span>
            <input
              type="text"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              autoFocus
              className="font-mono-stamp min-h-[44px] w-full rounded-xl border px-3 text-sm"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setRepairOpen(false)}
              className="min-h-[44px] flex-1 rounded-xl border text-xs font-semibold"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] flex-1 rounded-xl text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--accent-sage)' }}
            >
              Save Tag Binding
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
};
