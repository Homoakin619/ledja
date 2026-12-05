import clsx from 'clsx';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  FileUp,
  LayoutDashboard,
  LogOut,
  Moon,
  Settings,
  Sparkles,
  Sun,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../lib/auth';
import { currentMonth, monthLabel, shiftMonth } from '../lib/format';
import { useInvestmentProfile } from '../lib/investments';
import { useMonth } from '../lib/month';
import { PrivacyToggle } from '../lib/privacy';
import { IconButton, Segmented } from './ui';

export function Logo({
  className,
  size = 'md',
}: {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const height = size === 'sm' ? 'h-7' : size === 'lg' ? 'h-10' : 'h-8';
  return (
    <div className={clsx('inline-flex items-center select-none', className)}>
      <img
        src="/logo.png"
        alt="Ledja"
        className={clsx(height, 'w-auto object-contain')}
      />
    </div>
  );
}

const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/import', label: 'Import', icon: FileUp },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/investments', label: 'Wealth', icon: TrendingUp },
  { to: '/assistant', label: 'Copilot', icon: Sparkles, badge: '⌘K' },
  { to: '/settings', label: 'Settings', icon: Settings },
];

type Theme = 'light' | 'dark';
function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return (localStorage.getItem('ledger.theme') as Theme) || 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    try {
      localStorage.setItem('ledger.theme', theme);
    } catch {
      /* private mode */
    }
  }, [theme]);

  return [theme, setTheme];
}

function FreshnessPill() {
  const { data } = useInvestmentProfile();
  const surplus = data?.surplus;
  const days = surplus?.daysSinceLastTransaction ?? 2;
  const isStale = surplus?.isLedgerStale ?? false;

  return (
    <div
      className={clsx(
        'inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium border transition-colors',
        isStale
          ? 'bg-warning-subtle text-warning border-warning/30'
          : 'bg-brand-subtle text-brand-text border-brand/20'
      )}
    >
      <span
        className={clsx('size-1.5 rounded-full shrink-0', isStale ? 'bg-warning' : 'bg-brand')}
        aria-hidden
      />
      <span>
        {isStale
          ? `Stale data · Updated ${days} days ago`
          : `Fresh data · Updated ${days} days ago`}
      </span>
    </div>
  );
}

export function PeriodToggle() {
  const { period, setPeriod } = useMonth();
  return (
    <Segmented
      value={period}
      onChange={setPeriod}
      options={[
        { value: 'month', label: 'This month' },
        { value: 'all', label: 'Last 3 months' },
      ]}
    />
  );
}

export function MonthPicker() {
  const { month, setMonth } = useMonth();
  const isCurrent = month === currentMonth();
  return (
    <div className="inline-flex items-center gap-1 rounded-lg bg-surface ring-1 ring-ring">
      <IconButton label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>
        <ChevronLeft className="size-4" />
      </IconButton>
      <button
        className="min-w-32 px-1 text-sm font-medium"
        onClick={() => setMonth(currentMonth())}
        title="Jump to this month"
      >
        {monthLabel(month)}
      </button>
      <IconButton
        label="Next month"
        onClick={() => setMonth(shiftMonth(month, 1))}
        disabled={isCurrent}
        className="disabled:opacity-30"
      >
        <ChevronRight className="size-4" />
      </IconButton>
    </div>
  );
}

export function PeriodControls() {
  const { period } = useMonth();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <PeriodToggle />
      {period === 'month' && <MonthPicker />}
    </div>
  );
}

