import React from 'react';
import type { SpineLayout, SpineStyle, ThicknessTier } from '../../types/book';
import { computeSpineTypography } from '../../utils/spineText';

interface SpineTitleTextProps {
  title: string;
  spineStyle: SpineStyle;
  spineLayout?: SpineLayout;
  tier: ThicknessTier;
  maxLengthPx: number;
  baseFontSizePx: number;
}

export const SpineTitleText: React.FC<SpineTitleTextProps> = ({
  title,
  spineStyle,
  spineLayout = 'fit',
  tier,
  maxLengthPx,
  baseFontSizePx,
}) => {
  const fontClass =
    spineStyle === 'classic-serif'
      ? 'font-serif-editorial font-semibold'
      : spineStyle === 'modern-bold'
        ? 'font-sans-ui font-bold uppercase tracking-wide'
        : 'font-sans-ui font-medium tracking-wider';

  const { lines, fontSizePx } = computeSpineTypography({
    title,
    layout: spineLayout,
    tier,
    maxLengthPx,
    baseFontSizePx,
    isUppercase: spineStyle === 'modern-bold',
  });

  return (
    <div
      className="flex flex-row items-center justify-center gap-[1.5px] overflow-hidden"
      style={{ maxHeight: `${maxLengthPx}px` }}
    >
      {lines.map((line, idx) => (
        <span
          key={idx}
          className={`${fontClass} whitespace-nowrap text-center leading-none`}
          style={{
            writingMode: 'vertical-rl',
            transform: 'rotate(180deg)',
            fontSize: `${fontSizePx.toFixed(2)}px`,
            maxHeight: `${maxLengthPx}px`,
            overflow: 'hidden',
            textOverflow: spineLayout === 'normal' ? 'ellipsis' : 'clip',
          }}
        >
          {line}
        </span>
      ))}
    </div>
  );
};
