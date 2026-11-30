import type { InkjetPrintResult, StickerPrintAdapter } from '../../types/adapters';
import type { LabelFinish, PrintQuality, SheetMode } from '../../types/print';
import { mockPrintAdapter } from '../mock/mockPrintAdapter';
import { apiRequest } from './apiClient';

export const apiPrintAdapter: StickerPrintAdapter = {
  async getLetterUsedSlots(): Promise<number[]> {
    try {
      const res = await apiRequest<{ usedSlots: number[] }>('/api/print/slots');
      return res.usedSlots;
    } catch {
      return mockPrintAdapter.getLetterUsedSlots();
    }
  },

  async resetLetterSheet(): Promise<void> {
    try {
      await apiRequest('/api/print/slots/reset', { method: 'POST' });
    } catch {
      await mockPrintAdapter.resetLetterSheet();
    }
  },

  async generateWrapPdf(bookIds: string[], mode: SheetMode): Promise<Blob> {
    const resp = await fetch('/api/print/pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookIds, mode }),
    });
    if (!resp.ok) {
      throw new Error(`Could not generate wrap PDF (${resp.status})`);
    }
    return await resp.blob();
  },

  async sendToInkjet(
    bookIds: string[],
    mode: SheetMode,
    options?: { printQuality?: PrintQuality; labelFinish?: LabelFinish }
  ): Promise<InkjetPrintResult> {
    // Propagate real backend failures instead of silently falling back to mock success
    return await apiRequest<InkjetPrintResult>('/api/print/inkjet', {
      method: 'POST',
      body: JSON.stringify({
        bookIds,
        mode,
        commitImmediately: false,
        printQuality: options?.printQuality,
        labelFinish: options?.labelFinish,
      }),
    });
  },

  async confirmPrintedSheet(bookIds: string[], mode: SheetMode, jobId?: string) {
    return await apiRequest<{ usedSlots: number[]; committedBookIds: string[] }>(
      '/api/print/confirm',
      {
        method: 'POST',
        body: JSON.stringify({ bookIds, mode, jobId }),
      }
    );
  },
};
