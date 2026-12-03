export interface NfcCraftLogEntry {
  tagId: string;
  bookId: string;
  bookTitle: string;
  writtenAt: number;
  verified?: boolean;
  autoReturned?: boolean;
}

export interface NfcCraftPendingWrite {
  tagId: string;
  bookId: string;
  bookTitle: string;
  startedAt: number;
}

export interface NfcCraftSession {
  active: boolean;
  updatedAt: number;
  pendingWrite?: NfcCraftPendingWrite;
  recentWrites: NfcCraftLogEntry[];
}

export interface PostWriteBounceMatch {
  shouldReturn: boolean;
  bookId: string;
  bookTitle: string;
  needsClaim: boolean;
}

export const NFC_CRAFT_SESSION_STORAGE_KEY = 'exlibris_nfc_craft_session_v1';
export const NFC_CRAFT_SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_RECENT_WRITES = 12;

export function normalizeCraftTagId(tagId: string): string {
  return tagId.replace(/^#/, '').trim();
}

function writeSession(session: NfcCraftSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NFC_CRAFT_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota or private-mode access errors
  }
}

function emptySession(active = false): NfcCraftSession {
  return {
    active,
    updatedAt: Date.now(),
    recentWrites: [],
  };
}

export function readNfcCraftSession(): NfcCraftSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(NFC_CRAFT_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NfcCraftSession>;
    if (!parsed || typeof parsed.updatedAt !== 'number') {
      return null;
    }
    if (Date.now() - parsed.updatedAt > NFC_CRAFT_SESSION_TTL_MS) {
      window.localStorage.removeItem(NFC_CRAFT_SESSION_STORAGE_KEY);
      return null;
    }
    const recentWrites = Array.isArray(parsed.recentWrites)
      ? parsed.recentWrites
          .filter(
            (e): e is NfcCraftLogEntry =>
              Boolean(
                e &&
                  typeof e.tagId === 'string' &&
                  typeof e.bookId === 'string' &&
                  typeof e.bookTitle === 'string' &&
                  typeof e.writtenAt === 'number'
              )
          )
          .slice(0, MAX_RECENT_WRITES)
      : [];

    const pending =
      parsed.pendingWrite &&
      typeof parsed.pendingWrite.tagId === 'string' &&
      typeof parsed.pendingWrite.bookId === 'string' &&
      typeof parsed.pendingWrite.bookTitle === 'string' &&
      typeof parsed.pendingWrite.startedAt === 'number'
        ? parsed.pendingWrite
        : undefined;

    return {
      active: Boolean(parsed.active),
      updatedAt: parsed.updatedAt,
      pendingWrite: pending,
      recentWrites,
    };
  } catch {
    return null;
  }
}

export function setNfcCraftSessionActive(active: boolean): NfcCraftSession {
  const current = readNfcCraftSession() ?? emptySession(active);
  const next: NfcCraftSession = {
    ...current,
    active,
    updatedAt: Date.now(),
    recentWrites: current.recentWrites.slice(0, MAX_RECENT_WRITES),
  };
  writeSession(next);
  return next;
}

export function recordPendingNfcWrite(entry: {
  tagId: string;
  bookId: string;
  bookTitle: string;
}): NfcCraftSession {
  const cleanTagId = normalizeCraftTagId(entry.tagId);
  const current = readNfcCraftSession() ?? emptySession(true);
  const next: NfcCraftSession = {
    ...current,
    active: true,
    updatedAt: Date.now(),
    pendingWrite: {
      tagId: cleanTagId,
      bookId: entry.bookId,
      bookTitle: entry.bookTitle,
      startedAt: Date.now(),
    },
    recentWrites: current.recentWrites.slice(0, MAX_RECENT_WRITES),
  };
  writeSession(next);
  return next;
}

