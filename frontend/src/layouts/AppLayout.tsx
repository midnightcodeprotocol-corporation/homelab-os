import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  Bell,
  BookOpen,
  Bot,
  Box,
  Container,
  HardDrive,
  Hexagon,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Network,
  Plug,
  Power,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Workflow,
  X,
} from 'lucide-react';
import { setViewMode } from '../stores/viewMode';
import type { UserProfile } from '../types/system';

interface AppLayoutProps {
  children: ReactNode;
  backendHealthy: boolean | null;
  user: UserProfile;
  onLogout: () => void;
}

const NAV_ITEMS = [
  { to: '/', label: 'Launcher', icon: Sparkles, end: true },
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/services', label: 'Services', icon: Server },
  { to: '/integrations', label: 'Integrations', icon: Plug },
  { to: '/monitor', label: 'Monitor', icon: Activity },
  { to: '/virtualization', label: 'Virtualization', icon: Box },
  { to: '/docker', label: 'Docker', icon: Container },
  { to: '/storage', label: 'Storage', icon: HardDrive },
  { to: '/network', label: 'Network', icon: Network },
  { to: '/power', label: 'Power', icon: Power },
  { to: '/runbooks', label: 'Runbooks', icon: BookOpen },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/automation', label: 'Automation', icon: Workflow },
  { to: '/assistant', label: 'Assistant', icon: Bot },
  { to: '/admin', label: 'Admin', icon: ShieldCheck },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/kiosk', label: 'Kiosk Mode', icon: Monitor },
];

export function AppLayout({ children, backendHealthy, user, onLogout }: AppLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navContent = (
    <nav className="flex flex-col gap-1 p-3">
      {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={Boolean(end)}
          onClick={() => {
            if (to === '/') setViewMode('launcher');
            if (to === '/dashboard') setViewMode('classic');
            if (to === '/kiosk') setViewMode('kiosk');
            setMobileOpen(false);
          }}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              isActive
                ? 'bg-accent/15 text-accent border border-accent/30'
                : 'text-muted hover:bg-surface-elevated hover:text-text border border-transparent'
            }`
          }
        >
          <Icon className="h-4 w-4 shrink-0" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-bg text-text flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-border bg-surface">
        <div className="flex items-center gap-2.5 px-5 h-16 border-b border-border">
          <Hexagon className="h-6 w-6 text-accent" />
          <span className="font-semibold tracking-tight text-base">Homelab OS</span>
          <span className="ml-auto text-[11px] font-mono px-2 py-0.5 rounded-full bg-surface-elevated text-muted border border-border">
            v3
          </span>
        </div>
        <div className="flex-1 overflow-y-auto">{navContent}</div>
        <div className="p-4 border-t border-border space-y-3">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-medium text-text truncate">{user.username}</span>
              <span className="px-1.5 py-0.5 rounded bg-surface-elevated border border-border font-mono text-[10px] uppercase text-accent">
                {user.role}
              </span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Sign out"
              className="p-1.5 rounded-lg text-muted hover:text-text hover:bg-surface-elevated cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
          <div className="text-xs text-muted flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                backendHealthy === true
                  ? 'bg-emerald-400'
                  : backendHealthy === false
                    ? 'bg-rose-500'
                    : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span>
              {backendHealthy === true
                ? 'API Connected'
                : backendHealthy === false
                  ? 'API Unreachable'
                  : 'Checking API...'}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14 bg-surface/95 backdrop-blur border-b border-border">
        <div className="flex items-center gap-2">
          <Hexagon className="h-5 w-5 text-accent" />
          <span className="font-semibold text-sm">Homelab OS</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation"
          className="p-2 rounded-lg text-muted hover:text-text hover:bg-surface-elevated"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-20 pt-14 bg-bg/95 backdrop-blur overflow-y-auto">
          {navContent}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 md:pl-64 min-w-0">
        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">{children}</div>
      </main>
    </div>
  );
}
