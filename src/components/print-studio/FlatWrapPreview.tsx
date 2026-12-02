import React from 'react';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import { generateBarcodeBars, resolveBackCover } from '../../utils/backCover';
import { getEffectiveTier, PLAIN_TIER_LABELS, TIER_DIMENSIONS, TOTAL_WRAP_MM } from '../../utils/bookGeometry';
import { getSpineInkColor } from '../../utils/colorContrast';
import { BookCoverArt } from '../common/BookCoverArt';
import { SpineTitleText } from '../common/SpineTitleText';

const MiniBarcode: React.FC<{ seed: string; color: string; compact?: boolean }> = ({
  seed,
  color,
  compact = false,
}) => {
  const bars = generateBarcodeBars(seed);
  return (
    <svg
      viewBox="0 0 48 12"
      className={compact ? 'h-2.5 w-10' : 'h-3 w-12'}
      aria-hidden="true"
    >
      {bars.map((bar, idx) => (
        <rect
          key={idx}
          x={bar.x}
          y={0}
          width={bar.w}
          height={idx < 2 || idx >= bars.length - 2 ? 12 : 10.2}
          fill={color}
          opacity={0.76}
        />
      ))}
    </svg>
  );
};

type WrapPanelId = 'back' | 'spine' | 'front';

interface FlatWrapPreviewProps {
  book: Book;
  showBleedGuide?: boolean;
  compact?: boolean;
  activePanel?: WrapPanelId;
  onSelectPanel?: (panel: WrapPanelId) => void;
}

