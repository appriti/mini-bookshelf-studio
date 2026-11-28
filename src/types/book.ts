export type ThicknessTier = 'thin' | 'standard' | 'brick';

export type SpineStyle = 'classic-serif' | 'modern-bold' | 'minimalist-clean';

export type SpineLayout = 'normal' | 'fit' | 'stacked';

export type BookStatus = 'queued' | 'printed' | 'shelved';

export type CoverPattern =
  | 'botanical'
  | 'celestial'
  | 'editorial'
  | 'arch'
  | 'waves'
  | 'emblem';

export type CoverMode = 'publisher' | 'custom' | 'studio';

export type BackCoverStyle = 'quote' | 'bookplate' | 'minimal';

export interface BookQuote {
  id: string;
  text: string;
  createdAt: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  pageCount: number;
  thicknessTier: ThicknessTier;
  spineStyle: SpineStyle;
  spineLayout?: SpineLayout;
  spineColor: string;
  paletteSwatches: [string, string, string, string];
  coverAccent: string;
  coverPattern: CoverPattern;
  coverMode?: CoverMode;
  publisherCoverUrl?: string;
  customCoverUrl?: string;
  status: BookStatus;
  rating: number;
  finishDate: string; // YYYY-MM-DD
  finishYear: number;
  isKindleUnlimited: boolean;
  genre: string;
  isbn: string;
  goodreadsUrl: string;
  goodreadsReview: string;
  quotes: BookQuote[];
  shelfLocation: string;
  nfcTagId?: string;
  printedAt?: string;
  shelfOrder: number;
  backCoverStyle?: BackCoverStyle | null;
  backCoverText?: string | null;
}

export interface BookSearchResult {
  tempId: string;
  title: string;
  author: string;
  pageCount: number;
  genre: string;
  isbn: string;
  coverPattern: CoverPattern;
  paletteSwatches: [string, string, string, string];
  coverAccent: string;
  coverUrl?: string;
  goodreadsUrl: string;
}

export interface BookDraft {
  title: string;
  author: string;
  pageCount: number;
  genre: string;
  isbn: string;
  isKindleUnlimited: boolean;
  coverPattern: CoverPattern;
  paletteSwatches: [string, string, string, string];
  coverAccent: string;
  coverUrl?: string;
  goodreadsUrl: string;
  goodreadsReview?: string;
  rating?: number;
  finishDate?: string;
}
