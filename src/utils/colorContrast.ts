function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * WCAG luminance contrast guard for spine and back-cover text.
 * Toggles between warm off-white (#F9F6F0) and deep charcoal (#1C1917).
 */
export function getSpineInkColor(bgHex: string): '#F9F6F0' | '#1C1917' {
  const lum = getRelativeLuminance(bgHex);
  const contrastWithWhite = (1.0 + 0.05) / (lum + 0.05);
  const contrastWithCharcoal = (lum + 0.05) / (0.011 + 0.05);
  return contrastWithWhite >= contrastWithCharcoal ? '#F9F6F0' : '#1C1917';
}

export function mixHex(hexA: string, hexB: string, weight = 0.5): string {
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  const r = Math.round(r1 * (1 - weight) + r2 * weight);
  const g = Math.round(g1 * (1 - weight) + g2 * weight);
  const b = Math.round(b1 * (1 - weight) + b2 * weight);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
