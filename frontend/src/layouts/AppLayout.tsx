import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  Bell,
  BookOpen,
  Bot,
  Box,
  ChevronLeft,
  ChevronRight,
  Container,
  HardDrive,
  Hexagon,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Network,
  Plug,
  Power,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Workflow,
  X,
} from 'lucide-react';
import { CommandPalette } from '../components/CommandPalette';
import { getModeForPath } from '../config/modes';
import {
  saveLauncherPreferences,
  setViewMode,
  useLauncherPrefs,
} from '../stores/viewMode';
import type { UserProfile } from '../types/system';

interface AppLayoutProps {
  children: ReactNode;
  backendHealthy: boolean | null;
  user: UserProfile;
  onLogout: () => void;
}

type NavItem = {
  to: string;
  label: string;
  compactLabel?: string;
  icon: typeof Sparkles;
  end?: boolean;
};

const PRIMARY_ROUTES: NavItem[] = [
  { to: '/', label: 'App Hub', icon: Sparkles, end: true },
  { to: '/console', label: 'Operations Console', compactLabel: 'Ops Console', icon: LayoutDashboard },
  { to: '/wallboard', label: 'Wallboard', icon: Monitor },
];

const OPERATIONS_ROUTES: NavItem[] = [
  { to: '/services', label: 'Services', icon: Server },
  { to: '/integrations', label: 'Integrations', icon: Plug },
  { to: '/monitor', label: 'Monitor', icon: Activity },
  { to: '/virtualization', label: 'Virtualization', icon: Box },
  { to: '/docker', label: 'Docker', icon: Container },
  { to: '/storage', label: 'Storage', icon: HardDrive },
  { to: '/network', label: 'Network', icon: Network },
  { to: '/power', label: 'Power', icon: Power },
];

const WORKFLOW_ROUTES: NavItem[] = [
  { to: '/runbooks', label: 'Runbooks', icon: BookOpen },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/automation', label: 'Automation', icon: Workflow },
  { to: '/assistant', label: 'Assistant', icon: Bot },
];

