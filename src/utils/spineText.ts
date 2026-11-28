import type { SpineLayout, ThicknessTier } from '../types/book';

/**
 * Splits a book title across 2 lines minimizing length imbalance between top and bottom
 * so stacked spines never leave an awkward single-word orphan when a better split exists.
 */
export function splitTitleBalanced(title: string): [string, string] {
  const words = (title || '').trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    const single = words[0] ?? '';
    if (single.length >= 10) {
      const mid = Math.floor(single.length / 2);
      return [single.slice(0, mid), single.slice(mid)];
    }
    return [single, ''];
  }

  let bestIdx = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i += 1) {
    const line1 = words.slice(0, i).join(' ');
    const line2 = words.slice(i).join(' ');
    const diff = Math.abs(line1.length - line2.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return [words.slice(0, bestIdx).join(' '), words.slice(bestIdx).join(' ')];
}

export interface SpineTypographyResult {
  lines: string[];
  fontSizePx: number;
}

/**
 * Computes crisp vertical spine lines and font sizing so titles never clip or spill
 * outside the physical 50.8 mm spine boundary.
 */
export function computeSpineTypography(params: {
  title: string;
  layout?: SpineLayout;
  tier: ThicknessTier;
  maxLengthPx: number;
  baseFontSizePx: number;
  isUppercase?: boolean;
}): SpineTypographyResult {
  const {
    title,
    layout = 'fit',
    tier,
    maxLengthPx,
    baseFontSizePx,
    isUppercase = false,
  } = params;

  const raw = (title || '').trim();
  const display = isUppercase ? raw.toUpperCase() : raw;
  const avgCharFactor = isUppercase ? 0.68 : 0.56;

  if (layout === 'normal') {
    return {
      lines: [display],
      fontSizePx: baseFontSizePx,
    };
  }

  if (layout === 'stacked') {
    const [l1, l2] = splitTitleBalanced(display);
    const lines = [l1, l2].filter(Boolean);
    const longestChars = Math.max(...lines.map((l) => l.length), 1);
    const maxLenScale = maxLengthPx / (longestChars * avgCharFactor);
    const tierCap =
      tier === 'thin' ? baseFontSizePx * 0.72 : tier === 'standard' ? baseFontSizePx * 0.86 : baseFontSizePx * 0.92;
    const fontSizePx = Math.max(5.8, Math.min(tierCap, maxLenScale));
    return { lines, fontSizePx };
  }

  // 'fit' (default): dynamically scale down on a single crisp line so the entire title fits
  const estimatedWidthAtBase = display.length * baseFontSizePx * avgCharFactor;
  const scale = estimatedWidthAtBase > maxLengthPx ? maxLengthPx / estimatedWidthAtBase : 1;
  const fontSizePx = Math.max(5.8, baseFontSizePx * scale);
  return { lines: [display], fontSizePx };
}