export const FlatWrapPreview: React.FC<FlatWrapPreviewProps> = ({
  book,
  showBleedGuide,
  compact = false,
  activePanel,
  onSelectPanel,
}) => {
  const { bookSizeMode, defaultBackCoverStyle, wrapBleedMm } = useStudio();
  const effectiveBleedMm =
    showBleedGuide === false
      ? 0
      : showBleedGuide === true
        ? wrapBleedMm > 0
          ? wrapBleedMm
          : 1.5
        : wrapBleedMm;
  const bleedVisible = effectiveBleedMm > 0;
  const bleedPadClass =
    effectiveBleedMm >= 1.5 ? 'p-1.5' : effectiveBleedMm > 0 ? 'p-[3px]' : 'p-0';
  const effectiveTier = getEffectiveTier(book.thicknessTier, bookSizeMode);
  const tier = TIER_DIMENSIONS[effectiveTier];
  const backPct = (tier.coverMm / TOTAL_WRAP_MM) * 100;
  const spinePct = (tier.spineMm / TOTAL_WRAP_MM) * 100;
  const frontPct = (tier.coverMm / TOTAL_WRAP_MM) * 100;
  const ink = getSpineInkColor(book.spineColor);
  const back = resolveBackCover(book, defaultBackCoverStyle);
  const filledStars = Math.max(0, Math.min(5, Math.round(book.rating)));
  const barcodeSeed = book.isbn || book.id || book.title;

  return (
    <div className="space-y-2">
      {/* Outer bleed margin frame when enabled */}
      <div
        className={`relative mx-auto rounded-lg transition-all ${bleedPadClass} ${
          bleedVisible ? 'border border-dashed' : ''
        }`}
        style={{
          maxWidth: compact ? '260px' : '336px',
          borderColor: bleedVisible ? 'rgba(184, 93, 59, 0.45)' : 'transparent',
          backgroundColor: bleedVisible ? `${book.spineColor}1F` : 'transparent',
        }}
      >
        {/* Exact 76.2mm x 50.8mm (3:2) flat sticker wrap */}
        <div
          className="relative flex w-full overflow-hidden rounded-[4px] shadow-md"
          style={{ aspectRatio: '3 / 2' }}
        >
          {/* Back Cover */}
          <div
            className={`relative flex flex-col ${
              back.resolvedStyle === 'bookplate'
                ? 'justify-between p-2'
                : back.resolvedStyle === 'minimal'
                  ? 'justify-between p-2'
                  : 'justify-between p-2.5'
            }`}
            style={{
              width: `${backPct}%`,
              backgroundColor: book.spineColor,
              color: ink,
            }}
          >
            {back.resolvedStyle === 'bookplate' ? (
              <>
                <div
                  className="flex flex-1 flex-col items-center justify-between border px-1.5 py-2 text-center"
                  style={{
                    borderColor: `${ink}7A`,
                    boxShadow: `inset 0 0 0 1px ${book.spineColor}, inset 0 0 0 2px ${ink}38`,
                  }}
                >
                  <div className="w-full space-y-1">
                    <span
                      className={`font-mono-stamp block uppercase tracking-[0.16em] opacity-85 ${
                        compact ? 'text-[5.5px]' : 'text-[6.5px]'
                      }`}
                    >
                      EX LIBRIS
                    </span>
                    <div className="flex items-center justify-center gap-1 opacity-55">
                      <span className="h-px flex-1" style={{ backgroundColor: ink }} />
                      <span className="h-1 w-1 rotate-45" style={{ backgroundColor: ink }} />
                      <span className="h-px flex-1" style={{ backgroundColor: ink }} />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p
                      className={`font-serif-editorial font-semibold tracking-wide leading-none ${
                        compact ? 'text-[8px]' : 'text-[10px]'
                      }`}
                    >
                      {back.finishLabel}
                    </p>
                    <p
                      className={`tracking-[0.08em] leading-none opacity-90 ${
                        compact ? 'text-[6.5px]' : 'text-[8px]'
                      }`}
                      aria-label={`${book.rating} out of 5 stars`}
                    >
                      {'★'.repeat(filledStars)}
                      <span className="opacity-35">{'☆'.repeat(5 - filledStars)}</span>
                    </p>
                  </div>

                  <span
                    className={`font-mono-stamp uppercase tracking-wider opacity-75 ${
                      compact ? 'text-[5px]' : 'text-[6px]'
                    }`}
                  >
                    {book.pageCount} PAGES{book.isKindleUnlimited ? ' · KU' : ''}
                  </span>
                </div>

                <div className="mt-1.5 flex justify-center">
                  <MiniBarcode seed={barcodeSeed} color={ink} compact={compact} />
                </div>
              </>
            ) : back.resolvedStyle === 'minimal' ? (
              <>
                <div className="flex-1 flex flex-col items-center justify-center gap-1.5">
                  <div className="flex items-center justify-center gap-1.5 opacity-65">
                    <span className="h-px w-3.5" style={{ backgroundColor: ink }} />
                    <span className="h-2 w-2 rotate-45" style={{ backgroundColor: ink }} />
                    <span className="h-px w-3.5" style={{ backgroundColor: ink }} />
                  </div>
                  <span
                    className={`font-mono-stamp uppercase tracking-[0.14em] opacity-75 ${
                      compact ? 'text-[5.5px]' : 'text-[6.5px]'
                    }`}
                  >
                    EX LIBRIS · {book.finishYear}
                  </span>
                </div>
                <div className="flex justify-center pb-0.5">
                  <MiniBarcode seed={barcodeSeed} color={ink} compact={compact} />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <span
                    className={`font-mono-stamp block uppercase tracking-widest opacity-75 ${
                      compact ? 'text-[6px]' : 'text-[7px]'
                    }`}
                  >
                    {back.genreLabel || 'EX LIBRIS'}
                  </span>
                  <p
                    className={`font-serif-editorial leading-snug opacity-92 line-clamp-5 ${
                      back.source === 'quote' ? 'italic' : ''
                    } ${compact ? 'text-[7.5px]' : 'text-[8.5px]'}`}
                  >
                    {back.source === 'quote' ? `“${back.text}”` : back.text}
                  </p>
                </div>
                <div
                  className="flex items-center justify-between border-t pt-1 opacity-78"
                  style={{ borderColor: `${ink}33` }}
                >
                  <span className={`font-mono-stamp ${compact ? 'text-[6px]' : 'text-[6.5px]'}`}>
                    {book.isKindleUnlimited ? 'KU EDITION' : 'EX LIBRIS'}
                  </span>
                  <span className={`font-mono-stamp ${compact ? 'text-[6px]' : 'text-[6.5px]'}`}>
                    {book.rating.toFixed(1)}/5
                  </span>
                </div>
              </>
            )}
            {onSelectPanel && (
              <button
                type="button"
                aria-label="Edit Back Cover"
                aria-pressed={activePanel === 'back'}
                onClick={() => onSelectPanel('back')}
                className={`absolute inset-0 z-20 cursor-pointer transition-all focus-visible:outline-offset-[-2px] ${
                  activePanel === 'back' ? '' : 'hover:bg-white/10'
                }`}
                style={
                  activePanel === 'back'
                    ? { boxShadow: 'inset 0 0 0 2px var(--accent-primary)' }
                    : undefined
                }
              />
            )}
          </div>

          {/* Left hinge crease guide (10% opacity) */}
          <div
            className="pointer-events-none z-10 w-px shrink-0"
            style={{ backgroundColor: ink, opacity: 0.14 }}
            aria-hidden="true"
          />

          {/* Spine — 1:1 parity with BookSpine */}
          <div
            className="relative flex flex-col items-center justify-between py-2 px-0.5"
            style={{
              width: `${spinePct}%`,
              backgroundColor: book.spineColor,
              color: ink,
              boxShadow:
                'inset 2px 0 3px rgba(255,255,255,0.12), inset -2px 0 3px rgba(0,0,0,0.12)',
            }}
          >
            <span
              className="w-3/5 h-[1.5px] rounded-full opacity-40"
              style={{ backgroundColor: ink }}
            />
            <div className="flex-1 flex items-center justify-center overflow-hidden my-1">
              <SpineTitleText
                title={book.title}
                spineStyle={book.spineStyle}
                spineLayout={book.spineLayout ?? 'fit'}
                tier={effectiveTier}
                maxLengthPx={compact ? 110 : 148}
                baseFontSizePx={compact ? 7.5 : effectiveTier === 'thin' ? 8.5 : 10}
              />
            </div>
            <span className="font-mono-stamp text-[6.5px] opacity-80 leading-none">
              {String(book.finishYear).slice(-2)}
              {book.rating >= 4.5 ? '★' : ''}
            </span>
            {onSelectPanel && (
              <button
                type="button"
                aria-label="Edit Spine"
                aria-pressed={activePanel === 'spine'}
                onClick={() => onSelectPanel('spine')}
                className={`absolute inset-0 z-20 cursor-pointer transition-all focus-visible:outline-offset-[-2px] ${
                  activePanel === 'spine' ? '' : 'hover:bg-white/10'
                }`}
                style={
                  activePanel === 'spine'
                    ? { boxShadow: 'inset 0 0 0 2px var(--accent-primary)' }
                    : undefined
                }
              />
            )}
          </div>

          {/* Right hinge crease guide (10% opacity) */}
          <div
            className="pointer-events-none z-10 w-px shrink-0"
            style={{ backgroundColor: ink, opacity: 0.14 }}
            aria-hidden="true"
          />

          {/* Front Cover */}
          <div className="relative h-full" style={{ width: `${frontPct}%` }}>
            <BookCoverArt
              title={book.title}
              author={book.author}
              paletteSwatches={book.paletteSwatches}
              coverAccent={book.coverAccent}
              coverPattern={book.coverPattern}
              coverMode={book.coverMode}
              publisherCoverUrl={book.publisherCoverUrl}
              customCoverUrl={book.customCoverUrl}
              compact={compact}
              className="h-full w-full"
            />
            {onSelectPanel && (
              <button
                type="button"
                aria-label="Edit Front Cover"
                aria-pressed={activePanel === 'front'}
                onClick={() => onSelectPanel('front')}
                className={`absolute inset-0 z-20 cursor-pointer transition-all focus-visible:outline-offset-[-2px] ${
                  activePanel === 'front' ? '' : 'hover:bg-white/10'
                }`}
                style={
                  activePanel === 'front'
                    ? { boxShadow: 'inset 0 0 0 2px var(--accent-primary)' }
                    : undefined
                }
              />
            )}
          </div>
        </div>
      </div>

      {!compact && (
        <div
          className="flex items-center justify-between px-1 text-[11px]"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <span>
            2&quot; × 3&quot; full-wrap sticker •{' '}
            {bookSizeMode === 'standard-only'
              ? 'Regular (same size)'
              : `${PLAIN_TIER_LABELS[effectiveTier]} blank`}
          </span>
        </div>
      )}
    </div>
  );
};
