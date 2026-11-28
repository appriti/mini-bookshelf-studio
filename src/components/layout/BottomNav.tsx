import React from 'react';
import { BookOpen, Library, Printer, Wrench } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useStudio } from '../../state/StudioContext';

export const BottomNav: React.FC = () => {
  const { queuedCount, lastViewedBookId } = useStudio();
  const location = useLocation();

  const isBookRoute =
    location.pathname.startsWith('/book/') || location.pathname.startsWith('/t/');

  const items = [
    {
      to: '/shelf',
      label: 'Shelf',
      icon: Library,
      active: location.pathname === '/shelf' || location.pathname === '/',
      badge: 0,
    },
    {
      to: '/print',
      label: 'Print Studio',
      icon: Printer,
      active: location.pathname === '/print',
      badge: queuedCount,
    },
    {
      to: `/book/${lastViewedBookId || 'bk-01'}`,
      label: 'Book Card',
      icon: BookOpen,
      active: isBookRoute,
      badge: 0,
    },
    {
      to: '/workshop',
      label: 'Workshop',
      icon: Wrench,
      active: location.pathname === '/workshop',
      badge: 0,
    },
  ];

  return (
    <nav
      aria-label="Primary studio navigation"
      className="shrink-0 border-t px-2 pt-1.5 pb-2"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
        boxShadow: '0 -4px 16px rgba(36, 31, 28, 0.04)',
      }}
    >
      <ul className="grid grid-cols-4 gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.label}>
              <NavLink
                to={item.to}
                className="relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 transition-colors"
                style={{
                  color: item.active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                  backgroundColor: item.active ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                <div className="relative">
                  <Icon className="h-[19px] w-[19px]" strokeWidth={item.active ? 2.3 : 1.9} />
                  {item.badge > 0 && (
                    <span
                      className="font-mono-stamp absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-medium tracking-tight leading-none">
                  {item.label}
                </span>
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
