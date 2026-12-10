import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Cloud,
  Hexagon,
  Layers,
  Server,
  Sparkles,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import {
  fetchDashboardOverview,
  fetchMonitorHosts,
  fetchServices,
  fetchWeather,
  fetchWidgets,
  type MonitorHost,
} from '../services/api';
import { setViewMode, useLauncherPrefs } from '../stores/viewMode';
import type {
  AppSettings,
  DashboardOverview,
  ServiceItem,
  WeatherOut,
  WidgetResult,
} from '../types/system';

function RingGauge({
  label,
  value,
}: {
  label: string;
  value: number | null | undefined;
}) {
  const pct = value != null ? Math.max(0, Math.min(100, value)) : 0;
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;
  const strokeColor =
    pct > 85
      ? 'var(--color-status-critical)'
      : pct > 65
        ? 'var(--color-status-warning)'
        : 'var(--color-accent)';

  return (
    <div className="flex flex-col items-center gap-1.5 rounded-xl border border-border bg-surface-elevated/45 p-2.5">
      <div className="relative h-14 w-14 flex items-center justify-center">
        <svg className="h-14 w-14 -rotate-90" viewBox="0 0 60 60">
          <circle
            cx="30"
            cy="30"
            r={radius}
            fill="none"
            stroke="var(--color-surface-elevated)"
            strokeWidth="4.5"
          />
          <circle
            cx="30"
            cy="30"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-500"
          />
        </svg>
        <span className="absolute font-telemetry text-xs font-bold">
          {value != null ? `${value.toFixed(0)}%` : '—'}
        </span>
      </div>
      <span className="text-[10px] font-medium uppercase tracking-wider text-muted">{label}</span>
    </div>
  );
}

