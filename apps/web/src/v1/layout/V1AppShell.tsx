import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import {
  LayoutDashboard,
  Receipt,
  Lightbulb,
  TrendingUp,
  Upload,
  Settings,
  Menu,
  X,
  LogOut,
  ExternalLink,
} from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../../lib/auth';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/v1', icon: LayoutDashboard, end: true },
  { label: 'Transactions', to: '/v1/transactions', icon: Receipt },
  { label: 'Insights', to: '/v1/insights', icon: Lightbulb },
  { label: 'Investments', to: '/v1/investments', icon: TrendingUp },
  { label: 'Import', to: '/v1/import', icon: Upload },
  { label: 'Settings', to: '/v1/settings', icon: Settings },
];

export function V1AppShell({ children }: { children?: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await logout();
    navigate('/v1/welcome');
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-[#FFFFFF] border-r border-[#E3E8EF]">
      {/* Brand Header */}
      <div className="h-16 flex items-center px-6 border-b border-[#E3E8EF]">
        <NavLink to="/v1" className="flex items-center gap-2.5 text-[#0B1B33] focus:outline-none">
          <img src="/logo.png" alt="Ledja" className="w-7 h-7 object-contain" />
          <span className="text-[20px] font-bold tracking-[-0.02em] font-sans text-[#0B1B33]">
            Ledja
          </span>
          <span className="ml-1 text-[11px] font-semibold tracking-wider uppercase px-1.5 py-0.5 rounded bg-[#EAF0FB] text-[#1B4DB1]">
            v1.1
          </span>
        </NavLink>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.end
            ? location.pathname === item.to
            : location.pathname.startsWith(item.to);

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileMenuOpen(false)}
              className={clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-[6px] text-[14px] font-medium transition-colors duration-150',
                isActive
                  ? 'bg-[#EAF0FB] text-[#1B4DB1] font-semibold'
                  : 'text-[#5B6779] hover:text-[#0B1B33] hover:bg-[#F5F7FA]'
              )}
            >
              <Icon className={clsx('w-5 h-5 stroke-[1.5]', isActive ? 'text-[#1B4DB1]' : 'text-[#5B6779]')} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Switcher & User Profile */}
      <div className="p-3 border-t border-[#E3E8EF] flex flex-col gap-2">
        <NavLink
          to="/v1/welcome"
          className="flex items-center justify-between px-3 py-2 rounded-[6px] text-[12px] font-medium text-[#5B6779] hover:text-[#0B1B33] hover:bg-[#F5F7FA]"
        >
          <span>Landing view</span>
          <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
        </NavLink>

        <NavLink
          to="/"
          className="flex items-center justify-between px-3 py-2 rounded-[6px] text-[12px] font-medium text-[#5B6779] hover:text-[#0B1B33] hover:bg-[#F5F7FA]"
        >
          <span>Switch to classic app</span>
          <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
        </NavLink>

        {user && (
          <div className="pt-2 border-t border-[#E3E8EF] flex items-center justify-between px-2 py-1">
            <div className="flex flex-col truncate pr-2">
              <span className="text-[13px] font-semibold text-[#0B1B33] truncate">
                {user.email.split('@')[0]}
              </span>
              <span className="text-[11px] text-[#5B6779] truncate">{user.email}</span>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              className="p-1.5 rounded-[6px] text-[#5B6779] hover:text-[#B42318] hover:bg-[#FCECEB] transition-colors"
            >
              <LogOut className="w-4 h-4 stroke-[1.5]" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#0B1B33] font-sans antialiased flex flex-col lg:flex-row">
      {/* Desktop Sidebar (240px wide per DESIGN.md) */}
      <aside className="hidden lg:block w-[240px] shrink-0 fixed inset-y-0 left-0 z-30">
        <SidebarContent />
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden h-14 bg-[#FFFFFF] border-b border-[#E3E8EF] px-4 flex items-center justify-between sticky top-0 z-40">
        <NavLink to="/v1" className="flex items-center gap-2">
          <img src="/logo.png" alt="Ledja" className="w-6 h-6 object-contain" />
          <span className="text-[18px] font-bold tracking-tight text-[#0B1B33]">Ledja</span>
        </NavLink>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Toggle navigation menu"
          className="p-2 rounded-[6px] text-[#5B6779] hover:text-[#0B1B33] hover:bg-[#F5F7FA]"
        >
          {mobileMenuOpen ? <X className="w-5 h-5 stroke-[1.5]" /> : <Menu className="w-5 h-5 stroke-[1.5]" />}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-[#0B1B33]/40"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-[260px] h-full bg-[#FFFFFF]"
            onClick={(e) => e.stopPropagation()}
          >
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content Area (Fluid content, max 1120px per DESIGN.md) */}
      <main className="flex-1 lg:pl-[240px] flex flex-col min-h-screen">
        <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex-1">
          {children || <Outlet />}
        </div>
      </main>
    </div>
  );
}
