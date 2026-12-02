import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Cloud,
  Plus,
  Search,
  Server,
  Settings,
  ShieldCheck,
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
  fetchQuickNotes,
  fetchServices,
  fetchWeather,
  fetchWidgets,
} from '../services/api';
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
  { to: '/settings', label: 'Settings', desc: 'Theme, weather & preferences', icon: Settings },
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
  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [favorites, setFavorites] = useState<ServiceItem[]>([]);
  const [widgets, setWidgets] = useState<WidgetResult[]>([]);
  const [noteInput, setNoteInput] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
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
    fetchServices({ favorite: true }).then(setFavorites).catch(() => {});
    fetchWidgets().then(setWidgets).catch(() => {});
    if (settings.show_weather_widget) {
      fetchWeather().then(setWeather).catch(() => {});
    }
    if (settings.show_notes_widget) {
      fetchQuickNotes().then(setNotes).catch(() => {});
    }
  }, [error, settings.show_weather_widget, settings.show_notes_widget, settings.weather_enabled, settings.weather_lat, settings.weather_lon]);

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
    // Fallback to browser timezone if invalid timezone string
  }

  const greeting =
    hour < 11
      ? 'Good morning'
      : hour < 15
        ? 'Good afternoon'
        : hour < 18
          ? 'Good evening'
          : 'Good night';

  const filteredShortcuts = SHORTCUTS.filter(
    (s) =>
      !searchQuery.trim() ||
      s.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.desc.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      {/* Hero: Clock, Greeting & Weather */}
      <div className="rounded-2xl border border-border bg-surface p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-accent">
            {greeting}, {user.username}
          </p>
          <div className="mt-1 text-4xl sm:text-5xl font-bold tracking-tight font-mono">
            {timeStr}
          </div>
          <p className="mt-1 text-sm text-muted">
            {dateStr} · {settings.timezone}
          </p>
        </div>

        {settings.show_weather_widget && (
          <div className="flex items-center gap-4 rounded-xl border border-border bg-surface-elevated px-4 py-3 self-start lg:self-auto">
            <Cloud className="h-7 w-7 text-accent shrink-0" />
            {weather?.status === 'ok' && weather.temperature_c !== null ? (
              <div>
                <div className="text-2xl font-semibold">
                  {Math.round(weather.temperature_c)}°C
                </div>
                <div className="text-xs text-muted">
                  {weather.condition} · {weather.location}
                </div>
              </div>
            ) : (
              <div>
                <div className="text-sm font-medium">
                  {weather?.status === 'error'
                    ? 'Weather unavailable'
                    : 'Weather not configured'}
                </div>
                <Link to="/settings" className="text-xs text-accent hover:underline">
                  Configure Open-Meteo in Settings →
                </Link>
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          Backend API unreachable: {error}.
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          ref={searchRef}
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Quick search modules and shortcuts... (press /)"
          className="w-full rounded-xl border border-border bg-surface pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-accent"
        />
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <p className="text-xs uppercase tracking-wider text-muted">API Health</p>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-xl font-semibold">
              {health ? health.status.toUpperCase() : 'OFFLINE'}
            </span>
            <Badge variant={health ? 'ok' : 'error'}>
              {health?.database ?? 'disconnected'}
            </Badge>
          </div>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wider text-muted">Services</p>
          <p className="mt-2 text-xl font-semibold">
            {overview ? `${overview.services_online} / ${overview.services_total}` : '0 / 0'}
          </p>
          <p className="text-xs text-muted mt-0.5">
            <Link to="/services" className="text-accent hover:underline">
              Open Service Catalog →
            </Link>
          </p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wider text-muted">Quick Notes</p>
          <p className="mt-2 text-xl font-semibold">{overview?.notes_count ?? notes.length}</p>
          <p className="text-xs text-muted mt-0.5">Stored in {systemInfo?.database_backend ?? 'db'}</p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wider text-muted">Audit Events</p>
          <p className="mt-2 text-xl font-semibold">{overview?.audit_events_count ?? 0}</p>
          <p className="text-xs text-muted mt-0.5">Security &amp; ops trail</p>
        </Card>
      </div>

      {/* Favorite Services */}
      {favorites.length > 0 && (
        <Card
          title="Favorite Services"
          subtitle="Pinned from your Service Catalog"
          action={
            <Link to="/services" className="text-xs text-accent hover:underline">
              View all →
            </Link>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {favorites.map((svc) => (
              <a
                key={svc.id}
                href={svc.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-xl border border-border bg-surface-elevated/60 p-3 hover:border-accent/50 transition-colors"
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                    svc.last_status === 'up'
                      ? 'bg-emerald-400'
                      : svc.last_status === 'down'
                        ? 'bg-rose-500'
                        : 'bg-amber-400'
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{svc.name}</p>
                  <p className="text-[11px] text-muted truncate">{svc.group_name}</p>
                </div>
              </a>
            ))}
          </div>
        </Card>
      )}

      {/* Integration Widgets */}
      {widgets.length > 0 && (
        <Card
          title="Integration Widgets"
          subtitle="Live metrics from enabled adapters"
          action={
            <Link to="/integrations" className="text-xs text-accent hover:underline">
              Manage →
            </Link>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {widgets.map((w) => (
              <div
                key={w.integration_id}
                className="rounded-xl border border-border bg-surface-elevated/60 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium truncate">{w.name}</span>
                  <Badge variant={w.status === 'ok' ? 'ok' : 'error'}>{w.status}</Badge>
                </div>
                {w.status === 'ok' && w.metrics.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2">
                    {w.metrics.map((m) => (
                      <div key={m.label} className="rounded-lg bg-bg/60 px-2.5 py-1.5">
                        <div className="text-[10px] uppercase text-muted">{m.label}</div>
                        <div className="text-sm font-semibold">{m.value}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-rose-300 truncate">{w.error || 'No metrics'}</p>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Shortcuts & Quick Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {settings.show_shortcuts_widget && (
          <Card
            title="Quick Access"
            subtitle="Core control center modules"
            className="lg:col-span-2"
          >
            {filteredShortcuts.length === 0 ? (
              <EmptyState
                title="No matching shortcuts"
                description="Try clearing the search filter."
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredShortcuts.map(({ to, label, desc, icon: Icon }) => (
                  <Link
                    key={to}
                    to={to}
                    className="flex items-start gap-3 rounded-xl border border-border bg-surface-elevated/60 p-3.5 hover:border-accent/50 transition-colors"
                  >
                    <div className="p-2 rounded-lg bg-accent/15 text-accent">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{label}</p>
                      <p className="text-xs text-muted truncate">{desc}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        )}

        {settings.show_notes_widget && (
          <Card title="Quick Notes" subtitle="Short operational reminders">
            {canWriteNotes && (
              <form onSubmit={handleAddNote} className="flex gap-2 mb-4">
                <input
                  type="text"
                  maxLength={500}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Add a note..."
                  className="flex-1 min-w-0 rounded-xl border border-border bg-bg px-3 py-2 text-sm focus:outline-none focus:border-accent"
                />
                <Button type="submit" disabled={noteBusy || !noteInput.trim()} className="px-3">
                  <Plus className="h-4 w-4" />
                </Button>
              </form>
            )}
            {noteError && <p className="text-xs text-rose-300 mb-2">{noteError}</p>}
            {notes.length === 0 ? (
              <EmptyState
                title="No quick notes yet"
                description="Capture reminders or maintenance notes here."
              />
            ) : (
              <ul className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {notes.map((n) => (
                  <li
                    key={n.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-border bg-surface-elevated/50 px-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="break-words">{n.content}</p>
                      <p className="text-[11px] text-muted mt-1">{n.author}</p>
                    </div>
                    {canWriteNotes && (
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(n.id)}
                        aria-label="Delete note"
                        className="p-1 text-muted hover:text-rose-300 cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
