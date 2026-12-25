import { useEffect, useRef, useState } from 'react';
import { Download, LogOut } from 'lucide-react';

export type AppView = 'workspace' | 'documentation' | 'leaderboard' | 'history';

export interface TopBarUser {
  displayName: string;
  email: string;
  photoURL: string | null;
}

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  hasActiveSession: boolean;
  historyCount: number;
  onOpenExport: () => void;
  onLoadSample: () => void;
  isGrading: boolean;
  user: TopBarUser;
  onSignOut: () => void;
}

export function TopBar({
  activeView,
  onNavigate,
  hasActiveSession,
  historyCount,
  onOpenExport,
  onLoadSample,
  isGrading,
  user,
  onSignOut,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [menuOpen]);

  const navItems: { id: AppView; label: string; disabled?: boolean }[] = [
    { id: 'workspace', label: 'Workspace' },
    { id: 'documentation', label: 'Documentation', disabled: !hasActiveSession },
    { id: 'leaderboard', label: 'Leaderboard', disabled: !hasActiveSession },
    { id: 'history', label: historyCount > 0 ? `History (${historyCount})` : 'History' },
  ];

  const initials = (user.displayName || user.email || 'T')
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#E4E2DC] bg-[#F8F8F6]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-8 px-6 lg:px-10">
        {/* Zone 1: Brand mark */}
        <button
          type="button"
          onClick={() => onNavigate('workspace')}
          className="inline-flex cursor-pointer items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          <img
            src="/assets/aistudio/ENLIGHT_logo_500_X_500_c36d7e1c.png"
            alt="Enlight logo"
            className="h-9 w-9 shrink-0 rounded-full object-contain"
          />
          <span className="font-display text-[19px] font-semibold tracking-tight text-[#18181B]">
            Enlight grade exam papers
          </span>
        </button>

        {/* Zone 2: Clean single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                onClick={() => onNavigate(item.id)}
                className={`relative cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 ${
                  item.disabled
                    ? 'cursor-not-allowed text-[#A1A1AA]'
                    : isActive
                      ? 'text-[#1E3A8A] underline decoration-[#1E3A8A] decoration-2 underline-offset-8'
                      : 'text-[#52525B] hover:text-[#18181B] hover:underline hover:decoration-[#CFCCC3] hover:underline-offset-8'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary action + compact account menu */}
        <div className="flex items-center gap-3 shrink-0">
          {hasActiveSession ? (
            <button
              type="button"
              onClick={onOpenExport}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#172E6E] whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span>Export Report</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isGrading}
              onClick={onLoadSample}
              className="inline-flex cursor-pointer items-center rounded-md border border-[#CFCCC3] bg-white px-4 py-2 text-sm font-medium text-[#18181B] transition-colors hover:border-[#1E3A8A] hover:text-[#1E3A8A] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Try Sample
            </button>
          )}

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              aria-label="Account menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[#CFCCC3] bg-white text-xs font-semibold text-[#1E3A8A] transition-colors hover:border-[#1E3A8A] shrink-0"
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 rounded-lg border border-[#E4E2DC] bg-white p-2 shadow-lg"
              >
                <div className="border-b border-[#E4E2DC] px-2.5 pt-1.5 pb-2.5">
                  <p className="truncate text-sm font-semibold text-[#18181B]">
                    {user.displayName}
                  </p>
                  <p className="truncate text-xs text-[#71717A]">{user.email}</p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOut();
                  }}
                  className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-[#991B1B] transition-colors hover:bg-[#FDF2F2]"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center gap-5 overflow-x-auto border-t border-[#E4E2DC] px-6 py-2.5 text-sm font-medium"
      >
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              onClick={() => onNavigate(item.id)}
              className={`cursor-pointer whitespace-nowrap shrink-0 ${
                item.disabled
                  ? 'text-[#A1A1AA]'
                  : isActive
                    ? 'text-[#1E3A8A] font-semibold'
                    : 'text-[#52525B]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
