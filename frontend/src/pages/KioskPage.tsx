import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Cloud,
  Cpu,
  HardDrive,
  Hexagon,
  Layers,
  MemoryStick,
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
import { setViewMode } from '../stores/viewMode';
import type {
  AppSettings,
  DashboardOverview,
  ServiceItem,
  WeatherOut,
  WidgetResult,
} from '../types/system';

function MetricBar({ label, value }: { label: string; value: number | null | undefined }) {
  const pct = value != null ? Math.max(0, Math.min(100, value)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-muted">{label}</span>
        <span className="font-mono font-semibold tabular-nums">
          {value != null ? `${value.toFixed(0)}%` : '—'}
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-surface-elevated overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${
            pct > 85 ? 'bg-rose-500' : pct > 65 ? 'bg-amber-400' : 'bg-accent'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function KioskPage({ settings }: { settings: AppSettings }) {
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
    const id = window.setInterval(load, 15_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [settings.weather_enabled, settings.show_weather_widget]);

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
    <div className="min-h-screen bg-bg text-text p-5 sm:p-8 flex flex-col gap-6">
      {/* Top NOC Wallboard Header */}
      <header className="rounded-2xl border border-border bg-surface/90 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center">
            <Hexagon className="h-6 w-6 text-accent" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-semibold tracking-tight">Homelab OS</h1>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                KIOSK LIVE · 15s
              </span>
            </div>
            <p className="text-xs text-muted mt-0.5">Read-only operations wallboard</p>
          </div>
        </div>

        <div className="flex items-center gap-6">
          {weather && weather.temperature_c !== null && (
            <div className="hidden sm:flex items-center gap-2.5 rounded-xl bg-surface-elevated border border-border px-3.5 py-2">
              <Cloud className="h-4 w-4 text-accent" />
              <div className="text-xs">
                <span className="font-semibold">{Math.round(weather.temperature_c)}°C</span>
                <span className="text-muted ml-1.5">{weather.condition}</span>
              </div>
            </div>
          )}
          <div className="text-right">
            <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums tracking-tight">
              {timeStr}
            </div>
            <div className="text-xs text-muted">{dateStr}</div>
          </div>
        </div>
      </header>

      {/* Bento KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-border bg-surface p-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">Services Online</p>
            <p className="mt-1.5 text-3xl font-bold tabular-nums">
              {overview ? `${overview.services_online}/${overview.services_total}` : '—'}
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
            <Server className="h-5 w-5 text-emerald-400" />
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">Nodes Online</p>
            <p className="mt-1.5 text-3xl font-bold tabular-nums">
              {overview ? `${overview.hosts_online}/${overview.hosts_total}` : '—'}
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center">
            <Activity className="h-5 w-5 text-sky-400" />
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">Active Alerts</p>
            <p
              className={`mt-1.5 text-3xl font-bold tabular-nums ${
                totalAlerts > 0 ? 'text-rose-400' : 'text-accent'
              }`}
            >
              {totalAlerts}
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
            <AlertTriangle className="h-5 w-5 text-amber-400" />
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">Integrations</p>
            <p className="mt-1.5 text-3xl font-bold tabular-nums">{widgets.length}</p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center">
            <Layers className="h-5 w-5 text-accent" />
          </div>
        </div>
      </div>

      {/* Infrastructure Telemetry */}
      {hosts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Infrastructure Telemetry
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {hosts.map((h) => (
              <div
                key={h.id}
                className="rounded-2xl border border-border bg-surface p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                        h.latest?.online ? 'bg-emerald-400' : 'bg-rose-500'
                      }`}
                    />
                    <span className="text-base font-semibold truncate">{h.name}</span>
                  </div>
                  <Badge variant={h.latest?.online ? 'ok' : 'error'}>
                    {h.latest?.online ? 'ONLINE' : 'OFFLINE'}
                  </Badge>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-3.5 w-3.5 text-muted shrink-0" />
                    <div className="flex-1">
                      <MetricBar label="CPU" value={h.latest?.cpu_pct} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <MemoryStick className="h-3.5 w-3.5 text-muted shrink-0" />
                    <div className="flex-1">
                      <MetricBar label="Memory" value={h.latest?.mem_pct} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <HardDrive className="h-3.5 w-3.5 text-muted shrink-0" />
                    <div className="flex-1">
                      <MetricBar label="Storage" value={h.latest?.disk_pct} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Services Matrix */}
      {services.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Service Matrix
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {services.slice(0, 18).map((svc) => (
              <div
                key={svc.id}
                className="rounded-xl border border-border bg-surface px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <span className="text-xs font-medium truncate">{svc.name}</span>
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    svc.last_status === 'up'
                      ? 'bg-emerald-400'
                      : svc.last_status === 'down'
                        ? 'bg-rose-500'
                        : 'bg-slate-500'
                  }`}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Integration Widgets */}
      {widgets.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Service Widgets
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {widgets.map((w) => (
              <div
                key={w.integration_id}
                className="rounded-2xl border border-border bg-surface p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm truncate">{w.name}</span>
                  <Badge variant={w.status === 'ok' ? 'ok' : 'error'}>{w.status}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {w.metrics.map((m) => (
                    <div key={m.label} className="rounded-lg bg-surface-elevated px-2.5 py-1.5">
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
          onClick={() => setViewMode('launcher')}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-xs text-muted hover:text-text"
        >
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          <span>Launcher View</span>
        </Link>
        <Link
          to="/dashboard"
          onClick={() => setViewMode('classic')}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-xs text-muted hover:text-text"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Exit to Classic</span>
        </Link>
      </footer>
    </div>
  );
}
