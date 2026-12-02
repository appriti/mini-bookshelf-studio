import type { InkjetPrintResult, StickerPrintAdapter } from '../../types/adapters';
import type { Book } from '../../types/book';
import type { LabelFinish, PrintQuality, SheetMode } from '../../types/print';
import { BLANK_HEIGHT_MM, TIER_DIMENSIONS, TOTAL_WRAP_MM } from '../../utils/bookGeometry';
import { getSpineInkColor } from '../../utils/colorContrast';

let mockUsedSlots: number[] = [0, 1];

export function buildWrapSheetSvgMarkup(books: Book[], mode: SheetMode): string {
  const is4x6 = mode === '4x6';
  const sheetW = is4x6 ? 101.6 : 215.9;
  const sheetH = is4x6 ? 152.4 : 279.4;
  const cols = is4x6 ? 1 : 2;
  const rows = mode === 'letter-10up' ? 5 : is4x6 ? 2 : 4;

  const xMargin = is4x6 ? 12.7 : 18.0;
  const yMargin = is4x6 ? 16.0 : 18.0;
  const colGap = is4x6 ? 0 : 12.0;
  const rowGap = is4x6 ? 18.0 : 8.5;

  const wraps = books.slice(0, cols * rows).map((book, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = xMargin + col * (TOTAL_WRAP_MM + colGap);
    const y = yMargin + row * (BLANK_HEIGHT_MM + rowGap);
    const spec = TIER_DIMENSIONS[book.thicknessTier];
    const ink = getSpineInkColor(book.spineColor);

    const backW = spec.coverMm;
    const spineW = spec.spineMm;
    const frontW = spec.coverMm;
    const spineX = x + backW;
    const frontX = spineX + spineW;

    return `
      <g>
        <rect x="${x - 1.5}" y="${y - 1.5}" width="${TOTAL_WRAP_MM + 3}" height="${BLANK_HEIGHT_MM + 3}" fill="${book.spineColor}" fill-opacity="0.12" stroke="#B85D3B" stroke-width="0.25" stroke-dasharray="1.2 1.2"/>
        <rect x="${x}" y="${y}" width="${backW}" height="${BLANK_HEIGHT_MM}" fill="${book.spineColor}"/>
        <rect x="${spineX}" y="${y}" width="${spineW}" height="${BLANK_HEIGHT_MM}" fill="${book.spineColor}"/>
        <rect x="${frontX}" y="${y}" width="${frontW}" height="${BLANK_HEIGHT_MM}" fill="${book.paletteSwatches[0]}"/>
        <line x1="${spineX}" y1="${y}" x2="${spineX}" y2="${y + BLANK_HEIGHT_MM}" stroke="${ink}" stroke-opacity="0.14" stroke-width="0.2"/>
        <line x1="${frontX}" y1="${y}" x2="${frontX}" y2="${y + BLANK_HEIGHT_MM}" stroke="${ink}" stroke-opacity="0.14" stroke-width="0.2"/>
        <text x="${spineX + spineW / 2}" y="${y + BLANK_HEIGHT_MM / 2}" fill="${ink}" font-family="Georgia, serif" font-size="3.1" text-anchor="middle" transform="rotate(-90 ${spineX + spineW / 2} ${y + BLANK_HEIGHT_MM / 2})">${book.title.replace(/&/g, '&amp;')}</text>
        <text x="${frontX + frontW / 2}" y="${y + 18}" fill="${getSpineInkColor(book.paletteSwatches[0])}" font-family="Georgia, serif" font-size="3.8" font-weight="bold" text-anchor="middle">${book.title.slice(0, 18).replace(/&/g, '&amp;')}</text>
        <text x="${frontX + frontW / 2}" y="${y + 42}" fill="${getSpineInkColor(book.paletteSwatches[0])}" font-family="sans-serif" font-size="2.3" text-anchor="middle">${book.author.replace(/&/g, '&amp;')}</text>
      </g>
    `;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${sheetW}mm" height="${sheetH}mm" viewBox="0 0 ${sheetW} ${sheetH}">
  <rect width="${sheetW}" height="${sheetH}" fill="#FFFDF9"/>
  <text x="12" y="10" font-family="monospace" font-size="3.2" fill="#6B6259">EX LIBRIS STUDIO • 100% ACTUAL SCALE • ${mode.toUpperCase()}</text>
  ${wraps.join('\n')}
</svg>`;
}

export const mockPrintAdapter: StickerPrintAdapter = {
  async getLetterUsedSlots(): Promise<number[]> {
    return [...mockUsedSlots];
  },

  async setLetterUsedSlots(slots: number[]): Promise<void> {
    mockUsedSlots = [...new Set(slots)].sort((a, b) => a - b);
  },

  async resetLetterSheet(): Promise<void> {
    mockUsedSlots = [];
  },

  async generateWrapPdf(bookIds: string[], mode: SheetMode): Promise<Blob> {
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="215.9mm" height="279.4mm" viewBox="0 0 215.9 279.4">
  <rect width="215.9" height="279.4" fill="#FFFDF9"/>
  <text x="16" y="18" font-family="monospace" font-size="4" fill="#241F1C">Ex Libris — Locked 100% Scale Sheet (${mode}) • ${bookIds.length} book(s)</text>
</svg>`;
    return new Blob([svg], { type: 'image/svg+xml' });
  },

  async sendToInkjet(
    bookIds: string[],
    _mode: SheetMode,
    _options?: { printQuality?: PrintQuality; labelFinish?: LabelFinish }
  ): Promise<InkjetPrintResult> {
    await new Promise((r) => setTimeout(r, 260));
    return {
      jobId: `inkjet-${Date.now().toString().slice(-5)}`,
      status: 'sent',
      dispatchMode: 'simulated',
      pendingCommit: true,
      pendingBookIds: bookIds,
    };
  },

  async confirmPrintedSheet(bookIds: string[], mode: SheetMode) {
    let sheetAutoReset = false;
    if (mode !== '4x6') {
      const cap = mode === 'letter-10up' ? 10 : 8;
      let remaining = bookIds.length;
      for (let slot = 0; slot < cap && remaining > 0; slot += 1) {
        if (!mockUsedSlots.includes(slot)) {
          mockUsedSlots.push(slot);
          remaining -= 1;
        }
      }
      const activeUsedCount = new Set(
        mockUsedSlots.filter((slot) => slot >= 0 && slot < cap)
      ).size;
      if (activeUsedCount >= cap) {
        mockUsedSlots = [];
        sheetAutoReset = true;
      }
    }
    return {
      usedSlots: [...mockUsedSlots],
      committedBookIds: bookIds,
      sheetAutoReset,
    };
  },
};
