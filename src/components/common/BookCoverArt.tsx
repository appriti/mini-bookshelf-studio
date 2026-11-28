import React, { useEffect, useState } from 'react';
import type { CoverMode, CoverPattern } from '../../types/book';
import { getSpineInkColor, mixHex } from '../../utils/colorContrast';

interface BookCoverArtProps {
  title: string;
  author: string;
  paletteSwatches: [string, string, string, string];
  coverAccent: string;
  coverPattern: CoverPattern;
  coverMode?: CoverMode;
  publisherCoverUrl?: string;
  customCoverUrl?: string;
  onImageFallback?: () => void;
  compact?: boolean;
  className?: string;
}

export const BookCoverArt: React.FC<BookCoverArtProps> = ({
  title,
  author,
  paletteSwatches,
  coverAccent,
  coverPattern,
  coverMode = 'studio',
  publisherCoverUrl,
  customCoverUrl,
  onImageFallback,
  compact = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const activeImageUrl =
    coverMode === 'custom'
      ? customCoverUrl
      : coverMode === 'publisher'
        ? publisherCoverUrl
        : undefined;

  useEffect(() => {
    setImgFailed(false);
  }, [coverMode, publisherCoverUrl, customCoverUrl]);

  const showPhoto = Boolean(activeImageUrl) && !imgFailed;

  const baseBg = paletteSwatches[0] || '#2C423F';
  const secondary = paletteSwatches[1] || '#B85D3B';
  const highlight = coverAccent || paletteSwatches[2] || '#E8D8BE';
  const ink = getSpineInkColor(baseBg);
  const softOverlay = mixHex(baseBg, '#FFFFFF', 0.14);

  return (
    <div
      className={`relative overflow-hidden select-none ${className}`}
      style={{
        backgroundColor: baseBg,
        color: ink,
      }}
    >
      {showPhoto ? (
        <img
          src={activeImageUrl}
          alt={`${title} cover`}
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => {
            setImgFailed(true);
            onImageFallback?.();
          }}
        />
      ) : (
        <>
          {/* Bespoke editorial SVG artwork per cover pattern */}
          <svg
            viewBox="0 0 120 178"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 h-full w-full pointer-events-none"
            aria-hidden="true"
          >
        <defs>
          <linearGradient id={`grad-${coverPattern}-${baseBg.replace('#', '')}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={softOverlay} stopOpacity="0.65" />
            <stop offset="100%" stopColor={baseBg} stopOpacity="0.95" />
          </linearGradient>
        </defs>
        <rect width="120" height="178" fill={`url(#grad-${coverPattern}-${baseBg.replace('#', '')})`} />

        {coverPattern === 'botanical' && (
          <g opacity="0.88">
            <rect x="8" y="8" width="104" height="162" rx="4" fill="none" stroke={highlight} strokeOpacity="0.35" strokeWidth="1" />
            <path
              d="M60 156 C58 118, 62 96, 60 66"
              stroke={highlight}
              strokeWidth="1.6"
              fill="none"
              strokeLinecap="round"
            />
            <ellipse cx="45" cy="112" rx="14" ry="7" transform="rotate(-28 45 112)" fill={secondary} fillOpacity="0.72" />
            <ellipse cx="75" cy="102" rx="15" ry="7" transform="rotate(24 75 102)" fill={highlight} fillOpacity="0.55" />
            <ellipse cx="47" cy="86" rx="12" ry="6" transform="rotate(-22 47 86)" fill={highlight} fillOpacity="0.62" />
            <ellipse cx="73" cy="77" rx="11" ry="5.5" transform="rotate(30 73 77)" fill={secondary} fillOpacity="0.7" />
            <circle cx="60" cy="61" r="7" fill={highlight} fillOpacity="0.85" />
          </g>
        )}

        {coverPattern === 'celestial' && (
          <g>
            <circle cx="60" cy="96" r="38" fill="none" stroke={highlight} strokeOpacity="0.35" strokeWidth="1" />
            <circle cx="60" cy="96" r="28" fill={secondary} fillOpacity="0.32" stroke={highlight} strokeOpacity="0.55" strokeWidth="1.2" />
            <path
              d="M68 74 A18 18 0 1 0 74 112 A14 14 0 1 1 68 74 Z"
              fill={highlight}
              fillOpacity="0.88"
            />
            <circle cx="28" cy="36" r="1.8" fill={highlight} fillOpacity="0.75" />
            <circle cx="94" cy="44" r="1.4" fill={highlight} fillOpacity="0.7" />
            <circle cx="34" cy="144" r="1.5" fill={highlight} fillOpacity="0.65" />
            <path d="M90 132 L92 137 L97 139 L92 141 L90 146 L88 141 L83 139 L88 137 Z" fill={highlight} fillOpacity="0.8" />
          </g>
        )}

        {coverPattern === 'editorial' && (
          <g>
            <rect x="11" y="11" width="98" height="156" fill="none" stroke={highlight} strokeOpacity="0.48" strokeWidth="1.2" />
            <rect x="15" y="15" width="90" height="148" fill="none" stroke={highlight} strokeOpacity="0.22" strokeWidth="0.8" />
            <rect x="20" y="72" width="80" height="58" rx="2" fill={secondary} fillOpacity="0.55" />
            <line x1="34" y1="142" x2="86" y2="142" stroke={highlight} strokeOpacity="0.6" strokeWidth="1.2" />
          </g>
        )}

        {coverPattern === 'arch' && (
          <g>
            <path
              d="M22 162 L22 92 A38 38 0 0 1 98 92 L98 162 Z"
              fill={secondary}
              fillOpacity="0.68"
            />
            <path
              d="M32 162 L32 95 A28 28 0 0 1 88 95 L88 162 Z"
              fill="none"
              stroke={highlight}
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
            <circle cx="60" cy="88" r="11" fill={highlight} fillOpacity="0.82" />
          </g>
        )}

        {coverPattern === 'waves' && (
          <g>
            <path d="M0 105 Q30 92 60 105 T120 105 L120 178 L0 178 Z" fill={secondary} fillOpacity="0.6" />
            <path d="M0 124 Q30 112 60 124 T120 124 L120 178 L0 178 Z" fill={highlight} fillOpacity="0.34" />
            <path d="M0 144 Q30 134 60 144 T120 144 L120 178 L0 178 Z" fill={secondary} fillOpacity="0.72" />
            <circle cx="84" cy="48" r="10" fill={highlight} fillOpacity="0.72" />
          </g>
        )}

        {coverPattern === 'emblem' && (
          <g>
            <polygon
              points="60,56 84,88 60,120 36,88"
              fill={secondary}
              fillOpacity="0.62"
              stroke={highlight}
              strokeOpacity="0.7"
              strokeWidth="1.2"
            />
            <circle cx="60" cy="88" r="10" fill={highlight} fillOpacity="0.86" />
            <line x1="22" y1="152" x2="98" y2="152" stroke={highlight} strokeOpacity="0.4" strokeWidth="1" />
          </g>
        )}
          </svg>
        </>
      )}

      {/* Subtle cloth hinge crease on left edge */}
      <div
        className="pointer-events-none absolute inset-y-0 left-0 z-10 w-1.5"
        style={{
          background:
            'linear-gradient(90deg, rgba(0,0,0,0.22) 0%, rgba(255,255,255,0.12) 60%, transparent 100%)',
        }}
      />

      {/* Typography overlay (for Studio Cloth covers or fallback) */}
      {!showPhoto && (
        <div
          className={`relative z-10 flex h-full flex-col justify-between ${
            compact ? 'p-1.5' : 'p-2.5'
          }`}
        >
          <div className="space-y-0.5">
            <p
              className={`font-serif-editorial font-semibold leading-tight tracking-tight ${
                compact ? 'text-[8px] line-clamp-3' : 'text-[11px] line-clamp-3'
              }`}
              style={{ textShadow: ink === '#F9F6F0' ? '0 1px 2px rgba(0,0,0,0.28)' : 'none' }}
            >
              {title}
            </p>
          </div>
          <p
            className={`font-sans-ui uppercase tracking-wider opacity-85 truncate ${
              compact ? 'text-[6px]' : 'text-[8px]'
            }`}
          >
            {author}
          </p>
        </div>
      )}
    </div>
  );
};
