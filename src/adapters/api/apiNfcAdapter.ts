import type { NfcTagAdapter } from '../../types/adapters';
import { mockNfcAdapter } from '../mock/mockNfcAdapter';
import { apiRequest } from './apiClient';

export const apiNfcAdapter: NfcTagAdapter = {
  async resolveTag(tagId: string) {
    try {
      return await apiRequest<{ status: 'unclaimed' } | { status: 'claimed'; bookId: string }>(
        `/api/nfc/${encodeURIComponent(tagId)}`
      );
    } catch {
      return mockNfcAdapter.resolveTag(tagId);
    }
  },

  async claimTag(tagId: string, bookId: string) {
    try {
      await apiRequest(`/api/nfc/${encodeURIComponent(tagId)}/claim`, {
        method: 'POST',
        body: JSON.stringify({ bookId }),
      });
    } catch {
      await mockNfcAdapter.claimTag(tagId, bookId);
    }
  },
};
