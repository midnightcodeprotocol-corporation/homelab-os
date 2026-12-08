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
  Monitor,
  Plus,
  Search,
  Server,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CustomFieldsDrawer } from '../components/CustomFieldsDrawer';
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
import { setViewMode, useLauncherPrefs } from '../stores/viewMode';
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
import { resolveCatalogIcon } from '../utils/icon';

interface ConsolePageProps {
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
  { to: '/settings', label: 'Settings', desc: 'Theme, App Hub & preferences', icon: Settings },
  { to: '/admin', label: 'Admin Panel', desc: 'Users, backups & audit logs', icon: ShieldCheck },
];

function SegmentedMeter({ value, segments = 10 }: { value: number | null | undefined; segments?: number }) {
  const pct = value != null ? Math.max(0, Math.min(100, value)) : 0;
  const filled = Math.round((pct / 100) * segments);
  return (
    <div className="flex items-center gap-1" aria-hidden="true">
      {Array.from({ length: segments }, (_, i) => (
        <span
          key={i}
          className={`h-2 flex-1 rounded-full transition-colors ${
            i < filled
              ? pct > 85
                ? 'bg-status-critical'
                : pct > 65
                  ? 'bg-status-warning'
                  : 'bg-accent'
              : 'bg-surface-elevated'
          }`}
        />
      ))}
    </div>
  );
}

