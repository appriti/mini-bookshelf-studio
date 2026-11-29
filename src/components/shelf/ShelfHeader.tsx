import React from 'react';
import { Plus, Search, X } from 'lucide-react';

export type ShelfViewMode = 'spines' | 'grid' | 'calendar';

interface ShelfHeaderProps {
  availableYears: number[];
  selectedYear: number | 'all';
  onSelectYear: (year: number | 'all') => void;
  bookCount: number;
  viewMode: ShelfViewMode;
  onChangeView: (mode: ShelfViewMode) => void;
  searchOpen: boolean;
  onToggleSearch: () => void;
  searchQuery: string;
  onChangeSearch: (query: string) => void;
  onOpenQuickAdd: () => void;
}

export const ShelfHeader: React.FC<ShelfHeaderProps> = ({
  availableYears,
  selectedYear,
  onSelectYear,
  bookCount,
  viewMode,
  onChangeView,
  searchOpen,
  onToggleSearch,
  searchQuery,
  onChangeSearch,
  onOpenQuickAdd,
}) => {
  const quickYears = availableYears.slice(0, 2);
  const olderYears = availableYears.slice(2);
  const isOlderSelected =
    typeof selectedYear === 'number' && olderYears.includes(selectedYear);

  return (
    <header
      className="sticky top-0 z-20 px-4 pt-3.5 pb-2.5 border-b backdrop-blur-sm"
      style={{
        backgroundColor: 'rgba(246, 242, 233, 0.94)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Top Row: Title + Search + Add */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1
            className="font-serif-editorial text-[22px] font-semibold tracking-tight leading-none"
            style={{ color: 'var(--ink-primary)' }}
          >
            My Bookcase
          </h1>
          <p className="mt-1 text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
            Tap any book for journal &amp; craft
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleSearch}
            aria-label={searchOpen ? 'Close bookcase search' : `Search bookcase (${bookCount} shown)`}
            aria-expanded={searchOpen}
            className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors"
            style={{
              backgroundColor:
                searchOpen || searchQuery.trim() ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor:
                searchOpen || searchQuery.trim()
                  ? 'var(--accent-primary)'
                  : 'var(--border-hairline)',
              color:
                searchOpen || searchQuery.trim()
                  ? 'var(--accent-primary)'
                  : 'var(--ink-primary)',
            }}
          >
            {searchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
            {searchQuery.trim() && !searchOpen && (
              <span
                className="absolute top-2 right-2 h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--accent-primary)' }}
                aria-hidden="true"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenQuickAdd}
            aria-label="Add finished book"
            className="inline-flex min-h-[44px] items-center gap-1 rounded-full px-3.5 text-xs font-semibold text-[#FFFDF9] transition-transform active:scale-95"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Filter Row: Year Segmented Group + View Switcher */}
      <div className="mt-2.5 flex items-center justify-between gap-1">
        <div
          className="inline-flex shrink-0 items-center rounded-2xl p-0.5 border"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
          role="group"
          aria-label="Filter bookcase by year"
        >
          {quickYears.map((yr) => {
            const active = selectedYear === yr;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => onSelectYear(yr)}
                aria-pressed={active}
                className="min-h-[44px] rounded-xl px-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--bg-canvas)' : 'transparent',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                  boxShadow: active ? '0 1px 2px rgba(36, 31, 28, 0.08)' : 'none',
                }}
              >
                {yr}
              </button>
            );
          })}

          {olderYears.length > 0 && (
            <select
              aria-label="Select earlier year"
              value={isOlderSelected ? String(selectedYear) : ''}
              onChange={(e) => {
                if (e.target.value) onSelectYear(Number(e.target.value));
              }}
              className="min-h-[44px] max-w-[60px] rounded-xl px-1 text-[11px] font-semibold bg-transparent focus:outline-none"
              style={{
                backgroundColor: isOlderSelected ? 'var(--bg-canvas)' : 'transparent',
                color: isOlderSelected ? 'var(--ink-primary)' : 'var(--ink-secondary)',
              }}
            >
              <option value="">Earlier</option>
              {olderYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => onSelectYear('all')}
            aria-pressed={selectedYear === 'all'}
            className="min-h-[44px] rounded-xl px-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap"
            style={{
              backgroundColor: selectedYear === 'all' ? 'var(--bg-canvas)' : 'transparent',
              color: selectedYear === 'all' ? 'var(--ink-primary)' : 'var(--ink-secondary)',
              boxShadow: selectedYear === 'all' ? '0 1px 2px rgba(36, 31, 28, 0.08)' : 'none',
            }}
          >
            All
          </button>
        </div>

        <div
          className="inline-flex shrink-0 items-center rounded-2xl p-0.5 border"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
          role="tablist"
          aria-label="Bookcase layout"
        >
          {[
            { id: 'spines' as const, label: 'Spines' },
            { id: 'grid' as const, label: 'Covers' },
            { id: 'calendar' as const, label: 'Calendar' },
          ].map((tab) => {
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeView(tab.id)}
                className="min-h-[44px] rounded-xl px-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--accent-sage-soft)' : 'transparent',
                  color: active ? 'var(--accent-sage-ink)' : 'var(--ink-secondary)',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Bookcase Search Bar */}
      {searchOpen && (
        <div className="mt-2.5 flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--ink-secondary)' }}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Search title, author, or genre..."
              aria-label="Search books"
              autoFocus
              className="min-h-[44px] w-full rounded-xl border pl-9 pr-3 text-sm"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            />
          </div>
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearch('')}
              aria-label="Clear search"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border px-3 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              Clear
            </button>
          )}
        </div>
      )}
    </header>
  );
};
