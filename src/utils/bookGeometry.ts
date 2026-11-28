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

export function inferThicknessTier(pageCount: number): ThicknessTier {
  if (pageCount < 250) return 'thin';
  if (pageCount <= 450) return 'standard';
  return 'brick';
}

export const SHEET_CONFIGS: Record<SheetMode, SheetConfig> = {
  'avery-94237': {
    mode: 'avery-94237',
    label: 'Avery 94237 (2×4)',
    shortLabel: 'Avery 2×4',
    description: '8 pre-cut 2" × 3" matte labels • Zero cutting',
    cols: 2,
    rows: 4,
    capacity: 8,
    bleedMm: 1.5,
  },
  'letter-10up': {
    mode: 'letter-10up',
    label: 'PLS504 / OL996 (2×5)',
    shortLabel: 'PLS504 2×5',
    description: '10 pre-cut 3" × 2" labels • PLS504 / OL996',
    cols: 2,
    rows: 5,
    capacity: 10,
    bleedMm: 0,
  },
  '4x6': {
    mode: '4x6',
    label: '4" × 6" Sticker Card',
    shortLabel: '4×6 Card',
    description: '1–2 books per card • One straight center cut',
    cols: 1,
    rows: 2,
    capacity: 2,
    bleedMm: 0,
  },
};
