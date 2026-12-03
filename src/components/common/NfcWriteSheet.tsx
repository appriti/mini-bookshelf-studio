import React from 'react';
import { AlertCircle, Check, Copy, ExternalLink, Nfc } from 'lucide-react';
import { useStudio } from '../../state/StudioContext';
import type { Book } from '../../types/book';
import {
  buildTagUrl,
  CHROME_INSECURE_ORIGIN_FLAG,
  copyTextToClipboard,
  type WebNfcCapability,
} from '../../utils/webNfc';
import { BottomSheet } from '../layout/BottomSheet';

export type NfcWriteState = 'idle' | 'writing' | 'success' | 'error';

interface NfcWriteSheetProps {
  open: boolean;
  book: Book | null;
  tagId: string;
  capability: WebNfcCapability;
  writeState: NfcWriteState;
  errorMessage: string | null;
  stayInCraftHint?: boolean;
  onStartWrite: () => void;
  onCancelWrite: () => void;
  onClose: () => void;
  onSkipWithoutTag?: () => Promise<void> | void;
}

export const NfcWriteSheet: React.FC<NfcWriteSheetProps> = ({
  open,
  book,
  tagId,
  capability,
  writeState,
  errorMessage,
  stayInCraftHint = false,
  onStartWrite,
  onCancelWrite,
  onClose,
  onSkipWithoutTag,
}) => {
  const { pushToast } = useStudio();

  const tagUrl = buildTagUrl(tagId || '001');
  const studioOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  const isLocked = capability === 'supported' && (writeState === 'writing' || writeState === 'success');

  const sheetTitle =
    capability === 'supported' && writeState === 'writing'
      ? 'Writing NFC Tag'
      : capability === 'supported' && writeState === 'success'
        ? 'Tag Written & Paired'
        : capability === 'insecure-context'
          ? 'One-Time Chrome Unlock'
          : 'Write NFC Tag';

  const sheetSubtitle = book ? `${book.title} · Tag #${tagId}` : `Tag #${tagId}`;

  const handleSheetClose = () => {
    if (capability === 'supported' && writeState === 'writing') {
      onCancelWrite();
      return;
    }
    if (capability === 'supported' && writeState === 'success') {
      return;
    }
    onClose();
  };

  const handleCopy = async (text: string, toastText: string) => {
    const ok = await copyTextToClipboard(text);
    pushToast(ok ? toastText : 'Copy failed — select and copy manually', {
      tone: ok ? 'sage' : 'warm',
    });
  };

  return (
    <BottomSheet
      open={open}
      onClose={handleSheetClose}
      variant="sheet"
      headerAlign="center"
      dismissible={!isLocked}
      title={sheetTitle}
      subtitle={sheetSubtitle}
    >
      <div className="space-y-4">
        {capability === 'supported' && writeState === 'writing' && (
          <div className="space-y-4">
            <div
              role="status"
              className="flex flex-col items-center gap-3.5 rounded-2xl border px-4 py-6 text-center"
              style={{
                backgroundColor: 'var(--accent-sage-soft)',
                borderColor: 'rgba(94, 114, 97, 0.35)',
              }}
            >
              <div
                className="recovery-pulse flex h-16 w-16 items-center justify-center rounded-full"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--accent-sage-ink)',
                }}
                aria-hidden="true"
              >
                <Nfc className="h-8 w-8" />
              </div>

              <div className="space-y-1">
                <h2
                  className="font-serif-editorial text-[18px] font-semibold leading-snug"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  Hold blank tag to the back of your phone
                </h2>
                <p
                  className="font-mono-stamp text-xs"
                  style={{ color: 'var(--accent-sage-ink)' }}
                >
                  Keep the tag steady for 1 second · Tag #{tagId}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onCancelWrite}
              className="flex min-h-[48px] w-full items-center justify-center rounded-2xl border px-4 text-sm font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              Cancel
            </button>
          </div>
        )}

        {capability === 'supported' && writeState === 'success' && (
          <div
            role="status"
            className="flex flex-col items-center gap-3 rounded-2xl border px-4 py-6 text-center"
            style={{
              backgroundColor: 'var(--accent-sage-soft)',
              borderColor: 'var(--accent-sage)',
            }}
          >
            <div
              className="flex h-12 w-12 items-center justify-center rounded-full text-white"
              style={{ backgroundColor: 'var(--accent-sage)' }}
              aria-hidden="true"
            >
              <Check className="h-6 w-6" strokeWidth={2.8} />
            </div>
            <div className="space-y-1">
              <p
                className="font-serif-editorial text-[18px] font-semibold"
                style={{ color: 'var(--ink-primary)' }}
              >
                Tag #{tagId} Written &amp; Paired ✓
              </p>
              {book && (
                <p className="text-xs" style={{ color: 'var(--accent-sage-ink)' }}>
                  {book.title}
                </p>
              )}
              <p className="text-[11.5px] pt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                {stayInCraftHint
                  ? 'Lift mini book away — staying in Craft Lane for the next tag'
                  : 'Lift mini book away'}
              </p>
            </div>
          </div>
        )}

        {capability === 'supported' &&
          (writeState === 'idle' || writeState === 'error') && (
            <div className="space-y-3">
              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs leading-relaxed"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent-primary)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{ color: 'var(--accent-primary)' }}
                    aria-hidden="true"
                  />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="button"
                onClick={onStartWrite}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-[14.5px] font-bold text-white transition-transform active:scale-[0.98]"
                style={{ backgroundColor: 'var(--accent-sage)' }}
              >
                <Nfc className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Write Tag #{tagId} Now</span>
              </button>

              {onSkipWithoutTag && (
                <button
                  type="button"
                  onClick={() => {
                    void onSkipWithoutTag();
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  Shelve Without Tag
                </button>
              )}
            </div>
          )}

        {capability === 'insecure-context' && (
          <div className="space-y-3.5">
            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <p className="text-[13px] leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
                Chrome requires a trusted URL to write NFC tags directly from this page.
              </p>

              <div className="space-y-2.5">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                    1. Open Chrome&apos;s local origin flag
                  </p>
                  <p
                    className="font-mono-stamp break-all rounded-xl border px-2.5 py-2 text-[11px]"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    {CHROME_INSECURE_ORIGIN_FLAG}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopy(CHROME_INSECURE_ORIGIN_FLAG, 'Copied Chrome flag link');
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[#FFFDF9] active:scale-[0.98]"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Flag</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                    2. Add this studio address &amp; relaunch Chrome
                  </p>
                  <p className="text-xs leading-snug" style={{ color: 'var(--ink-secondary)' }}>
                    Paste it in the flag box, set to Enabled, and tap Relaunch.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopy(studioOrigin, 'Copied studio address');
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[#FFFDF9] active:scale-[0.98]"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Studio URL</span>
                  </button>
                </div>

                <p className="text-xs leading-snug" style={{ color: 'var(--ink-secondary)' }}>
                  <strong style={{ color: 'var(--ink-primary)' }}>3.</strong> Or open this app
                  over HTTPS (e.g. Tailscale / reverse proxy).
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  void handleCopy(tagUrl, `Copied Tag #${tagId} link`);
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[#FFFDF9] active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Tag Link</span>
              </button>

              {onSkipWithoutTag && (
                <button
                  type="button"
                  onClick={() => {
                    void onSkipWithoutTag();
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  Shelve Without Tag
                </button>
              )}
            </div>
          </div>
        )}

        {capability === 'unsupported' && (
          <div className="space-y-3.5">
            <div
              className="rounded-2xl border p-4 space-y-2.5"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <p className="text-[13px] leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
                Direct browser NFC writing requires Chrome on Android. Once a tag is programmed,
                both iPhones and Android phones open the book automatically on tap.
              </p>

              <div className="space-y-1">
                <p
                  className="font-mono-stamp text-[10.5px] font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Tag #{tagId} Link
                </p>
                <p
                  className="font-mono-stamp break-all rounded-xl border px-2.5 py-2 text-[11px]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  {tagUrl}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                void handleCopy(tagUrl, `Copied Tag #${tagId} link`);
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold text-white transition-transform active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent-sage)' }}
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Copy Tag Link</span>
            </button>

            {onSkipWithoutTag && (
              <button
                type="button"
                onClick={() => {
                  void onSkipWithoutTag();
                }}
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[#F6F2E9] active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-secondary)',
                }}
              >
                Shelve Without Tag
              </button>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
