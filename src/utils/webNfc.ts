interface NDEFRecordInit {
  recordType: string;
  data?: string | BufferSource;
}

interface NDEFMessageInit {
  records: NDEFRecordInit[];
}

interface NDEFWriteOptions {
  overwrite?: boolean;
  signal?: AbortSignal;
}

interface NDEFScanOptions {
  signal?: AbortSignal;
}

interface NDEFRecordLike {
  recordType?: string;
  encoding?: string;
  data?: DataView | ArrayBuffer | string;
}

interface NDEFReadingEventLike {
  serialNumber?: string;
  message?: {
    records?: NDEFRecordLike[];
  };
}

interface NDEFReaderLike {
  write: (message: NDEFMessageInit | string, options?: NDEFWriteOptions) => Promise<void>;
  scan?: (options?: NDEFScanOptions) => Promise<void>;
  onreading?: ((event: NDEFReadingEventLike) => void) | null;
  onreadingerror?: ((event: Event) => void) | null;
}

export interface ForegroundTagReadInfo {
  tagIds: string[];
  urls: string[];
  serialNumber?: string;
}

export type WebNfcCapability = 'supported' | 'insecure-context' | 'unsupported';

export const CHROME_INSECURE_ORIGIN_FLAG =
  'chrome://flags/#unsafely-treat-insecure-origin-as-secure';

export function getWebNfcCapability(): WebNfcCapability {
  if (typeof window !== 'undefined' && 'NDEFReader' in window) {
    return 'supported';
  }
  if (
    typeof window !== 'undefined' &&
    !window.isSecureContext &&
    /Android/i.test(navigator.userAgent || '')
  ) {
    return 'insecure-context';
  }
  return 'unsupported';
}

export function getNextAvailableTagId(
  nfcBindings: Record<string, string>,
  existingTagId?: string | null
): string {
  const cleaned = (existingTagId ?? '').replace(/[^0-9A-Za-z]/g, '');
  if (cleaned) {
    return /^\d+$/.test(cleaned) ? cleaned.padStart(3, '0') : cleaned;
  }
  for (let i = 1; i <= 999; i += 1) {
    const candidate = String(i).padStart(3, '0');
    if (!(candidate in nfcBindings)) {
      return candidate;
    }
  }
  return '999';
}

export function buildTagUrl(tagId: string): string {
  return `${window.location.origin}/t/${encodeURIComponent(tagId)}`;
}

export function extractTagIdFromUrl(rawUrl: string): string | null {
  try {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
    const parsed = new URL(rawUrl, origin);
    const match = parsed.pathname.match(/\/t\/([^/?#]+)/i);
    if (!match?.[1]) return null;
    return decodeURIComponent(match[1]).replace(/^#/, '').trim() || null;
  } catch {
    return null;
  }
}

function decodeRecordText(record: NDEFRecordLike): string {
  if (!record.data) return '';
  if (typeof record.data === 'string') return record.data;
  try {
    const decoder = new TextDecoder(record.encoding || 'utf-8');
    return decoder.decode(record.data);
  } catch {
    return '';
  }
}

export async function startNfcForegroundGuard(
  signal: AbortSignal,
  onTagRead?: (info: ForegroundTagReadInfo) => void
): Promise<boolean> {
  if (signal.aborted) return false;
  const ReaderCtor =
    typeof window !== 'undefined'
      ? (window as unknown as { NDEFReader?: new () => NDEFReaderLike }).NDEFReader
      : undefined;

  if (!ReaderCtor) return false;

  let reader: NDEFReaderLike;
  try {
    reader = new ReaderCtor();
  } catch {
    return false;
  }

  if (typeof reader.scan !== 'function') return false;

  const cleanup = () => {
    reader.onreading = null;
    reader.onreadingerror = null;
  };
  signal.addEventListener('abort', cleanup, { once: true });

  reader.onreading = (event) => {
    const urls: string[] = [];
    const tagIds: string[] = [];
    for (const record of event.message?.records ?? []) {
      if (record.recordType === 'url' || record.recordType === 'absolute-url') {
        const decoded = decodeRecordText(record).trim();
        if (decoded) {
          urls.push(decoded);
          const tagId = extractTagIdFromUrl(decoded);
          if (tagId && !tagIds.includes(tagId)) {
            tagIds.push(tagId);
          }
        }
      }
    }
    onTagRead?.({
      tagIds,
      urls,
      serialNumber: event.serialNumber,
    });
  };
  reader.onreadingerror = () => {
    // Swallow transient post-write read errors in-page so Android OS does not dispatch
  };

  try {
    await reader.scan({ signal });
    return !signal.aborted;
  } catch {
    cleanup();
    return false;
  }
}

export function isNfcInvalidStateError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { name?: unknown; code?: unknown };
  return record.name === 'InvalidStateError' || record.code === 'InvalidStateError';
}

export async function writeUrlToNfcTag(url: string, signal?: AbortSignal): Promise<void> {
  const ReaderCtor =
    typeof window !== 'undefined'
      ? (window as unknown as { NDEFReader?: new () => NDEFReaderLike }).NDEFReader
      : undefined;

  if (!ReaderCtor) {
    throw new Error(
      'Web NFC is not available in this browser. Open this studio in Chrome on Android over HTTPS or enable the Chrome origin flag.'
    );
  }

  const reader = new ReaderCtor();
  try {
    await reader.write({ records: [{ recordType: 'url', data: url }] }, { overwrite: true, signal });
  } catch (err) {
    if (err instanceof DOMException || (err && typeof err === 'object' && 'name' in err)) {
      const name = String((err as { name?: string }).name || '');
      if (name === 'AbortError') {
        throw err;
      }
      if (name === 'NotAllowedError') {
        throw new Error(
          'NFC permission was denied. Allow NFC access in Chrome and try tapping again.'
        );
      }
      if (name === 'NotSupportedError') {
        throw new Error(
          'This tag cannot be written or NFC is turned off in your phone settings.'
        );
      }
      if (name === 'NetworkError' || name === 'IOError') {
        throw new Error(
          'Tag moved away too fast — hold the mini book flat against the back of your phone.'
        );
      }
      if (name === 'InvalidStateError') {
        const wrapped = new Error(
          'Another NFC scan or write is already running. Wait a moment and retry.'
        ) as Error & { code?: string };
        wrapped.code = 'InvalidStateError';
        throw wrapped;
      }
    }
    throw err instanceof Error ? err : new Error('Could not write link to NFC tag.');
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to textarea copy for non-HTTPS local LAN origins
  }

  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  textarea.style.top = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}
