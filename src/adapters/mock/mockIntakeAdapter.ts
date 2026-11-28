import type { BookIntakeAdapter } from '../../types/adapters';
import type { Book, BookDraft, BookSearchResult, CoverPattern } from '../../types/book';

const CATALOG_RESULTS: BookSearchResult[] = [
  {
    tempId: 'cat-1',
    title: 'Assistant to the Villain',
    author: 'Hannah Nicole Maehrer',
    pageCount: 352,
    genre: 'Romantasy',
    isbn: '9781649374172',
    coverPattern: 'emblem',
    paletteSwatches: ['#3B4E44', '#B85D3B', '#E9D6B5', '#212C26'],
    coverAccent: '#F4E6CC',
    goodreadsUrl: 'https://www.goodreads.com/book/show/123257687-assistant-to-the-villain',
  },
  {
    tempId: 'cat-2',
    title: 'Bride',
    author: 'Ali Hazelwood',
    pageCount: 416,
    genre: 'Paranormal Romance',
    isbn: '9780593550403',
    coverPattern: 'celestial',
    paletteSwatches: ['#2F2536', '#8F4F5A', '#EAD5CA', '#594266'],
    coverAccent: '#F5E4DA',
    goodreadsUrl: 'https://www.goodreads.com/book/show/181344829-bride',
  },
  {
    tempId: 'cat-3',
    title: 'Funny Story',
    author: 'Emily Henry',
    pageCount: 400,
    genre: 'Romance',
    isbn: '9780593441282',
    coverPattern: 'waves',
    paletteSwatches: ['#3B6770', '#E0875E', '#F7EAD7', '#5E8A7D'],
    coverAccent: '#FFF5E6',
    goodreadsUrl: 'https://www.goodreads.com/book/show/194802722-funny-story',
  },
  {
    tempId: 'cat-4',
    title: 'The God of the Woods',
    author: 'Liz Moore',
    pageCount: 496,
    genre: 'Mystery Thriller',
    isbn: '9780593418918',
    coverPattern: 'botanical',
    paletteSwatches: ['#2A3C31', '#677C5E', '#E3D4B4', '#8A5236'],
    coverAccent: '#EFE2C6',
    goodreadsUrl: 'https://www.goodreads.com/book/show/199798179-the-god-of-the-woods',
  },
  {
    tempId: 'cat-5',
    title: 'A Court of Thorns and Roses',
    author: 'Sarah J. Maas',
    pageCount: 432,
    genre: 'Fantasy',
    isbn: '9781635575569',
    coverPattern: 'botanical',
    paletteSwatches: ['#9A3E36', '#D18258', '#F2DFCA', '#2D2120'],
    coverAccent: '#F7E7D5',
    goodreadsUrl: 'https://www.goodreads.com/book/show/50659467-a-court-of-thorns-and-roses',
  },
  {
    tempId: 'cat-6',
    title: 'The Secret History',
    author: 'Donna Tartt',
    pageCount: 559,
    genre: 'Dark Academia',
    isbn: '9781400031702',
    coverPattern: 'arch',
    paletteSwatches: ['#EAE1CF', '#3B342E', '#9C4D3B', '#B8A994'],
    coverAccent: '#2C2520',
    goodreadsUrl: 'https://www.goodreads.com/book/show/29044.The_Secret_History',
  },
  {
    tempId: 'cat-7',
    title: 'Small Things Like These',
    author: 'Claire Keegan',
    pageCount: 128,
    genre: 'Literary Fiction',
    isbn: '9780802158741',
    coverPattern: 'editorial',
    paletteSwatches: ['#354454', '#7C93A6', '#EFE7D8', '#B66E4C'],
    coverAccent: '#F5EDE0',
    goodreadsUrl: 'https://www.goodreads.com/book/show/58662236-small-things-like-these',
  },
  {
    tempId: 'cat-8',
    title: 'The Seven Husbands of Evelyn Hugo',
    author: 'Taylor Jenkins Reid',
    pageCount: 389,
    genre: 'Historical Fiction',
    isbn: '9781501161933',
    coverPattern: 'emblem',
    paletteSwatches: ['#335E52', '#C69D58', '#F6EBD8', '#1F3A32'],
    coverAccent: '#F5E4C2',
    goodreadsUrl: 'https://www.goodreads.com/book/show/32620332-the-seven-husbands-of-evelyn-hugo',
  },
];

