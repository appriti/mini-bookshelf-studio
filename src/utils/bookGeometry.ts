import type { ThicknessTier } from '../types/book';
import type { SheetConfig, SheetMode } from '../types/print';
import type { BookSizeMode } from '../types/workshop';

export const BLANK_HEIGHT_MM = 50.8;
export const TOTAL_WRAP_MM = 76.2;
export const BLEED_MM = 1.5;

export function getEffectiveTier(tier: ThicknessTier, mode: BookSizeMode): ThicknessTier {
  return mode === 'standard-only' ? 'standard' : tier;
}

export interface TierSpec {
  tier: ThicknessTier;
  label: string;
  pageRange: string;
  spineMm: number;
  coverMm: number;
  heightMm: number;
  spinePx: number;
}

export const TIER_DIMENSIONS: Record<ThicknessTier, TierSpec> = {
  thin: {
    tier: 'thin',
    label: 'Thin',
    pageRange: 'Under 250 pp',
    spineMm: 8.3,
    coverMm: 33.95,
    heightMm: 50.8,
    spinePx: 30,
  },
  standard: {
    tier: 'standard',
    label: 'Standard',
    pageRange: '250–450 pp',
    spineMm: 12.4,
    coverMm: 31.9,
    heightMm: 50.8,
    spinePx: 42,
  },
  brick: {
    tier: 'brick',
    label: 'Brick',
    pageRange: '450+ pp',
    spineMm: 16.5,
    coverMm: 29.85,
    heightMm: 50.8,
    spinePx: 54,
  },
};

export const PLAIN_TIER_LABELS: Record<ThicknessTier, string> = {
  thin: 'Thin',
  standard: 'Regular',
  brick: 'Thick',
};

export function inferThicknessTier(pageCount: number): ThicknessTier {
  if (pageCount < 250) return 'thin';
  if (pageCount <= 450) return 'standard';
  return 'brick';
}

export function formatPlainJarTally(
  books: Array<{ thicknessTier: ThicknessTier }>,
  bookSizeMode: BookSizeMode
): string {
  if (books.length === 0) return '';
  if (bookSizeMode === 'standard-only') {
    return `${books.length} Regular (same size)`;
  }
  const counts: Record<ThicknessTier, number> = { thin: 0, standard: 0, brick: 0 };
  for (const b of books) {
    counts[getEffectiveTier(b.thicknessTier, bookSizeMode)] += 1;
  }
  const parts: string[] = [];
  if (counts.standard) parts.push(`${counts.standard} Regular`);
  if (counts.thin) parts.push(`${counts.thin} Thin`);
  if (counts.brick) parts.push(`${counts.brick} Thick`);
  return parts.join(' • ');
}

export const SHEET_CONFIGS: Record<SheetMode, SheetConfig> = {
  'avery-94237': {
    mode: 'avery-94237',
    label: 'Avery 94237 (2×4)',
    shortLabel: 'Avery 2×4',
    plainLabel: '8-Sticker Sheet',
    shortPlainLabel: '8-Sticker',
    skuTag: 'Avery 94237',
    description: '8 pre-cut 2" × 3" matte stickers • Zero cutting',
    cols: 2,
    rows: 4,
    capacity: 8,
    bleedMm: 1.5,
  },
  'letter-10up': {
    mode: 'letter-10up',
    label: 'PLS504 / OL996 (2×5)',
    shortLabel: 'PLS504 2×5',
    plainLabel: '10-Sticker Sheet',
    shortPlainLabel: '10-Sticker',
    skuTag: 'OL996 · PLS504',
    description: '10 pre-cut 3" × 2" stickers • Zero cutting',
    cols: 2,
    rows: 5,
    capacity: 10,
    bleedMm: 0,
  },
  '4x6': {
    mode: '4x6',
    label: '4" × 6" Sticker Card',
    shortLabel: '4×6 Card',
    plainLabel: '4×6 Card (Cut in Half)',
    shortPlainLabel: '4×6 Card',
    skuTag: '4" × 6" Sticker Card',
    description: '1–2 covers per card • One straight center cut',
    cols: 1,
    rows: 2,
    capacity: 2,
    bleedMm: 0,
  },
};
