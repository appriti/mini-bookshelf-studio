export type SheetMode = 'avery-94237' | 'letter-10up' | '4x6';

export type PrintQuality = 'normal' | 'best';

export type LabelFinish = 'plain' | 'matte' | 'glossy';

export type WrapBleedMm = 0 | 0.75 | 1.5;

export interface SheetConfig {
  mode: SheetMode;
  label: string;
  shortLabel: string;
  plainLabel: string;
  shortPlainLabel: string;
  skuTag: string;
  description: string;
  cols: number;
  rows: number;
  capacity: number;
  bleedMm: number;
}

export interface LetterSlotGrid {
  mode: 'avery-94237' | 'letter-10up';
  usedSlots: number[];
  totalSlots: number;
}

export interface PrintJob {
  jobId: string;
  status: 'sent';
  mode: SheetMode;
  bookIds: string[];
  createdAt: string;
}
