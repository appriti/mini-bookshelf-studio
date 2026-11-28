import type { BackCoverStyle, Book } from '../types/book';

export const BACK_COVER_STYLE_LABELS: Record<BackCoverStyle, string> = {
  quote: 'Quote',
  bookplate: 'Bookplate',
  minimal: 'Minimal',
};

const HIDDEN_GENRES = new Set(['', 'imported', 'unknown', 'none', 'n/a']);

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function cleanBackGenre(genre?: string): string {
  const cleaned = (genre ?? '').trim();
  if (HIDDEN_GENRES.has(cleaned.toLowerCase())) {
    return '';
  }
  return cleaned;
}

export function formatFinishMonthYear(finishDate?: string, finishYear?: number): string {
  const raw = (finishDate ?? '').trim();
  const match = raw.match(/^(\d{4})-(\d{2})/);
  if (match) {
    const yr = match[1];
    const moIdx = parseInt(match[2], 10) - 1;
    if (moIdx >= 0 && moIdx < 12) {
      return `${MONTHS[moIdx]} ${yr}`;
    }
  }
  return String(finishYear || 2026);
}

export function generateBarcodeBars(seed: string): Array<{ x: number; w: number }> {
  const input = seed || 'ex-libris';
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const barCount = 16;
  const totalUnits = 48;
  const slot = totalUnits / barCount;
  const bars: Array<{ x: number; w: number }> = [];

  for (let idx = 0; idx < barCount; idx += 1) {
    let w: number;
    if (idx === 0 || idx === 1 || idx === barCount - 2 || idx === barCount - 1) {
      w = slot * 0.56;
    } else {
      hash ^= (idx + 17) * 2654435761;
      hash = Math.imul(hash, 16777619);
      const step = Math.abs(hash) % 4;
      w = slot * (0.28 + step * 0.14);
    }
    bars.push({ x: Number((idx * slot).toFixed(2)), w: Number(w.toFixed(2)) });
  }
  return bars;
}

export interface ResolvedBackCover {
  requestedStyle: BackCoverStyle;
  resolvedStyle: BackCoverStyle;
  text: string;
  source: 'custom' | 'quote' | 'review' | 'none';
  usedBookplateFallback: boolean;
  genreLabel: string;
  finishLabel: string;
}

export function resolveBackCover(
  book: Book,
  defaultStyle: BackCoverStyle = 'quote'
): ResolvedBackCover {
  const requestedStyle: BackCoverStyle = book.backCoverStyle || defaultStyle || 'quote';
  const customText = (book.backCoverText ?? '').trim();
  const firstQuote = (book.quotes?.find((q) => q.text.trim())?.text ?? '').trim();
  const review = (book.goodreadsReview ?? '').trim();

  let text = '';
  let source: ResolvedBackCover['source'] = 'none';

  if (customText) {
    text = customText;
    source = 'custom';
  } else if (firstQuote) {
    text = firstQuote;
    source = 'quote';
  } else if (review) {
    text = review;
    source = 'review';
  }

  let resolvedStyle: BackCoverStyle = requestedStyle;
  let usedBookplateFallback = false;
  if (requestedStyle === 'quote' && !text) {
    resolvedStyle = 'bookplate';
    usedBookplateFallback = true;
  }

  return {
    requestedStyle,
    resolvedStyle,
    text,
    source,
    usedBookplateFallback,
    genreLabel: cleanBackGenre(book.genre),
    finishLabel: formatFinishMonthYear(book.finishDate, book.finishYear),
  };
}
