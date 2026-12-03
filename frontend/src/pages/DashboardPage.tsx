import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Cloud,
  Cpu,
  ExternalLink,
  HardDrive,
  Layers,
  MemoryStick,
  Plus,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import {
  createQuickNote,
  deleteQuickNote,
  fetchDashboardOverview,
  fetchMonitorHosts,
  fetchQuickNotes,
  fetchServices,
  fetchWeather,
  fetchWidgets,
  type MonitorHost,
} from '../services/api';
import { setViewMode } from '../stores/viewMode';
import type {
  AppSettings,
  DashboardOverview,
  HealthResponse,
  QuickNote,
  ServiceItem,
  SystemInfoResponse,
  UserProfile,
  WeatherOut,
  WidgetResult,
} from '../types/system';

interface DashboardPageProps {
  health: HealthResponse | null;
  systemInfo: SystemInfoResponse | null;
  settings: AppSettings;
  user: UserProfile;
  error: string | null;
}

const SHORTCUTS = [
  { to: '/services', label: 'Service Catalog', desc: 'Browse and probe services', icon: Server },
  { to: '/monitor', label: 'Node Monitor', desc: 'CPU, memory, disk & network', icon: Activity },
  { to: '/runbooks', label: 'Runbooks', desc: 'Operational procedures', icon: BookOpen },
  { to: '/settings', label: 'Settings', desc: 'Theme, launcher & preferences', icon: Settings },
  { to: '/admin', label: 'Admin Panel', desc: 'Users, backups & audit logs', icon: ShieldCheck },
];