export function ConsolePage({
  health,
  systemInfo,
  settings,
  user,
  error,
}: ConsolePageProps) {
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
  const [failedIcons, setFailedIcons] = useState<Set<number>>(() => new Set());
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const { layoutPrefs, customFields, activePreset } = useLauncherPrefs();

  const isFieldVisible = (key: string) => {
    const found = customFields.find((f) => f.key === key);
    return found ? found.visible : true;
  };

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

  const svcRatio =
    overview && overview.services_total > 0
      ? (overview.services_online / overview.services_total) * 100
      : 0;
  const hostRatio =
    overview && overview.hosts_total > 0
      ? (overview.hosts_online / overview.hosts_total) * 100
      : 0;

  return (
    <div className="space-y-6">
      {/* Tactile Hero Header */}
      <section className="tactile-card pro-grid-surface animate-bento-rise relative overflow-hidden rounded-3xl p-6 sm:p-7">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full opacity-20 blur-3xl"
          style={{ background: 'var(--color-accent)' }}
          aria-hidden="true"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={health?.status === 'ok' ? 'ok' : 'error'}>
                {health?.status === 'ok' ? 'System Healthy' : 'Backend Offline'}
              </Badge>
              <Badge variant="accent">{activePreset.name}</Badge>
              <span className="text-xs font-mono text-muted">
                {systemInfo?.version ? `v${systemInfo.version}` : 'v3.3.1'} · {settings.timezone}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-text">
              {greeting}, <span className="text-accent">{user.username}</span>
            </h1>
            <p className="text-sm text-muted">{dateStr}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {settings.show_weather_widget &&
              weather &&
              weather.status === 'ok' &&
              weather.temperature_c !== null && (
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
              <div className="text-2xl sm:text-3xl font-bold font-telemetry">{timeStr}</div>
              <div className="mt-1 flex items-center justify-end gap-3 text-[11px]">
                <button
                  type="button"
                  onClick={() => setFieldsOpen(true)}
                  className="inline-flex items-center gap-1 text-muted hover:text-text cursor-pointer"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>Fields</span>
                </button>
                <Link
                  to="/"
                  onClick={() => setViewMode('app-hub')}
                  className="inline-flex items-center gap-1 text-accent hover:underline"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>App Hub</span>
                </Link>
                <Link
                  to="/wallboard"
                  onClick={() => setViewMode('wallboard')}
                  className="inline-flex items-center gap-1 text-muted hover:text-text"
                >
                  <Monitor className="h-3 w-3" />
                  <span>Wallboard</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="status-banner-error rounded-2xl p-4 text-sm" role="alert">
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
          placeholder="Filter pinned services and shortcuts... (press / to focus, Ctrl+K for Command Palette)"
          aria-label="Filter pinned services and shortcuts"
          className="w-full rounded-2xl border border-border bg-surface pl-11 pr-4 py-3 text-sm text-text placeholder:text-muted focus:outline-none focus:border-accent"
        />
      </div>

      {/* Bento KPI Strip with Segmented Meters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="tactile-card animate-bento-rise rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              Services Online
            </p>
            <Server className="h-4 w-4 text-accent" />
          </div>
          <p className="text-2xl font-bold tabular-nums">
            {overview ? `${overview.services_online} / ${overview.services_total}` : '—'}
          </p>
          <SegmentedMeter value={svcRatio} />
        </div>

        <div className="tactile-card animate-bento-rise rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-muted">Hosts Online</p>
            <Activity className="h-4 w-4 text-status-info-ink" />
          </div>
          <p className="text-2xl font-bold tabular-nums">
            {overview ? `${overview.hosts_online} / ${overview.hosts_total}` : '—'}
          </p>
          <SegmentedMeter value={hostRatio} />
        </div>

        <div className="tactile-card animate-bento-rise rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              Active Widgets
            </p>
            <Layers className="h-4 w-4 text-accent" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-accent">{widgets.length}</p>
          <p className="text-[11px] text-muted">Live integration adapters</p>
        </div>

        <div className="tactile-card animate-bento-rise rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-muted">Quick Notes</p>
            <BookOpen className="h-4 w-4 text-muted" />
          </div>
          <p className="text-2xl font-bold tabular-nums">
            {overview ? overview.notes_count : notes.length}
          </p>
          <p className="text-[11px] text-muted">Shared homelab scratchpad</p>
        </div>
      </div>

      {/* Main Bento Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <Card
            title="Pinned Services"
            subtitle="Quick launch for your starred homelab apps"
            action={
              <Link to="/services" className="text-xs font-medium text-accent hover:underline">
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
                {filteredFavorites.map((svc) => {
                  const iconUrl = failedIcons.has(svc.id)
                    ? null
                    : resolveCatalogIcon(svc.icon);
                  const initial = svc.name.trim().charAt(0).toUpperCase() || '?';
                  return (
                    <a
                      key={svc.id}
                      href={svc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group tactile-card tactile-card-interactive rounded-2xl bg-surface-elevated/50 p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-xl bg-bg/70 border border-border flex items-center justify-center shrink-0 overflow-hidden">
                          {iconUrl ? (
                            <img
                              src={iconUrl}
                              alt=""
                              className="h-6 w-6 object-contain"
                              loading="lazy"
                              onError={() =>
                                setFailedIcons((prev) => new Set(prev).add(svc.id))
                              }
                            />
                          ) : (
                            <span className="text-sm font-bold text-text">{initial}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2 w-2 rounded-full shrink-0 ${
                                svc.last_status === 'up'
                                  ? 'bg-status-online'
                                  : svc.last_status === 'down'
                                    ? 'bg-status-critical'
                                    : 'bg-subtle'
                              }`}
                            />
                            <span className="font-medium text-sm truncate group-hover:text-accent">
                              {svc.name}
                            </span>
                          </div>
                          <p className="text-xs text-muted truncate mt-0.5 font-mono">
                            {svc.ip_address || svc.group_name || svc.url}
                          </p>
                        </div>
                      </div>
                      <ExternalLink className="h-4 w-4 text-muted group-hover:text-accent shrink-0" />
                    </a>
                  );
                })}
              </div>
            )}
          </Card>

          {widgets.length > 0 && (
            <Card
              title="Integration Widgets"
              subtitle="Live telemetry from configured adapters"
              action={
                <Link
                  to="/integrations"
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Manage
                </Link>
              }
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {widgets.map((w) => (
                  <div
                    key={w.integration_id}
                    className="rounded-2xl border border-border bg-surface-elevated/50 p-4 space-y-3"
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
                        <div key={m.label} className="rounded-xl bg-bg/65 px-3 py-2">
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

        {/* Right Column: Node Telemetry + Quick Notes */}
        <div className="space-y-6">
          <Card
            title="Node Telemetry"
            subtitle="Live host resource usage"
            action={
              <Link to="/monitor" className="text-xs font-medium text-accent hover:underline">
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
                    className="rounded-2xl border border-border bg-surface-elevated/50 p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold truncate">{h.name}</span>
                      <Badge variant={h.latest?.online ? 'ok' : 'error'}>
                        {h.latest?.online ? 'online' : 'offline'}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="rounded-xl bg-bg/65 p-2 space-y-1">
                        <Cpu className="h-3.5 w-3.5 mx-auto text-accent" />
                        <div className="font-bold tabular-nums">
                          {h.latest?.cpu_pct != null ? `${h.latest.cpu_pct.toFixed(0)}%` : '—'}
                        </div>
                        <div className="text-[10px] text-muted">CPU</div>
                      </div>
                      <div className="rounded-xl bg-bg/65 p-2 space-y-1">
                        <MemoryStick className="h-3.5 w-3.5 mx-auto text-accent" />
                        <div className="font-bold tabular-nums">
                          {h.latest?.mem_pct != null ? `${h.latest.mem_pct.toFixed(0)}%` : '—'}
                        </div>
                        <div className="text-[10px] text-muted">RAM</div>
                      </div>
                      <div className="rounded-xl bg-bg/65 p-2 space-y-1">
                        <HardDrive className="h-3.5 w-3.5 mx-auto text-accent" />
                        <div className="font-bold tabular-nums">
                          {h.latest?.disk_pct != null ? `${h.latest.disk_pct.toFixed(0)}%` : '—'}
                        </div>
                        <div className="text-[10px] text-muted">Disk</div>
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
                      aria-label="Quick note"
                      className="flex-1 rounded-xl border border-border bg-bg px-3 py-2 text-xs focus:outline-none focus:border-accent"
                    />
                    <Button
                      type="submit"
                      aria-label="Add note"
                      disabled={noteBusy || !noteInput.trim()}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </form>
                )}

                {noteError && (
                  <p className="status-banner-error rounded-lg px-2.5 py-1.5 text-xs">
                    {noteError}
                  </p>
                )}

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
                            className="p-1 rounded-lg text-muted hover:text-status-critical-ink cursor-pointer shrink-0"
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

      {/* Command Center Live Matrix */}
      {layoutPrefs.consolePreset === 'command-center' && favorites.length > 0 && (
        <Card title="Command Center · Live Status Matrix" subtitle="Compact overview of pinned services">
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
            {favorites.map((svc) => (
              <a
                key={svc.id}
                href={svc.url}
                target="_blank"
                rel="noopener noreferrer"
                className="tactile-card tactile-card-interactive rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <span className="truncate font-medium text-text">{svc.name}</span>
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    svc.last_status === 'up'
                      ? 'bg-[var(--color-status-online)]'
                      : svc.last_status === 'down'
                        ? 'bg-[var(--color-status-critical)]'
                        : 'bg-subtle'
                  }`}
                />
              </a>
            ))}
          </div>
        </Card>
      )}

      {/* Quick Navigation */}
      {settings.show_shortcuts_widget && isFieldVisible('shortcuts') && (
        <Card title="Quick Navigation" subtitle="Jump directly to Homelab OS modules">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {filteredShortcuts.map(({ to, label, desc, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                className="tactile-card tactile-card-interactive rounded-2xl bg-surface-elevated/40 p-4 space-y-1.5"
              >
                <Icon className="h-4 w-4 text-accent" />
                <div className="text-sm font-semibold text-text">{label}</div>
                <div className="text-xs text-muted">{desc}</div>
              </Link>
            ))}
          </div>
        </Card>
      )}

      <CustomFieldsDrawer
        open={fieldsOpen}
        onClose={() => setFieldsOpen(false)}
        csrfToken={user.csrf_token}
        canManageDefinitions={user.role === 'owner' || user.role === 'admin'}
      />
    </div>
  );
}
