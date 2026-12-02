import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Hexagon } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import {
  fetchDashboardOverview,
  fetchMonitorHosts,
  fetchWidgets,
  type MonitorHost,
} from '../services/api';
import type { AppSettings, DashboardOverview, WidgetResult } from '../types/system';

export function KioskPage({ settings }: { settings: AppSettings }) {
  const [now, setNow] = useState(() => new Date());
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [hosts, setHosts] = useState<MonitorHost[]>([]);
  const [widgets, setWidgets] = useState<WidgetResult[]>([]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const load = () => {
      fetchDashboardOverview().then(setOverview).catch(() => {});
      fetchMonitorHosts().then(setHosts).catch(() => {});
      fetchWidgets().then(setWidgets).catch(() => {});
    };
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, []);

  let timeStr = '--:--';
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

  return (
    <div className="min-h-screen bg-bg text-text p-6 sm:p-10 flex flex-col gap-8">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Hexagon className="h-8 w-8 text-accent" />
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Homelab OS · Kiosk</h1>
            <p className="text-xs text-muted">Read-only wall display · Auto-refresh 15s</p>
          </div>
        </div>
        <div className="text-right">
          <div className="text-3xl sm:text-5xl font-bold font-mono">{timeStr}</div>
          <div className="text-xs text-muted">{dateStr}</div>
        </div>
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-border bg-surface p-6">
          <p className="text-xs uppercase tracking-wider text-muted">Services Online</p>
          <p className="mt-2 text-4xl font-bold">
            {overview ? `${overview.services_online} / ${overview.services_total}` : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-6">
          <p className="text-xs uppercase tracking-wider text-muted">Hosts Online</p>
          <p className="mt-2 text-4xl font-bold">
            {overview ? `${overview.hosts_online} / ${overview.hosts_total}` : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-6">
          <p className="text-xs uppercase tracking-wider text-muted">Active Alerts</p>
          <p className="mt-2 text-4xl font-bold text-accent">
            {hosts.reduce((sum, h) => sum + h.alerts.length, 0)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-6">
          <p className="text-xs uppercase tracking-wider text-muted">Widgets Active</p>
          <p className="mt-2 text-4xl font-bold">{widgets.length}</p>
        </div>
      </div>

      {hosts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm uppercase tracking-wider text-muted">Infrastructure Hosts</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {hosts.map((h) => (
              <div
                key={h.id}
                className="rounded-2xl border border-border bg-surface p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg font-semibold">{h.name}</span>
                  <Badge variant={h.latest?.online ? 'ok' : 'error'}>
                    {h.latest?.online ? 'ONLINE' : 'OFFLINE'}
                  </Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-sm">
                  <div className="rounded-xl bg-surface-elevated p-2">
                    <div className="text-[10px] text-muted">CPU</div>
                    <div className="font-bold">
                      {h.latest?.cpu_pct != null ? `${h.latest.cpu_pct.toFixed(0)}%` : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-surface-elevated p-2">
                    <div className="text-[10px] text-muted">RAM</div>
                    <div className="font-bold">
                      {h.latest?.mem_pct != null ? `${h.latest.mem_pct.toFixed(0)}%` : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-surface-elevated p-2">
                    <div className="text-[10px] text-muted">DISK</div>
                    <div className="font-bold">
                      {h.latest?.disk_pct != null ? `${h.latest.disk_pct.toFixed(0)}%` : '—'}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {widgets.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm uppercase tracking-wider text-muted">Service Widgets</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {widgets.map((w) => (
              <div key={w.integration_id} className="rounded-2xl border border-border bg-surface p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{w.name}</span>
                  <Badge variant={w.status === 'ok' ? 'ok' : 'error'}>{w.status}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {w.metrics.map((m) => (
                    <div key={m.label} className="rounded-lg bg-surface-elevated px-2.5 py-1.5">
                      <div className="text-[10px] text-muted">{m.label}</div>
                      <div className="text-sm font-bold">{m.value}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <footer className="mt-auto pt-4 flex justify-end">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-xs text-muted hover:text-text"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Exit Kiosk</span>
        </Link>
      </footer>
    </div>
  );
}