export function WallboardPage({ settings }: { settings: AppSettings }) {
  const { layoutPrefs, activePreset } = useLauncherPrefs();
  const wallboardLayout = activePreset.layout.wallboard;
  const refreshSec = wallboardLayout?.autoCycleSec ?? 15;
  const showChrome = wallboardLayout?.showChrome ?? true;
  const density = wallboardLayout?.density ?? 'comfortable';
  const [now, setNow] = useState(() => new Date());
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [hosts, setHosts] = useState<MonitorHost[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [widgets, setWidgets] = useState<WidgetResult[]>([]);
  const [weather, setWeather] = useState<WeatherOut | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchDashboardOverview()
        .then((d) => active && setOverview(d))
        .catch(() => {});
      fetchMonitorHosts()
        .then((d) => active && setHosts(d))
        .catch(() => {});
      fetchServices()
        .then((d) => active && setServices(d.filter((s) => !s.is_planned)))
        .catch(() => {});
      fetchWidgets()
        .then((d) => active && setWidgets(d))
        .catch(() => {});
      if (settings.weather_enabled && settings.show_weather_widget) {
        fetchWeather()
          .then((w) => active && setWeather(w.status === 'ok' ? w : null))
          .catch(() => {});
      }
    };
    load();
    const id = window.setInterval(load, refreshSec * 1000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [settings.weather_enabled, settings.show_weather_widget, refreshSec]);

  let timeStr = '--:--:--';
  let dateStr = '';
  try {
    timeStr = now.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone: settings.timezone,
    });
    dateStr = now.toLocaleDateString('en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: settings.timezone,
    });
  } catch {
    // Fallback
  }

  const totalAlerts = hosts.reduce((sum, h) => sum + h.alerts.length, 0);

  return (
    <div
      className={`wallboard-root wallboard-density-${density} min-h-screen bg-bg pro-grid-surface text-text p-5 sm:p-8 flex flex-col gap-6`}
    >
      {/* Pro-Instrument NOC Wallboard Header */}
      <header className="tactile-card rounded-2xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-accent/15 border border-accent/35 flex items-center justify-center">
            <Hexagon className="h-6 w-6 text-accent" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-semibold tracking-tight">{layoutPrefs.brandName} · Wallboard</h1>
              {showChrome && (
                <>
                  <Badge variant="accent">{activePreset.name}</Badge>
                  <span className="status-banner-ok inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-status-online animate-pulse" />
                    LIVE · {refreshSec}s
                  </span>
                </>
              )}
            </div>
            {showChrome && (
              <p className="text-xs text-muted mt-0.5">Read-only operations wallboard</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-5">
          {weather && weather.temperature_c !== null && (
            <div className="hidden sm:flex items-center gap-2.5 rounded-xl bg-surface-elevated border border-border px-3.5 py-2">
              <Cloud className="h-4 w-4 text-accent" />
              <div className="text-xs">
                <span className="font-semibold tabular-nums">
                  {Math.round(weather.temperature_c)}°C
                </span>
                <span className="text-muted ml-1.5">{weather.condition}</span>
              </div>
            </div>
          )}
          <div className="text-right">
            <div className="text-3xl sm:text-4xl font-bold font-telemetry tracking-tight">
              {timeStr}
            </div>
            <div className="text-xs text-muted">{dateStr}</div>
          </div>
        </div>
      </header>

      {/* Precision KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="tactile-card rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">Services Online</p>
            <p className="mt-1.5 text-3xl font-bold font-telemetry">
              {overview ? `${overview.services_online}/${overview.services_total}` : '—'}
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl status-banner-ok flex items-center justify-center">
            <Server className="h-5 w-5" />
          </div>
        </div>

        <div className="tactile-card rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">Nodes Online</p>
            <p className="mt-1.5 text-3xl font-bold font-telemetry">
              {overview ? `${overview.hosts_online}/${overview.hosts_total}` : '—'}
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl border border-border bg-surface-elevated flex items-center justify-center text-status-info-ink">
            <Activity className="h-5 w-5" />
          </div>
        </div>

        <div className="tactile-card rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">Active Alerts</p>
            <p
              className={`mt-1.5 text-3xl font-bold font-telemetry ${
                totalAlerts > 0 ? 'text-status-critical-ink' : 'text-accent'
              }`}
            >
              {totalAlerts}
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl status-banner-warn flex items-center justify-center">
            <AlertTriangle className="h-5 w-5" />
          </div>
        </div>

        <div className="tactile-card rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">Integrations</p>
            <p className="mt-1.5 text-3xl font-bold font-telemetry">{widgets.length}</p>
          </div>
          <div className="h-10 w-10 rounded-xl border border-accent/30 bg-accent/10 flex items-center justify-center text-accent">
            <Layers className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Infrastructure Telemetry Rings */}
      {hosts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Infrastructure Telemetry
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {hosts.map((h) => (
              <div key={h.id} className="tactile-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                        h.latest?.online ? 'bg-status-online' : 'bg-status-critical'
                      }`}
                    />
                    <span className="text-base font-semibold truncate">{h.name}</span>
                  </div>
                  <Badge variant={h.latest?.online ? 'ok' : 'error'}>
                    {h.latest?.online ? 'ONLINE' : 'OFFLINE'}
                  </Badge>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <RingGauge label="CPU" value={h.latest?.cpu_pct} />
                  <RingGauge label="Memory" value={h.latest?.mem_pct} />
                  <RingGauge label="Storage" value={h.latest?.disk_pct} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Services Status Matrix */}
      {layoutPrefs.wallboardPreset !== 'ambient-minimal' && services.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Service Matrix
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {services.slice(0, 18).map((svc) => (
              <div
                key={svc.id}
                className="tactile-card rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <span className="text-xs font-medium truncate">{svc.name}</span>
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    svc.last_status === 'up'
                      ? 'bg-status-online'
                      : svc.last_status === 'down'
                        ? 'bg-status-critical'
                        : 'bg-subtle'
                  }`}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Integration Widgets */}
      {layoutPrefs.wallboardPreset !== 'ambient-minimal' && widgets.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Service Widgets
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {widgets.map((w) => (
              <div key={w.integration_id} className="tactile-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm truncate">{w.name}</span>
                  <Badge variant={w.status === 'ok' ? 'ok' : 'error'}>{w.status}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {w.metrics.map((m) => (
                    <div key={m.label} className="rounded-xl bg-surface-elevated px-2.5 py-1.5">
                      <div className="text-[10px] text-muted truncate">{m.label}</div>
                      <div className="text-sm font-bold tabular-nums">{m.value}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <footer className="mt-auto pt-4 flex items-center justify-between gap-3">
        <Link
          to="/"
          onClick={() => setViewMode('app-hub')}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-xs text-muted hover:text-text"
        >
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          <span>App Hub</span>
        </Link>
        <Link
          to="/console"
          onClick={() => setViewMode('console')}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-xs text-muted hover:text-text"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Exit to Operations Console</span>
        </Link>
      </footer>
    </div>
  );
}