export function DashboardPage({
  health,
  systemInfo,
  settings,
  user,
  error,
}: DashboardPageProps) {
  const [now, setNow] = useState(() => new Date());
  const [weather, setWeather] = useState<WeatherOut | null>(null);
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [hosts, setHosts] = useState<MonitorHost[]>([]);
  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [favorites, setFavorites] = useState<ServiceItem[]>([]);
  const [widgets, setWidgets] = useState<WidgetResult[]>([]);
  const [noteInput, setNoteInput] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'Escape' && document.activeElement === searchRef.current) {
        setSearchQuery('');
        searchRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (error) return;
    fetchDashboardOverview().then(setOverview).catch(() => {});
    fetchMonitorHosts().then(setHosts).catch(() => {});
    fetchServices({ favorite: true }).then(setFavorites).catch(() => {});
    fetchWidgets().then(setWidgets).catch(() => {});
    if (settings.show_weather_widget) {
      fetchWeather().then(setWeather).catch(() => {});
    }
    if (settings.show_notes_widget) {
      fetchQuickNotes().then(setNotes).catch(() => {});
    }
  }, [
    error,
    settings.show_weather_widget,
    settings.show_notes_widget,
    settings.weather_enabled,
    settings.weather_lat,
    settings.weather_lon,
  ]);

  const canWriteNotes = ['owner', 'admin', 'operator'].includes(user.role);

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (!noteInput.trim() || !canWriteNotes) return;
    setNoteBusy(true);
    setNoteError(null);
    try {
      const created = await createQuickNote(noteInput.trim(), user.csrf_token);
      setNotes((prev) => [created, ...prev]);
      setNoteInput('');
    } catch (err: unknown) {
      setNoteError(err instanceof Error ? err.message : 'Failed to add note');
    } finally {
      setNoteBusy(false);
    }
  }

  async function handleDeleteNote(id: number) {
    if (!canWriteNotes) return;
    try {
      await deleteQuickNote(id, user.csrf_token);
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err: unknown) {
      setNoteError(err instanceof Error ? err.message : 'Failed to delete note');
    }
  }

  let timeStr = '--:--';
  let dateStr = '';
  let hour = now.getHours();
  try {
    timeStr = now.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: settings.timezone,
    });
    dateStr = now.toLocaleDateString(settings.language === 'id' ? 'id-ID' : 'en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: settings.timezone,
    });
    const hStr = now.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      hour12: false,
      timeZone: settings.timezone,
    });
    hour = Number.parseInt(hStr, 10) || hour;
  } catch {
    // Fallback
  }

  const greeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const q = searchQuery.trim().toLowerCase();
  const filteredFavorites = q
    ? favorites.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.group_name.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q),
      )
    : favorites;

  const filteredShortcuts = q
    ? SHORTCUTS.filter(
        (s) => s.label.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q),
      )
    : SHORTCUTS;

  return (
    <div className="space-y-6">
      {/* Modern Hero Banner */}
      <section className="rounded-3xl border border-border bg-gradient-to-br from-surface via-surface to-surface-elevated p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={health?.status === 'ok' ? 'ok' : 'error'}>
              {health?.status === 'ok' ? 'System Healthy' : 'Backend Offline'}
            </Badge>
            <span className="text-xs font-mono text-muted">
              {systemInfo?.version ? `v${systemInfo.version}` : 'v3'} · {settings.timezone}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            {greeting}, <span className="text-accent">{user.username}</span>
          </h1>
          <p className="text-sm text-muted">{dateStr}</p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {settings.show_weather_widget && weather && weather.status === 'ok' && weather.temperature_c !== null && (
            <div className="rounded-2xl border border-border bg-bg/70 px-4 py-3 flex items-center gap-3">
              <Cloud className="h-5 w-5 text-accent" />
              <div>
                <div className="text-base font-bold tabular-nums">
                  {Math.round(weather.temperature_c)}°C
                </div>
                <div className="text-[11px] text-muted">{weather.condition}</div>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-border bg-bg/70 px-5 py-3 text-right">
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums">
              {timeStr}
            </div>
            <Link
              to="/"
              onClick={() => setViewMode('launcher')}
              className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline mt-0.5"
            >
              <Sparkles className="h-3 w-3" />
              <span>Open Launcher</span>
            </Link>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          Backend API unreachable: {error}
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="h-4 w-4 text-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={searchRef}
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter favorite services and shortcuts... (press / to focus)"
          aria-label="Filter favorite services and shortcuts"
          className="w-full rounded-2xl border border-border bg-surface pl-11 pr-4 py-3 text-sm focus:outline-none focus:border-accent"
        />
      </div>

      {/* Bento KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs uppercase tracking-wider text-muted">Services Online</p>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {overview ? `${overview.services_online} / ${overview.services_total}` : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs uppercase tracking-wider text-muted">Hosts Online</p>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {overview ? `${overview.hosts_online} / ${overview.hosts_total}` : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs uppercase tracking-wider text-muted">Active Widgets</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-accent">{widgets.length}</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs uppercase tracking-wider text-muted">Quick Notes</p>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {overview ? overview.notes_count : notes.length}
          </p>
        </div>
      </div>

      {/* Main Bento Grid: Services + Hosts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <Card
            title="Pinned Services"
            subtitle="Quick launch for your starred homelab apps"
            action={
              <Link to="/services" className="text-xs text-accent hover:underline">
                View all
              </Link>
            }
          >
            {filteredFavorites.length === 0 ? (
              <EmptyState
                title={q ? 'No matching services' : 'No pinned services yet'}
                description={
                  q
                    ? 'Try another filter keyword.'
                    : 'Star services in the Service Catalog to pin them here.'
                }
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredFavorites.map((svc) => (
                  <a
                    key={svc.id}
                    href={svc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group rounded-2xl border border-border bg-surface-elevated/60 hover:border-accent/60 p-4 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            svc.last_status === 'up'
                              ? 'bg-emerald-400'
                              : svc.last_status === 'down'
                                ? 'bg-rose-500'
                                : 'bg-slate-500'
                          }`}
                        />
                        <span className="font-medium text-sm truncate group-hover:text-accent">
                          {svc.name}
                        </span>
                      </div>
                      <p className="text-xs text-muted truncate mt-1">
                        {svc.group_name || svc.url}
                      </p>
                    </div>
                    <ExternalLink className="h-4 w-4 text-muted group-hover:text-accent shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </Card>

          {widgets.length > 0 && (
            <Card
              title="Integration Widgets"
              subtitle="Live telemetry from configured adapters"
              action={
                <Link to="/integrations" className="text-xs text-accent hover:underline">
                  Manage
                </Link>
              }
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {widgets.map((w) => (
                  <div
                    key={w.integration_id}
                    className="rounded-2xl border border-border bg-surface-elevated/50 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <Layers className="h-4 w-4 text-accent shrink-0" />
                        <span className="font-semibold text-sm truncate">{w.name}</span>
                      </div>
                      <Badge variant={w.status === 'ok' ? 'ok' : 'error'}>{w.status}</Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {w.metrics.map((m) => (
                        <div key={m.label} className="rounded-xl bg-bg/60 px-3 py-2">
                          <div className="text-[10px] text-muted truncate">{m.label}</div>
                          <div className="text-sm font-bold tabular-nums">{m.value}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* Right Column: Hosts + Quick Notes */}
        <div className="space-y-6">
          <Card
            title="Node Telemetry"
            subtitle="Live host resource usage"
            action={
              <Link to="/monitor" className="text-xs text-accent hover:underline">
                Details
              </Link>
            }
          >
            {hosts.length === 0 ? (
              <p className="text-xs text-muted">No monitored hosts configured.</p>
            ) : (
              <div className="space-y-3">
                {hosts.slice(0, 3).map((h) => (
                  <div
                    key={h.id}
                    className="rounded-2xl border border-border bg-surface-elevated/50 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold truncate">{h.name}</span>
                      <Badge variant={h.latest?.online ? 'ok' : 'error'}>
                        {h.latest?.online ? 'online' : 'offline'}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="rounded-xl bg-bg/60 p-2">
                        <Cpu className="h-3.5 w-3.5 mx-auto text-accent mb-1" />
                        <span className="font-bold tabular-nums">
                          {h.latest?.cpu_pct != null ? `${h.latest.cpu_pct.toFixed(0)}%` : '—'}
                        </span>
                      </div>
                      <div className="rounded-xl bg-bg/60 p-2">
                        <MemoryStick className="h-3.5 w-3.5 mx-auto text-accent mb-1" />
                        <span className="font-bold tabular-nums">
                          {h.latest?.mem_pct != null ? `${h.latest.mem_pct.toFixed(0)}%` : '—'}
                        </span>
                      </div>
                      <div className="rounded-xl bg-bg/60 p-2">
                        <HardDrive className="h-3.5 w-3.5 mx-auto text-accent mb-1" />
                        <span className="font-bold tabular-nums">
                          {h.latest?.disk_pct != null ? `${h.latest.disk_pct.toFixed(0)}%` : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {settings.show_notes_widget && (
            <Card title="Quick Notes" subtitle="Scratchpad synced with homelab">
              <div className="space-y-3">
                {canWriteNotes && (
                  <form onSubmit={handleAddNote} className="flex gap-2">
                    <input
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Add a quick note..."
                      className="flex-1 rounded-xl border border-border bg-bg px-3 py-2 text-xs focus:outline-none focus:border-accent"
                    />
                    <Button type="submit" disabled={noteBusy || !noteInput.trim()}>
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </form>
                )}

                {noteError && <p className="text-xs text-rose-400">{noteError}</p>}

                {notes.length === 0 ? (
                  <p className="text-xs text-muted">No quick notes yet.</p>
                ) : (
                  <ul className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {notes.map((n) => (
                      <li
                        key={n.id}
                        className="rounded-xl border border-border bg-surface-elevated/50 px-3 py-2 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs text-text break-words">{n.content}</p>
                          <p className="text-[10px] text-muted mt-1">{n.author}</p>
                        </div>
                        {canWriteNotes && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteNote(n.id)}
                            aria-label="Delete note"
                            className="p-1 rounded-lg text-muted hover:text-rose-400 cursor-pointer shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Shortcuts */}
      {settings.show_shortcuts_widget && (
        <Card title="Quick Navigation" subtitle="Jump directly to Homelab OS modules">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {filteredShortcuts.map(({ to, label, desc, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                className="rounded-2xl border border-border bg-surface-elevated/50 hover:border-accent/60 p-4 space-y-1.5 transition-colors"
              >
                <Icon className="h-4 w-4 text-accent" />
                <div className="text-sm font-semibold">{label}</div>
                <div className="text-xs text-muted">{desc}</div>
              </Link>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
