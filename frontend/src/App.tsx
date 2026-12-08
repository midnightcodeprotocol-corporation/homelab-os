import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { LegacyRedirect } from './components/LegacyRedirect';
import { getModeForPath, getModeRoute, LEGACY_ROUTES } from './config/modes';
import { AppLayout } from './layouts/AppLayout';
import { applyPresetRuntime, buildPresetRuntime, resolveThemeName } from './presets/runtime.ts';
import {
  hydrateLauncherPreferences,
  setViewMode,
  useLauncherPrefs,
} from './stores/viewMode';

const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const AppHubPage = lazy(() => import('./pages/AppHubPage').then((m) => ({ default: m.AppHubPage })));
const AssistantPage = lazy(() => import('./pages/AssistantPage').then((m) => ({ default: m.AssistantPage })));
const AutomationPage = lazy(() => import('./pages/AutomationPage').then((m) => ({ default: m.AutomationPage })));
const ConsolePage = lazy(() => import('./pages/ConsolePage').then((m) => ({ default: m.ConsolePage })));
const DockerPage = lazy(() => import('./pages/DockerPage').then((m) => ({ default: m.DockerPage })));
const IntegrationsPage = lazy(() => import('./pages/IntegrationsPage').then((m) => ({ default: m.IntegrationsPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const MonitorPage = lazy(() => import('./pages/MonitorPage').then((m) => ({ default: m.MonitorPage })));
const NetworkPage = lazy(() => import('./pages/NetworkPage').then((m) => ({ default: m.NetworkPage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const PowerPage = lazy(() => import('./pages/PowerPage').then((m) => ({ default: m.PowerPage })));
const RunbooksPage = lazy(() => import('./pages/RunbooksPage').then((m) => ({ default: m.RunbooksPage })));
const ServicesPage = lazy(() => import('./pages/ServicesPage').then((m) => ({ default: m.ServicesPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const SetupWizardPage = lazy(() => import('./pages/SetupWizardPage').then((m) => ({ default: m.SetupWizardPage })));
const StoragePage = lazy(() => import('./pages/StoragePage').then((m) => ({ default: m.StoragePage })));
const VirtualizationPage = lazy(() => import('./pages/VirtualizationPage').then((m) => ({ default: m.VirtualizationPage })));
const WallboardPage = lazy(() => import('./pages/WallboardPage').then((m) => ({ default: m.WallboardPage })));

function PageFallback() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center text-sm text-muted" role="status" aria-live="polite">
      Loading module...
    </div>
  );
}
import {
  fetchHealth,
  fetchMe,
  fetchSettings,
  fetchSystemInfo,
  submitLogout,
} from './services/api';
import type {
  AppSettings,
  HealthResponse,
  SystemInfoResponse,
  UserProfile,
} from './types/system';

function AppHubTutorial() {
  const [step, setStep] = useState(0);
  const tips = [
    ['Welcome to your App Hub', 'Use the search bar to find services, then open them without leaving your workspace.'],
    ['Make it yours', 'Open Settings to place widgets in the left, center, right, or not-displayed panels, and customize your brand & layout.'],
    ['Keep a safe copy', 'Admin Panel → Backup & Restore lets you export, download, import, and restore non-secret configuration.'],
  ];
  function dismiss() {
    window.localStorage.setItem('homelab_os_tutorial_dismissed_v1', 'true');
    window.localStorage.setItem('homelab_os_tutorial_pending_v1', 'false');
    window.dispatchEvent(new Event('homelab-tutorial-dismissed'));
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const [title, copy] = tips[step];
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="tutorial-title" className="tactile-card animate-modal-pop w-full max-w-md rounded-3xl p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <span className="rounded-full border border-accent/35 bg-accent/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
            Quick tour {step + 1}/{tips.length}
          </span>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close tutorial"
            className="rounded-lg px-2 py-1 text-xs font-medium text-muted hover:bg-surface-elevated hover:text-text cursor-pointer"
          >
            Close
          </button>
        </div>
        <h2 id="tutorial-title" className="text-xl font-semibold text-text">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-muted">{copy}</p>
        <div className="mt-6 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={dismiss}
            className="rounded-xl px-3 py-2 text-xs font-medium text-muted hover:bg-surface-elevated hover:text-text cursor-pointer"
          >
            Skip tutorial
          </button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((v) => v - 1)}
                className="rounded-xl border border-border bg-surface-elevated px-3.5 py-2 text-xs font-medium text-text hover:bg-surface cursor-pointer"
              >
                Back
              </button>
            )}
            <button
              type="button"
              onClick={() => (step === tips.length - 1 ? dismiss() : setStep((value) => value + 1))}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-[color:var(--color-accent-text)] hover:opacity-90 cursor-pointer"
            >
              {step === tips.length - 1 ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const DEFAULT_SETTINGS: AppSettings = {
  timezone: 'Asia/Jakarta',
  language: 'en',
  theme: 'dark',
  accent_color: '#c8f560',
  weather_enabled: false,
  weather_provider: 'open-meteo',
  weather_location: '',
  weather_lat: null,
  weather_lon: null,
  show_weather_widget: true,
  show_notes_widget: true,
  show_shortcuts_widget: true,
  tutorial_enabled: true,
};

function InitialViewRedirect() {
  const { mode } = useLauncherPrefs();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (location.pathname === '/' && mode !== 'app-hub') {
      navigate(getModeRoute(mode), { replace: true });
    }
    // Run only once on initial mount so manual navigation to "/" still works
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}

function RouteModeSync() {
  const location = useLocation();

  useEffect(() => {
    const nextMode = getModeForPath(location.pathname);
    if (nextMode) setViewMode(nextMode);
  }, [location.pathname]);

  return null;
}

export function App() {
  const {
    mode,
    colorPrefs,
    devicePerformance,
    effectivePerformancePrefs,
    activePreset,
  } = useLauncherPrefs();
  const perfPrefs = useMemo(
    () => ({
      lowPerformance: effectivePerformancePrefs.lowPerformance,
      disableBlur: effectivePerformancePrefs.disableBlur,
      disableTransitions: effectivePerformancePrefs.disableTransitions,
      disablePulse: effectivePerformancePrefs.disablePulse,
    }),
    [
      effectivePerformancePrefs.lowPerformance,
      effectivePerformancePrefs.disableBlur,
      effectivePerformancePrefs.disableTransitions,
      effectivePerformancePrefs.disablePulse,
    ],
  );
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [systemInfo, setSystemInfo] = useState<SystemInfoResponse | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [authChecked, setAuthChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  const [reduceMotion, setReduceMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [tutorialDismissed, setTutorialDismissed] = useState(() => {
    try {
      return window.localStorage.getItem('homelab_os_tutorial_dismissed_v1') === 'true' ||
        window.localStorage.getItem('homelab_os_tutorial_pending_v1') !== 'true';
    } catch { return true; }
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const colorQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onColor = () => setSystemTheme(colorQuery.matches ? 'dark' : 'light');
    const onMotion = () => setReduceMotion(motionQuery.matches);
    colorQuery.addEventListener('change', onColor);
    motionQuery.addEventListener('change', onMotion);
    return () => {
      colorQuery.removeEventListener('change', onColor);
      motionQuery.removeEventListener('change', onMotion);
    };
  }, []);

  const themeName = resolveThemeName(colorPrefs.themeMode, settings.theme, systemTheme);

  const presetRuntime = useMemo(
    () =>
      buildPresetRuntime({
        preset: activePreset,
        mode,
        theme: themeName,
        colorPrefs,
        performance: perfPrefs,
        reduceMotion,
      }),
    [
      activePreset,
      mode,
      themeName,
      colorPrefs,
      perfPrefs,
      reduceMotion,
    ],
  );

  useEffect(() => {
    applyPresetRuntime(presetRuntime);
    const root = document.documentElement;
    root.dataset.theme = themeName;
    root.dataset.perfLow = String(perfPrefs.lowPerformance);
    root.dataset.perfNoBlur = String(perfPrefs.lowPerformance || perfPrefs.disableBlur);
    root.dataset.perfNoTransitions = String(
      perfPrefs.lowPerformance || perfPrefs.disableTransitions,
    );
    root.dataset.perfNoPulse = String(perfPrefs.lowPerformance || perfPrefs.disablePulse);
  }, [presetRuntime, themeName, perfPrefs]);

  useEffect(() => {
    if (devicePerformance.enabled) {
      // Device-only overrides never leave this browser.
      document.documentElement.dataset.perfDevice = 'true';
    } else {
      delete document.documentElement.dataset.perfDevice;
    }
  }, [devicePerformance.enabled]);

  useEffect(() => {
    if (user) {
      void hydrateLauncherPreferences(user.csrf_token);
    }
  }, [user]);

  useEffect(() => {
    const dismiss = () => setTutorialDismissed(true);
    const show = () => setTutorialDismissed(false);
    window.addEventListener('homelab-tutorial-dismissed', dismiss);
    window.addEventListener('homelab-tutorial-show', show);
    return () => {
      window.removeEventListener('homelab-tutorial-dismissed', dismiss);
      window.removeEventListener('homelab-tutorial-show', show);
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const [h, info] = await Promise.all([fetchHealth(), fetchSystemInfo()]);
        if (!active) return;
        setHealth(h);
        setSystemInfo(info);
        setError(null);
        if (!info.setup_required) {
          try {
            const me = await fetchMe();
            if (!active) return;
            setUser(me);
            const loadedSettings = await fetchSettings();
            if (active) setSettings(loadedSettings);
          } catch {
            if (active) setUser(null);
          }
        }
      } catch (err: unknown) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unknown error');
      } finally {
        if (active) setAuthChecked(true);
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    if (!user) return;
    try {
      await submitLogout(user.csrf_token);
    } finally {
      setUser(null);
    }
  }

  async function handleAuthenticated(loggedInUser: UserProfile) {
    setUser(loggedInUser);
    try {
      const loaded = await fetchSettings();
      setSettings(loaded);
    } catch {
      // Keep defaults if settings fetch fails
    }
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-bg text-muted flex items-center justify-center text-sm">
        Connecting to Homelab OS...
      </div>
    );
  }

  if (systemInfo?.setup_required) {
    return (
      <Suspense fallback={<PageFallback />}>
        <SetupWizardPage
          defaultTimezone={systemInfo.timezone}
          onComplete={(createdUser) => {
            setSystemInfo({ ...systemInfo, setup_required: false });
            void handleAuthenticated(createdUser);
          }}
        />
      </Suspense>
    );
  }

  if (!user && !error) {
    return (
      <Suspense fallback={<PageFallback />}>
        <LoginPage onLogin={(u) => void handleAuthenticated(u)} />
      </Suspense>
    );
  }

  const backendHealthy = health ? health.status === 'ok' : error ? false : null;
  const displayUser: UserProfile = user ?? {
    id: 0,
    username: 'offline',
    role: 'viewer',
    csrf_token: '',
  };

  return (
    <BrowserRouter>
      <InitialViewRedirect />
      <RouteModeSync />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<AppHubPage settings={settings} user={user} version={systemInfo?.version} />} />
          <Route path="/wallboard" element={<WallboardPage settings={settings} />} />
          {Object.entries(LEGACY_ROUTES).map(([from, to]) => (
            <Route key={from} path={from} element={<LegacyRedirect to={to} />} />
          ))}
          <Route
            path="*"
            element={
              <AppLayout backendHealthy={backendHealthy} user={displayUser} onLogout={handleLogout}>
                <Suspense fallback={<PageFallback />}>
                  <Routes>
                    <Route
                      path="/console"
                      element={
                        <ConsolePage
                          health={health}
                          systemInfo={systemInfo}
                          settings={settings}
                          user={displayUser}
                          error={error}
                        />
                      }
                    />
                    <Route
                      path="/settings"
                      element={
                        <SettingsPage
                          settings={settings}
                          user={displayUser}
                          onUpdated={(next) => setSettings(next)}
                        />
                      }
                    />
                    <Route path="/services" element={<ServicesPage user={displayUser} />} />
                    <Route path="/integrations" element={<IntegrationsPage user={displayUser} />} />
                    <Route path="/monitor" element={<MonitorPage user={displayUser} />} />
                    <Route path="/virtualization" element={<VirtualizationPage user={displayUser} />} />
                    <Route path="/docker" element={<DockerPage user={displayUser} />} />
                    <Route path="/storage" element={<StoragePage />} />
                    <Route path="/network" element={<NetworkPage user={displayUser} />} />
                    <Route path="/power" element={<PowerPage user={displayUser} />} />
                    <Route path="/runbooks" element={<RunbooksPage user={displayUser} />} />
                    <Route path="/notifications" element={<NotificationsPage user={displayUser} />} />
                    <Route path="/automation" element={<AutomationPage user={displayUser} />} />
                    <Route path="/assistant" element={<AssistantPage user={displayUser} />} />
                    <Route path="/admin" element={<AdminPage user={displayUser} />} />
                  </Routes>
                </Suspense>
              </AppLayout>
            }
          />
        </Routes>
      </Suspense>
      {user && !tutorialDismissed && <AppHubTutorial />}
    </BrowserRouter>
  );
}

export default App;