export const SAMPLE_GOODREADS_CSV = `Book Id,Title,Author,ISBN13,My Rating,Number of Pages,Date Read,Exclusive Shelf,My Review
50202953,"Piranesi","Susanna Clarke","9781635575637",5,245,2026/10/18,read,"Pure quiet magic."
194802722,"Funny Story","Emily Henry","9780593441282",4.5,400,2026/11/24,read,"Warm, witty, and impossible not to smile through."
199798179,"The God of the Woods","Liz Moore","9780593418918",5,496,2026/11/12,read,"Atmospheric summer camp mystery with unforgettable pacing."
123257687,"Assistant to the Villain","Hannah Nicole Maehrer","9781649374172",4,352,2026/11/04,read,"Cozy grumpy-sunshine office fantasy—read via Kindle Unlimited."
`;

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let current = '';
  let row: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(current.trim());
      current = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(current.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.length > 0 || row.length > 0) {
    row.push(current.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

export interface CsvImportPreview {
  added: number;
  updated: number;
  skipped: number;
  newDrafts: BookDraft[];
  duplicateTitles: string[];
}

export function parseGoodreadsCsvPreview(
  csvText: string,
  existingBooks: Book[]
): CsvImportPreview {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return { added: 0, updated: 0, skipped: 0, newDrafts: [], duplicateTitles: [] };
  }

  const header = rows[0].map((h) => h.toLowerCase());
  const idx = (name: string) => header.findIndex((h) => h.includes(name));
  const titleIdx = idx('title');
  const authorIdx = idx('author');
  const isbnIdx = idx('isbn13') !== -1 ? idx('isbn13') : idx('isbn');
  const ratingIdx = idx('my rating');
  const pagesIdx = idx('number of pages');
  const dateReadIdx = idx('date read');
  const shelfIdx = idx('exclusive shelf');
  const reviewIdx = idx('my review');

  const newDrafts: BookDraft[] = [];
  const duplicateTitles: string[] = [];
  let updated = 0;

  const patterns: CoverPattern[] = ['botanical', 'celestial', 'editorial', 'arch', 'waves', 'emblem'];
  const palettes: [string, string, string, string][] = [
    ['#2E4A44', '#B85D3B', '#EFE2C9', '#5E7261'],
    ['#36495E', '#D8834B', '#F0E4D0', '#1E2833'],
    ['#6F423B', '#C98A5B', '#F5E7CE', '#2D211F'],
  ];

  rows.slice(1).forEach((cells, rowOffset) => {
    const title = titleIdx >= 0 ? cells[titleIdx] : '';
    const author = authorIdx >= 0 ? cells[authorIdx] : '';
    if (!title) return;

    const shelf = shelfIdx >= 0 ? (cells[shelfIdx] || '').toLowerCase() : 'read';
    if (shelf && shelf !== 'read') return;

    const cleanIsbn = (isbnIdx >= 0 ? cells[isbnIdx] : '').replace(/[^0-9Xx]/g, '');
    const normKey = `${title.toLowerCase().trim()}::${author.toLowerCase().trim()}`;

    const existing = existingBooks.find(
      (b) =>
        (cleanIsbn && b.isbn === cleanIsbn) ||
        `${b.title.toLowerCase().trim()}::${b.author.toLowerCase().trim()}` === normKey
    );

    if (existing) {
      duplicateTitles.push(title);
      if (reviewIdx >= 0 && cells[reviewIdx] && !existing.goodreadsReview) {
        updated += 1;
      }
      return;
    }

    const palette = palettes[rowOffset % palettes.length];
    const pageCount = Math.max(120, parseInt(pagesIdx >= 0 ? cells[pagesIdx] : '320', 10) || 320);
    const rawRating = parseFloat(ratingIdx >= 0 ? cells[ratingIdx] : '4.5');
    const rawDate = (dateReadIdx >= 0 ? cells[dateReadIdx] : '2026-11-20').replace(/\//g, '-');
    const review = reviewIdx >= 0 ? cells[reviewIdx] : '';
    const isKu = review.toLowerCase().includes('kindle unlimited') || review.toLowerCase().includes('ku');

    newDrafts.push({
      title,
      author: author || 'Unknown Author',
      pageCount,
      genre: 'Imported',
      isbn: cleanIsbn || `97800000${100 + rowOffset}`,
      isKindleUnlimited: isKu,
      coverPattern: patterns[rowOffset % patterns.length],
      paletteSwatches: palette,
      coverAccent: palette[2],
      goodreadsUrl: `https://www.goodreads.com/search?q=${encodeURIComponent(title)}`,
      goodreadsReview: review,
      rating: Number.isFinite(rawRating) && rawRating > 0 ? rawRating : 4.5,
      finishDate: rawDate || '2026-11-20',
    });
  });

  return {
    added: newDrafts.length,
    updated,
    skipped: duplicateTitles.length - updated,
    newDrafts,
    duplicateTitles,
  };
}

export const mockIntakeAdapter: BookIntakeAdapter = {
  async searchBooks(query: string): Promise<BookSearchResult[]> {
    await new Promise((r) => setTimeout(r, 140));
    const q = query.trim().toLowerCase();
    if (!q) return CATALOG_RESULTS.slice(0, 6);

    const matches = CATALOG_RESULTS.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.includes(q) ||
        b.genre.toLowerCase().includes(q)
    );

    if (matches.length > 0) return matches;

    return [
      {
        tempId: `custom-${Date.now()}`,
        title: query.trim(),
        author: 'Added by Hand',
        pageCount: 328,
        genre: 'Fiction',
        isbn: '9781000000001',
        coverPattern: 'editorial',
        paletteSwatches: ['#4B5E54', '#B85D3B', '#EFE3CE', '#29322D'],
        coverAccent: '#F6EBD8',
        goodreadsUrl: `https://www.goodreads.com/search?q=${encodeURIComponent(query.trim())}`,
      },
    ];
  },

  async importGoodreadsCsv(file: File) {
    const text = await file.text();
    const preview = parseGoodreadsCsvPreview(text, []);
    return {
      added: preview.added,
      updated: preview.updated,
      skipped: preview.skipped,
    };
  },

  async ingestSharedPayload(payload) {
    const rawTitle = payload.title || payload.text || 'Funny Story';
    const cleanTitle = rawTitle
      .replace(/^Just finished reading\s+/i, '')
      .replace(/\s+on Kindle.*$/i, '')
      .trim();

    const matched =
      CATALOG_RESULTS.find((b) =>
        cleanTitle.toLowerCase().includes(b.title.toLowerCase())
      ) || CATALOG_RESULTS[2];

    const isKu =
      (payload.text || '').toLowerCase().includes('kindle unlimited') ||
      (payload.url || '').toLowerCase().includes('kindle');

    return {
      title: matched.title,
      author: matched.author,
      pageCount: matched.pageCount,
      genre: matched.genre,
      isbn: matched.isbn,
      isKindleUnlimited: isKu,
      coverPattern: matched.coverPattern,
      paletteSwatches: matched.paletteSwatches,
      coverAccent: matched.coverAccent,
      goodreadsUrl: payload.url || matched.goodreadsUrl,
      rating: 4.5,
      finishDate: '2026-11-27',
    };
  },
};
