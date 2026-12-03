import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import {
  checkImmediatePostWriteBounce,
  markNfcWriteVerified,
} from '../../utils/nfcCraftSession';
import { NfcClaimSheet } from './NfcClaimSheet';
import { VintageLibraryCard } from './VintageLibraryCard';

export const BookRouteScreen: React.FC = () => {
  const { id, tagId } = useParams<{ id?: string; tagId?: string }>();
  const navigate = useNavigate();
  const {
    initialLoaded,
    books,
    nfcBindings,
    setLastViewedBookId,
    claimNfcTag,
    setCraftStep,
    pushToast,
  } = useStudio();

  const cleanTagId = tagId?.replace(/^#/, '').trim();
  const resolvedBookId = cleanTagId ? nfcBindings[cleanTagId] : id;
  const book = books.find((b) => b.id === resolvedBookId);

  const immediateBounce = cleanTagId ? checkImmediatePostWriteBounce(cleanTagId) : null;
  const [bouncingTagId, setBouncingTagId] = useState<string | null>(() =>
    immediateBounce?.shouldReturn && cleanTagId ? cleanTagId : null
  );

  useEffect(() => {
    if (!cleanTagId) return;
    const bounce = checkImmediatePostWriteBounce(cleanTagId);
    if (!bounce?.shouldReturn) return;
    if (bounce.needsClaim && !initialLoaded) return;

    setBouncingTagId(cleanTagId);
    let cancelled = false;

    (async () => {
      if (bounce.needsClaim && !nfcBindings[cleanTagId]) {
        try {
          await claimNfcTag(cleanTagId, bounce.bookId);
        } catch {
          // Best-effort rescue claim; still return user to Craft Lane
        }
      }
      if (cancelled) return;

      markNfcWriteVerified(cleanTagId, { autoReturned: true });
      setCraftStep(4);
      pushToast(
        `Tag #${cleanTagId} confirmed for "${bounce.bookTitle}" — ready for next book`,
        'sage'
      );
      navigate('/print?step=4', { replace: true });
    })();

    return () => {
      cancelled = true;
    };
  }, [
    claimNfcTag,
    cleanTagId,
    initialLoaded,
    navigate,
    nfcBindings,
    pushToast,
    setCraftStep,
  ]);

  useEffect(() => {
    if (book) {
      setLastViewedBookId(book.id);
    }
  }, [book, setLastViewedBookId]);

  if (cleanTagId && (immediateBounce?.shouldReturn || bouncingTagId === cleanTagId)) {
    return (
      <div className="px-4 py-10">
        <div
          role="status"
          className="rounded-3xl border p-6 text-center space-y-2.5"
          style={{
            backgroundColor: 'var(--accent-sage-soft)',
            borderColor: 'var(--accent-sage)',
          }}
        >
          <span
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-white"
            style={{ backgroundColor: 'var(--accent-sage)' }}
            aria-hidden="true"
          >
            <CheckCircle2 className="h-6 w-6" />
          </span>
          <p
            className="font-serif-editorial text-lg font-semibold"
            style={{ color: 'var(--ink-primary)' }}
          >
            Tag #{cleanTagId} confirmed
          </p>
          <p className="text-xs" style={{ color: 'var(--accent-sage-ink)' }}>
            Returning to Craft Lane for your next book...
          </p>
        </div>
      </div>
    );
  }

  if (!initialLoaded && (cleanTagId || id) && !book) {
    return (
      <div className="px-4 py-10">
        <div
          className="rounded-3xl border p-6 text-center space-y-2.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <span
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            <BookOpen className="h-6 w-6" aria-hidden="true" />
          </span>
          <p
            className="font-serif-editorial text-lg font-semibold"
            style={{ color: 'var(--ink-primary)' }}
          >
            Opening library card...
          </p>
        </div>
      </div>
    );
  }

  if (cleanTagId && !book) {
    return (
      <NfcClaimSheet
        tagId={cleanTagId}
        onClaimed={(claimedBook) => {
          navigate(`/book/${claimedBook.id}`, { replace: true });
        }}
      />
    );
  }

  const fallbackBook = book ?? books[0];
  if (!fallbackBook) {
    return (
      <div className="px-4 py-8">
        <div
          className="rounded-3xl border border-dashed p-6 text-center space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <span
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            <BookOpen className="h-6 w-6" />
          </span>
          <div className="space-y-1">
            <h1 className="font-serif-editorial text-lg font-semibold">No library cards yet</h1>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              Add a book on your Shelf or import your Goodreads CSV in Workshop to open its vintage library card.
            </p>
          </div>
          <div className="flex justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => navigate('/shelf')}
              className="min-h-[44px] rounded-xl px-4 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Go to Shelf
            </button>
            <button
              type="button"
              onClick={() => navigate('/workshop')}
              className="min-h-[44px] rounded-xl border px-4 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              Import Books
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <VintageLibraryCard book={fallbackBook} openedFromTagId={cleanTagId} />;
};
