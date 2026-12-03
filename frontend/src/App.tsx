import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { AdminPage } from './pages/AdminPage';
import { AssistantPage } from './pages/AssistantPage';
import { AutomationPage } from './pages/AutomationPage';
import { DashboardPage } from './pages/DashboardPage';
import { DockerPage } from './pages/DockerPage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { KioskPage } from './pages/KioskPage';
import { LauncherPage } from './pages/LauncherPage';
import { LoginPage } from './pages/LoginPage';
import { getRouteForViewMode, useLauncherPrefs } from './stores/viewMode';
import { MonitorPage } from './pages/MonitorPage';
import { NetworkPage } from './pages/NetworkPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { PowerPage } from './pages/PowerPage';
import { RunbooksPage } from './pages/RunbooksPage';
import { ServicesPage } from './pages/ServicesPage';
import { SettingsPage } from './pages/SettingsPage';
import { SetupWizardPage } from './pages/SetupWizardPage';
import { StoragePage } from './pages/StoragePage';
import { VirtualizationPage } from './pages/VirtualizationPage';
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
};

function InitialViewRedirect() {
  const { mode } = useLauncherPrefs();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (location.pathname === '/' && mode !== 'launcher') {
      navigate(getRouteForViewMode(mode), { replace: true });
    }
    // Run only once on initial mount so manual navigation to "/" still works
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [systemInfo, setSystemInfo] = useState<SystemInfoResponse | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [authChecked, setAuthChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme === 'light' ? 'light' : 'dark';
    document.documentElement.style.setProperty('--color-accent', settings.accent_color);
  }, [settings.theme, settings.accent_color]);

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
      <SetupWizardPage
        defaultTimezone={systemInfo.timezone}
        onComplete={(createdUser) => {
          setSystemInfo({ ...systemInfo, setup_required: false });
          void handleAuthenticated(createdUser);
        }}
      />
    );
  }

  if (!user && !error) {
    return <LoginPage onLogin={(u) => void handleAuthenticated(u)} />;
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
      <Routes>
        <Route path="/" element={<LauncherPage settings={settings} />} />
        <Route path="/kiosk" element={<KioskPage settings={settings} />} />
        <Route
          path="*"
          element={
            <AppLayout backendHealthy={backendHealthy} user={displayUser} onLogout={handleLogout}>
              <Routes>
                <Route
                  path="/dashboard"
                  element={
                    <DashboardPage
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
            </AppLayout>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
