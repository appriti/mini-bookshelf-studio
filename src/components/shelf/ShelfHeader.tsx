import React from 'react';
import { CalendarDays, LayoutGrid, Library, Search, X } from 'lucide-react';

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
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1
            className="font-serif-editorial text-[22px] font-semibold tracking-tight leading-none"
            style={{ color: 'var(--ink-primary)' }}
          >
            Ex Libris
          </h1>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
            Miniature Shelf &amp; Journal
          </p>
        </div>

        {/* Dynamic Year selector pills + older-years dropdown */}
        <div
          className="flex items-center rounded-full p-0.5 border shrink-0"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
          role="group"
          aria-label="Filter shelf by year"
        >
          {quickYears.map((yr) => {
            const active = selectedYear === yr;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => onSelectYear(yr)}
                className="min-h-[32px] rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                  fontWeight: active ? 600 : 500,
                }}
              >
                {yr}
                {active && (
                  <span className="font-mono-stamp ml-1 text-[10px]">• {bookCount}</span>
                )}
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
              className="min-h-[32px] rounded-full px-1.5 py-1 text-[11px] font-medium bg-transparent focus:outline-none"
              style={{
                backgroundColor: isOlderSelected ? 'var(--accent-soft)' : 'transparent',
                color: isOlderSelected ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                fontWeight: isOlderSelected ? 600 : 500,
              }}
            >
              <option value="">Earlier</option>
              {olderYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                  {selectedYear === yr ? ` (${bookCount})` : ''}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => onSelectYear('all')}
            className="min-h-[32px] rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors"
            style={{
              backgroundColor: selectedYear === 'all' ? 'var(--accent-soft)' : 'transparent',
              color: selectedYear === 'all' ? 'var(--accent-primary)' : 'var(--ink-secondary)',
              fontWeight: selectedYear === 'all' ? 600 : 500,
            }}
          >
            All
            {selectedYear === 'all' && (
              <span className="font-mono-stamp ml-1 text-[10px]">• {bookCount}</span>
            )}
          </button>
        </div>
      </div>

      {/* View Switcher + Subtle Search Toggle */}
      <div className="mt-2.5 flex items-center gap-2">
        <div
          className="grid flex-1 grid-cols-3 gap-1 rounded-xl p-1 border"
          style={{
            backgroundColor: 'rgba(255, 253, 249, 0.72)',
            borderColor: 'var(--border-hairline)',
          }}
          role="tablist"
          aria-label="Shelf display mode"
        >
          {[
            { id: 'spines' as const, label: 'Spine Shelf', icon: Library },
            { id: 'grid' as const, label: 'Cover Grid', icon: LayoutGrid },
            { id: 'calendar' as const, label: 'Calendar', icon: CalendarDays },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeView(tab.id)}
                className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-all"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                  boxShadow: active ? '0 1px 3px rgba(36, 31, 28, 0.08)' : 'none',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onToggleSearch}
          aria-label={searchOpen ? 'Close shelf search' : 'Search shelf'}
          aria-expanded={searchOpen}
          className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border transition-colors"
          style={{
            backgroundColor:
              searchOpen || searchQuery.trim()
                ? 'var(--accent-soft)'
                : 'rgba(255, 253, 249, 0.72)',
            borderColor:
              searchOpen || searchQuery.trim()
                ? 'var(--accent-primary)'
                : 'var(--border-hairline)',
            color:
              searchOpen || searchQuery.trim()
                ? 'var(--accent-primary)'
                : 'var(--ink-secondary)',
          }}
        >
          {searchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
        </button>
      </div>

      {/* Collapsible Shelf Search Bar */}
      {searchOpen && (
        <div className="mt-2 relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: 'var(--ink-secondary)' }}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Search title, author, or genre..."
            autoFocus
            className="min-h-[40px] w-full rounded-xl border pl-8 pr-8 text-xs focus:outline-2"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearch('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </header>
  );
};