export function Layout() {
  const { user, logout } = useAuth();
  const [theme, setTheme] = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  // Page title mapping
  const pageTitle =
    location.pathname === '/'
      ? 'Overview'
      : location.pathname.startsWith('/import')
      ? 'Import Statements'
      : location.pathname.startsWith('/transactions')
      ? 'Transactions'
      : location.pathname.startsWith('/investments')
      ? 'Wealth'
      : location.pathname.startsWith('/assistant')
      ? 'Copilot'
      : location.pathname.startsWith('/settings')
      ? 'Settings'
      : 'Ledja Wealth';

  // Global Cmd+K shortcut for Copilot
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        navigate('/assistant');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  const isAssistant = location.pathname.startsWith('/assistant');

  return (
    <div className={clsx('relative bg-canvas text-ink flex', isAssistant ? 'h-dvh max-h-dvh overflow-hidden' : 'min-h-dvh')}>
      {/* Ambient background glows */}
      <div className="ambient-glow-emerald" aria-hidden />
      <div className="ambient-glow-cyan" aria-hidden />

      {/* Sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col justify-between border-r border-line bg-canvas/80 backdrop-blur-md px-3.5 py-5 z-20 lg:flex">
        <div className="flex flex-col gap-6">
          <div className="px-2 pt-1">
            <Logo />
          </div>

          {/* Navigation Links */}
          <nav className="flex flex-col gap-1.5">
            {NAV.map(({ to, label, icon: Icon, end, badge }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  clsx(
                    'group relative flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all select-none',
                    isActive
                      ? 'bg-raised text-ink font-semibold'
                      : 'text-ink-2 hover:bg-raised/60 hover:text-ink'
                  )
                }
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="size-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </div>
                {badge && (
                  <span className="num text-[11px] font-medium text-ink-3 rounded border border-line px-1.5 py-0.5 bg-surface/50">
                    {badge}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* User Card at bottom */}
        <div className="flex flex-col gap-3 pt-3 border-t border-line">
          <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-surface/60 border border-line">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-8 rounded-full bg-raised border border-line flex items-center justify-center text-xs font-semibold text-ink shrink-0">
                {user?.name
                  ? user.name
                      .split(' ')
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()
                  : 'DA'}
              </div>
              <div className="min-w-0 flex flex-col">
                <span className="text-xs font-semibold text-ink truncate">
                  {user?.name || 'Demola Adeyemi'}
                </span>
                <span className="text-[11px] text-ink-3">Free plan</span>
              </div>
            </div>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
                className="size-7 rounded flex items-center justify-center text-ink-3 hover:text-ink hover:bg-raised transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                title="Sign out"
                className="size-7 rounded flex items-center justify-center text-ink-3 hover:text-danger hover:bg-raised transition-colors cursor-pointer"
              >
                <LogOut className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <div className={clsx('flex-1 flex flex-col min-w-0 relative z-10', isAssistant && 'h-dvh max-h-dvh min-h-0 overflow-hidden')}>
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-line bg-canvas/80 backdrop-blur-md px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <Logo size="sm" />
            </div>
            <h1 className="hidden lg:block text-lg font-semibold tracking-tight text-ink">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <FreshnessPill />
            <PrivacyToggle />

            {/* Ask Copilot action button */}
            <button
              type="button"
              onClick={() => navigate('/assistant')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent-subtle hover:bg-accent/20 border border-accent/30 text-accent text-xs font-semibold transition-all cursor-pointer shadow-xs"
            >
              <Sparkles className="size-3.5" />
              <span>Ask Copilot</span>
            </button>
          </div>
        </header>

        {/* Content Outlet */}
        <main
          className={clsx(
            'flex-1 min-w-0 w-full',
            isAssistant
              ? 'p-0 max-w-none flex flex-col min-h-0 overflow-hidden pb-14 lg:pb-0'
              : 'px-4 sm:px-8 py-6 pb-24 lg:pb-12 max-w-[1400px] mx-auto'
          )}
        >
          <Outlet />
        </main>
      </div>

      {/* Mobile Tab Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-canvas/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {NAV.slice(0, 5).map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              clsx(
                'flex flex-col items-center gap-1 py-2 text-[10px] font-medium transition-colors',
                isActive ? 'text-brand font-semibold' : 'text-ink-3 hover:text-ink'
              )
            }
          >
            <Icon className="size-4" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