const ADMIN_ROUTES: NavItem[] = [
  { to: '/admin', label: 'Admin', icon: ShieldCheck },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ALL_ROUTES = [
  ...PRIMARY_ROUTES,
  ...OPERATIONS_ROUTES,
  ...WORKFLOW_ROUTES,
  ...ADMIN_ROUTES,
];

const SIDEBAR_COLLAPSED_KEY = 'homelab_os_sidebar_collapsed';

function readCollapsedPref(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

function routeSideEffect(to: string): void {
  const mode = getModeForPath(to);
  if (mode) setViewMode(mode);
}

export function AppLayout({ children, backendHealthy, user, onLogout }: AppLayoutProps) {
  const location = useLocation();
  const { layoutPrefs, updateColorPrefs, activePreset } = useLauncherPrefs();
  const [isLightTheme, setIsLightTheme] = useState(
    () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light',
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const syncTheme = () => setIsLightTheme(root.dataset.theme === 'light');
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  function handleQuickThemeToggle() {
    updateColorPrefs({ themeMode: isLightTheme ? 'dark' : 'light' });
    if (user.csrf_token) {
      void saveLauncherPreferences(user.csrf_token).catch(() => {});
    }
  }
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(readCollapsedPref);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed));
    } catch {
      // Ignore storage failures
    }
  }, [collapsed]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const currentRoute = ALL_ROUTES.find((r) => r.to === location.pathname);
  const pageTitle = currentRoute?.label ?? 'Homelab OS';
  // The immersive shell hides the rail, so keep the topbar as the way back.
  const showTopbar = activePreset.shell.showTopbar || activePreset.shell.variant === 'immersive';

  function renderNavGroup(title: string, items: NavItem[]) {
    return (
      <div className="space-y-1">
        {!collapsed && (
          <p className="px-3 pb-1 pt-3.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-subtle">
            {title}
          </p>
        )}
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={Boolean(end)}
            title={collapsed ? label : undefined}
            onClick={() => {
              routeSideEffect(to);
              setMobileOpen(false);
            }}
            className={({ isActive }) =>
              `app-nav-link group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all ${
                collapsed ? 'justify-center' : ''
              } ${
                isActive
                  ? 'glow-active-nav text-text'
                  : 'border border-transparent text-muted hover:bg-surface-elevated/80 hover:text-text'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && !collapsed && (
                  <span
                    className="absolute inset-y-2 left-0 w-0.5 rounded-r-full bg-accent"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${isActive ? 'text-accent' : ''}`}
                  strokeWidth={1.6}
                />
                {!collapsed && <span className="truncate">{label}</span>}
              </>
            )}
          </NavLink>
        ))}
      </div>
    );
  }

  const navContent = (
    <div className="flex flex-col gap-0.5 p-3">
      {renderNavGroup('Views', PRIMARY_ROUTES)}
      {renderNavGroup('Operations', OPERATIONS_ROUTES)}
      {renderNavGroup('Workflows', WORKFLOW_ROUTES)}
      {renderNavGroup('Control', ADMIN_ROUTES)}
    </div>
  );

  return (
    <div
      className={`app-shell app-shell--${activePreset.shell.variant} app-shell--${activePreset.shell.density} min-h-screen bg-bg text-text`}
    >
      {/* Desktop / Tablet Collapsible Icon Rail */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-border bg-surface/95 backdrop-blur-md md:flex ${
          collapsed ? 'w-[72px]' : 'w-[244px]'
        } transition-[width] duration-200`}
      >
        <div
          className={`flex h-16 items-center border-b border-border ${
            collapsed ? 'justify-center px-3' : 'gap-2.5 px-4'
          }`}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent/15 border border-accent/30 overflow-hidden">
            {layoutPrefs.brandLogoUrl ? (
              <img src={layoutPrefs.brandLogoUrl} alt="" className="h-5 w-5 object-contain" />
            ) : (
              <Hexagon className="h-4 w-4 text-accent" strokeWidth={1.8} />
            )}
          </div>
          {!collapsed && (
            <>
              <span className="font-semibold tracking-tight text-sm truncate">{layoutPrefs.brandName}</span>
              <span className="ml-auto rounded-md bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] text-muted hairline">
                v3.3.1
              </span>
            </>
          )}
        </div>

        {/* Command Palette Trigger */}
        <div className="border-b border-border p-3">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            title="Search & Jump (Ctrl+K)"
            className={`flex w-full items-center rounded-xl border border-border bg-bg/70 px-3 py-2 text-xs text-muted hover:border-accent/50 hover:text-text transition-colors cursor-pointer ${
              collapsed ? 'justify-center' : 'justify-between gap-2'
            }`}
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-accent" />
              {!collapsed && <span>Search...</span>}
            </span>
            {!collapsed && (
              <kbd className="rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] text-subtle hairline">
                Ctrl K
              </kbd>
            )}
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">{navContent}</div>

        <div className="space-y-2.5 border-t border-border p-3">
          <div
            className={`flex items-center ${
              collapsed ? 'justify-center' : 'justify-between gap-2'
            }`}
          >
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-text">{user.username}</p>
                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-accent">
                  {user.role}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={onLogout}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-2 text-muted hover:bg-surface-elevated hover:text-text cursor-pointer"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
          {!collapsed && (
            <div className="flex items-center gap-2 text-xs text-muted" aria-live="polite">
              <span
                className={`h-2 w-2 rounded-full ${
                  backendHealthy === true
                    ? 'bg-status-online'
                    : backendHealthy === false
                      ? 'bg-status-critical'
                      : 'bg-status-warning animate-pulse'
                }`}
              />
              <span>
                {backendHealthy === true
                  ? 'API connected'
                  : backendHealthy === false
                    ? 'API unreachable'
                    : 'Checking API'}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden w-full items-center justify-center rounded-xl border border-border/60 bg-surface-elevated/50 p-2 text-muted hover:bg-surface-elevated hover:text-text md:flex cursor-pointer"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-surface/95 px-4 backdrop-blur md:hidden">
        <div className="flex items-center gap-2.5">
          <Hexagon className="h-5 w-5 text-accent" strokeWidth={1.6} />
          <span className="font-semibold text-sm">{pageTitle}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Search command palette"
            className="rounded-lg p-2 text-muted hover:bg-surface-elevated hover:text-text"
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((value) => !value)}
            aria-label="Toggle navigation"
            className="rounded-lg p-2 text-muted hover:bg-surface-elevated hover:text-text"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Full Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-20 overflow-y-auto bg-bg/95 pt-14 pb-20 backdrop-blur md:hidden">
          {navContent}
        </div>
      )}

      {/* Main Content Area + Desktop Contextual Topbar */}
      <div
        className={`app-shell-content min-w-0 transition-[padding] duration-200 ${
          collapsed ? 'md:pl-[72px]' : 'md:pl-[244px]'
        }`}
      >
        {showTopbar && (
          <div className="hidden md:flex sticky top-0 z-20 h-14 items-center justify-between border-b border-border bg-bg/85 px-6 backdrop-blur-md">
            <div className="flex items-center gap-2 text-xs text-muted">
              <span className="font-medium text-text">{pageTitle}</span>
              {activePreset.shell.showBreadcrumbs && (
                <>
                  <span>/</span>
                  <span className="font-mono text-[11px]">{location.pathname}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleQuickThemeToggle}
                title={isLightTheme ? 'Switch to Dark theme' : 'Switch to Light theme'}
                aria-label={isLightTheme ? 'Switch to Dark theme' : 'Switch to Light theme'}
                className="rounded-xl border border-border bg-surface p-1.5 text-muted hover:text-text hover:bg-surface-elevated cursor-pointer transition-colors"
              >
                {isLightTheme ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              </button>
              <div className="app-mode-switch flex items-center rounded-xl border border-border bg-surface p-0.5 text-[11px]">
                {PRIMARY_ROUTES.map(({ to, label, compactLabel, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={Boolean(end)}
                    aria-label={label}
                    onClick={() => routeSideEffect(to)}
                    className={({ isActive }) =>
                      `app-mode-switch-link rounded-lg px-2.5 py-1 font-medium transition-colors ${
                        isActive ? 'bg-accent text-[color:var(--color-accent-text)]' : 'text-muted hover:text-text'
                      }`
                    }
                  >
                    {compactLabel ?? label}
                  </NavLink>
                ))}
              </div>
            </div>
          </div>
        )}
        <main className="mx-auto max-w-[1600px] p-4 pb-24 sm:p-6 md:pb-8 lg:p-7">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Glass Dock (Stellar-inspired) */}
      <nav
        aria-label="Mobile quick dock"
        className="fixed bottom-3 inset-x-3 z-30 flex items-center justify-around rounded-2xl border border-border bg-surface/90 p-1.5 shadow-xl backdrop-blur-lg md:hidden"
      >
        <NavLink
          to="/"
          end
          onClick={() => routeSideEffect('/')}
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-medium ${
              isActive ? 'text-accent' : 'text-muted'
            }`
          }
        >
          <Sparkles className="h-4 w-4" />
          <span>App Hub</span>
        </NavLink>
        <NavLink
          to="/console"
          aria-label="Operations Console"
          onClick={() => routeSideEffect('/console')}
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-medium ${
              isActive ? 'text-accent' : 'text-muted'
            }`
          }
        >
          <LayoutDashboard className="h-4 w-4" />
          <span>Ops Console</span>
        </NavLink>
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-medium text-accent"
        >
          <Search className="h-4 w-4" />
          <span>Search</span>
        </button>
        <NavLink
          to="/monitor"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-medium ${
              isActive ? 'text-accent' : 'text-muted'
            }`
          }
        >
          <Activity className="h-4 w-4" />
          <span>Monitor</span>
        </NavLink>
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-medium ${
              isActive ? 'text-accent' : 'text-muted'
            }`
          }
        >
          <Settings className="h-4 w-4" />
          <span>Settings</span>
        </NavLink>
      </nav>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
