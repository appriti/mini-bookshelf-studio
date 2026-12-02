import type { BookDraft, BookSearchResult } from './book';
import type { LabelFinish, PrintQuality, SheetMode } from './print';
import type { BambuPrinterId, BambuPrinterState } from './workshop';

export interface BookIntakeAdapter {
  searchBooks(query: string): Promise<BookSearchResult[]>;
  importGoodreadsCsv(file: File): Promise<{ added: number; updated: number; skipped: number }>;
  ingestSharedPayload(payload: { title?: string; text?: string; url?: string }): Promise<BookDraft>;
}

export interface InkjetPrintResult {
  jobId: string;
  status: 'sent' | 'manual-required';
  dispatchMode?: string;
  needsBrowserPrint?: boolean;
  pendingCommit?: boolean;
  usedSlots?: number[];
  printedBookIds?: string[];
  pendingBookIds?: string[];
  message?: string;
}

export interface StickerPrintAdapter {
  getLetterUsedSlots(): Promise<number[]>;
  setLetterUsedSlots?(slots: number[]): Promise<void>;
  resetLetterSheet(): Promise<void>;
  generateWrapPdf(bookIds: string[], mode: SheetMode): Promise<Blob>;
  sendToInkjet(
    bookIds: string[],
    mode: SheetMode,
    options?: { printQuality?: PrintQuality; labelFinish?: LabelFinish }
  ): Promise<InkjetPrintResult>;
  confirmPrintedSheet?: (
    bookIds: string[],
    mode: SheetMode,
    jobId?: string
  ) => Promise<{ usedSlots: number[]; committedBookIds: string[]; sheetAutoReset?: boolean }>;
}

export interface BambuPrinterAdapter {
  getPrinters(refresh?: boolean): Promise<BambuPrinterState[]>;
  startRestockPlate(
    printerId: BambuPrinterId,
    plateId: string,
    plateClearConfirmed: boolean,
    options?: {
      amsTrayIndex?: number;
      uploadedPlateId?: string;
    }
  ): Promise<{ jobId: string }>;
}

export interface NfcTagAdapter {
  resolveTag(tagId: string): Promise<{ status: 'unclaimed' } | { status: 'claimed'; bookId: string }>;
  claimTag(tagId: string, bookId: string): Promise<void>;
}
