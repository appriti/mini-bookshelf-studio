import React, { useEffect } from 'react';
import { BookOpen } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';
import { NfcClaimSheet } from './NfcClaimSheet';
import { VintageLibraryCard } from './VintageLibraryCard';

export const BookRouteScreen: React.FC = () => {
  const { id, tagId } = useParams<{ id?: string; tagId?: string }>();
  const navigate = useNavigate();
  const { books, nfcBindings, setLastViewedBookId } = useStudio();

  const resolvedBookId = tagId ? nfcBindings[tagId] : id;
  const book = books.find((b) => b.id === resolvedBookId);

  useEffect(() => {
    if (book) {
      setLastViewedBookId(book.id);
    }
  }, [book, setLastViewedBookId]);

  if (tagId && !book) {
    return (
      <NfcClaimSheet
        tagId={tagId}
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
              className="min-h-[40px] rounded-xl px-4 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Go to Shelf
            </button>
            <button
              type="button"
              onClick={() => navigate('/workshop')}
              className="min-h-[40px] rounded-xl border px-4 text-xs font-semibold"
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

  return <VintageLibraryCard book={fallbackBook} />;
};