export function clearPendingNfcWrite(): void {
  const current = readNfcCraftSession();
  if (!current || !current.pendingWrite) return;
  const next: NfcCraftSession = {
    ...current,
    updatedAt: Date.now(),
    pendingWrite: undefined,
  };
  writeSession(next);
}

export function recordCompletedNfcWrite(entry: {
  tagId: string;
  bookId: string;
  bookTitle: string;
  keepActive?: boolean;
}): NfcCraftSession {
  const cleanTagId = normalizeCraftTagId(entry.tagId);
  const current = readNfcCraftSession() ?? emptySession(entry.keepActive ?? true);
  const deduped = current.recentWrites.filter((item) => item.tagId !== cleanTagId);
  const completed: NfcCraftLogEntry = {
    tagId: cleanTagId,
    bookId: entry.bookId,
    bookTitle: entry.bookTitle,
    writtenAt: Date.now(),
  };
  const next: NfcCraftSession = {
    active: entry.keepActive ?? true,
    updatedAt: Date.now(),
    pendingWrite: undefined,
    recentWrites: [completed, ...deduped].slice(0, MAX_RECENT_WRITES),
  };
  writeSession(next);
  return next;
}

export function markNfcWriteVerified(
  tagId: string,
  options?: { autoReturned?: boolean }
): NfcCraftSession | null {
  const cleanTagId = normalizeCraftTagId(tagId);
  const current = readNfcCraftSession();
  if (!current) return null;

  let matched = false;
  let updatedWrites = current.recentWrites.map((item) => {
    if (item.tagId !== cleanTagId) return item;
    matched = true;
    return {
      ...item,
      verified: true,
      autoReturned: options?.autoReturned ? true : item.autoReturned,
    };
  });

  let nextPending = current.pendingWrite;
  if (!matched && current.pendingWrite && current.pendingWrite.tagId === cleanTagId) {
    matched = true;
    const promoted: NfcCraftLogEntry = {
      tagId: cleanTagId,
      bookId: current.pendingWrite.bookId,
      bookTitle: current.pendingWrite.bookTitle,
      writtenAt: current.pendingWrite.startedAt,
      verified: true,
      autoReturned: options?.autoReturned,
    };
    updatedWrites = [
      promoted,
      ...updatedWrites.filter((item) => item.tagId !== cleanTagId),
    ].slice(0, MAX_RECENT_WRITES);
    nextPending = undefined;
  }

  if (!matched) return current;

  const next: NfcCraftSession = {
    ...current,
    updatedAt: Date.now(),
    pendingWrite: nextPending,
    recentWrites: updatedWrites,
  };
  writeSession(next);
  return next;
}

export function clearNfcCraftLog(): void {
  const current = readNfcCraftSession();
  if (!current) return;
  const next: NfcCraftSession = {
    ...current,
    updatedAt: Date.now(),
    pendingWrite: undefined,
    recentWrites: [],
  };
  writeSession(next);
}

export function checkImmediatePostWriteBounce(
  tagId: string,
  windowMs = 12_000
): PostWriteBounceMatch | null {
  const cleanTagId = normalizeCraftTagId(tagId);
  if (!cleanTagId) return null;

  const session = readNfcCraftSession();
  if (!session || !session.active) return null;

  const now = Date.now();
  const recentMatch = session.recentWrites.find(
    (entry) =>
      entry.tagId === cleanTagId &&
      !entry.autoReturned &&
      now - entry.writtenAt <= windowMs
  );
  if (recentMatch) {
    return {
      shouldReturn: true,
      bookId: recentMatch.bookId,
      bookTitle: recentMatch.bookTitle,
      needsClaim: false,
    };
  }

  if (
    session.pendingWrite &&
    session.pendingWrite.tagId === cleanTagId &&
    now - session.pendingWrite.startedAt <= windowMs
  ) {
    return {
      shouldReturn: true,
      bookId: session.pendingWrite.bookId,
      bookTitle: session.pendingWrite.bookTitle,
      needsClaim: true,
    };
  }

  return null;
}
