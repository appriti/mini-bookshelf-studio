import type { BookIntakeAdapter } from '../../types/adapters';
import type { BookDraft, BookSearchResult } from '../../types/book';
import { mockIntakeAdapter, type CsvImportPreview } from '../mock/mockIntakeAdapter';
import { apiRequest } from './apiClient';

export const apiIntakeAdapter: BookIntakeAdapter = {
  async searchBooks(query: string): Promise<BookSearchResult[]> {
    try {
      return await apiRequest<BookSearchResult[]>(
        `/api/intake/search?q=${encodeURIComponent(query)}`
      );
    } catch {
      return mockIntakeAdapter.searchBooks(query);
    }
  },

  async importGoodreadsCsv(file: File) {
    try {
      const form = new FormData();
      form.append('file', file);
      const preview = await apiRequest<CsvImportPreview>('/api/intake/goodreads-csv/preview', {
        method: 'POST',
        body: form,
      });
      return {
        added: preview.added,
        updated: preview.updated,
        skipped: preview.skipped,
      };
    } catch {
      return mockIntakeAdapter.importGoodreadsCsv(file);
    }
  },

  async ingestSharedPayload(payload) {
    try {
      return await apiRequest<BookDraft>('/api/intake/share', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch {
      return mockIntakeAdapter.ingestSharedPayload(payload);
    }
  },
};

export async function previewGoodreadsCsvText(csvText: string): Promise<CsvImportPreview | null> {
  try {
    return await apiRequest<CsvImportPreview>('/api/intake/goodreads-csv/preview', {
      method: 'POST',
      body: JSON.stringify({ csvText }),
    });
  } catch {
    return null;
  }
}
