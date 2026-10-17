import clsx from 'clsx';
import { ArrowLeftRight, ChevronLeft, ChevronRight, FileUp, Landmark, LayoutDashboard, Lightbulb, LogOut, Monitor, Moon, PiggyBank, Settings, Sparkles, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../lib/auth';
import { currentMonth, monthLabel, shiftMonth } from '../lib/format';
import { useMonth } from '../lib/month';
import { IconButton, Segmented, UserAvatar } from './ui';

const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true, mobile: true },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight, mobile: true },
  { to: '/assistant', label: 'Assistant', icon: Sparkles, mobile: true },
  { to: '/insights', label: 'Insights', icon: Lightbulb, mobile: true },
  { to: '/budgets', label: 'Budgets', icon: PiggyBank, mobile: true },
  { to: '/accounts', label: 'Accounts', icon: Landmark, mobile: true },
  // On phones, Import is reached from the Accounts page.
  { to: '/import', label: 'Import', icon: FileUp, mobile: false },
];

export function Logo({ className }: { className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-2 font-semibold tracking-tight', className)}>
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <rect width="32" height="32" rx="8" fill="var(--primary)" />
        <path d="M9 21h14" stroke="var(--on-primary)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M11 17v-4M16 17V9M21 17v-6" stroke="var(--series-savings)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      Ledja
    </span>
  );
}

type Theme = 'system' | 'light' | 'dark';
function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return (localStorage.getItem('ledger.theme') as Theme) || 'system';
    } catch {
      return 'system';
    }
  });
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
    try {
      localStorage.setItem('ledger.theme', theme);
    } catch {
      /* private mode */
    }
  }, [theme]);
  return [theme, setTheme];
}

/** "This month | Overall" switch. Overall analyses your whole history. */
export function PeriodToggle() {
  const { period, setPeriod } = useMonth();
  return (
    <Segmented
      value={period}
      onChange={setPeriod}
      options={[
        { value: 'month', label: 'This month' },
        { value: 'all', label: 'Overall' },
      ]}
    />
  );
}

/** Period switch plus, in month mode, the month stepper. */
export function PeriodControls() {
  const { period } = useMonth();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <PeriodToggle />
      {period === 'month' && <MonthPicker />}
    </div>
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
      <button className="min-w-32 px-1 text-sm font-medium" onClick={() => setMonth(currentMonth())} title="Jump to this month">
        {monthLabel(month)}
      </button>
      <IconButton label="Next month" onClick={() => setMonth(shiftMonth(month, 1))} disabled={isCurrent} className="disabled:opacity-30">
        <ChevronRight className="size-4" />
      </IconButton>
    </div>
  );
}

export function Layout() {
  const { user, logout } = useAuth();
  const [theme, setTheme] = useTheme();
  const nextTheme: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };
  const ThemeIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[232px_1fr]">
      {/* Sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface px-3 py-5 lg:flex">
        <div className="flex items-center justify-between px-3 pb-6">
          <Logo />
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                clsx(
                  'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all select-none',
                  isActive
                    ? 'bg-primary/10 text-primary font-semibold shadow-2xs ring-1 ring-primary/20'
                    : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
                )
              }
            >
              <Icon className="size-4 shrink-0 transition-transform group-hover:scale-110" />
              <span className="flex-1">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-line pt-3">
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                isActive ? 'bg-surface-2 text-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
              )
            }
          >
            <Settings className="size-4" />
            Settings
          </NavLink>

          <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-surface-2/60 p-2.5">
            <UserAvatar name={user?.name} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-ink">{user?.name}</p>
              <p className="truncate text-[11px] text-muted">{user?.email}</p>
            </div>
            <div className="flex shrink-0 items-center">
              <IconButton label={`Theme: ${theme}`} onClick={() => setTheme(nextTheme[theme])}>
                <ThemeIcon className="size-3.5" />
              </IconButton>
              <IconButton label="Sign out" onClick={() => void logout()}>
                <LogOut className="size-3.5" />
              </IconButton>
            </div>
          </div>
        </div>
      </aside>

      {/* Top bar (mobile) */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo />
        <div className="flex items-center gap-1">
          <IconButton label={`Theme: ${theme}`} onClick={() => setTheme(nextTheme[theme])}>
            <ThemeIcon className="size-4" />
          </IconButton>
          <NavLink to="/settings" aria-label="Settings" className="inline-flex size-8 items-center justify-center rounded-lg text-ink-2 hover:bg-surface-2">
            <Settings className="size-4" />
          </NavLink>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">
        <Outlet />
      </main>

      {/* Tab bar (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {NAV.filter((n) => n.mobile).map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => clsx('flex flex-col items-center gap-1 py-2 text-[10px] font-medium', isActive ? 'text-ink' : 'text-muted')}>
            <Icon className="size-5" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
