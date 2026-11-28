import type { NfcTagAdapter } from '../../types/adapters';
import { SEED_BOOKS } from './seedBooks';

const initialBindings: Record<string, string> = {};
for (const book of SEED_BOOKS) {
  if (book.nfcTagId) {
    initialBindings[book.nfcTagId] = book.id;
  }
}

export const INITIAL_NFC_BINDINGS: Record<string, string> = initialBindings;

export const mockNfcAdapter: NfcTagAdapter = {
  async resolveTag(tagId: string) {
    const clean = tagId.replace(/^#/, '');
    const bookId = initialBindings[clean];
    if (bookId) {
      return { status: 'claimed', bookId };
    }
    return { status: 'unclaimed' };
  },

  async claimTag(tagId: string, bookId: string) {
    const clean = tagId.replace(/^#/, '');
    initialBindings[clean] = bookId;
  },
};
