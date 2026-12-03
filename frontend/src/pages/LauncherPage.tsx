import { useEffect, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Bell,
  Bookmark,
  Box,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudRain,
  CloudSnow,
  Container,
  Cpu,
  Database,
  ExternalLink,
  Grip,
  HardDrive,
  Hexagon,
  Layers,
  LayoutGrid,
  List,
  MemoryStick,
  Newspaper,
  Search,
  StickyNote,
  Sun,
  Wifi,
  X,
} from 'lucide-react';
import { LauncherFocusTimer } from '../components/LauncherFocusTimer';
import { LauncherMonthCalendar } from '../components/LauncherMonthCalendar';
import { ViewSwitcher } from '../components/ViewSwitcher';
import { useLauncherData } from '../hooks/useLauncherData';
import {
  BACKGROUND_PRESETS,
  useLauncherPrefs,
  type LauncherWidgetId,
  type ServiceDisplayMode,
} from '../stores/viewMode';
import type { AppSettings, ServiceItem } from '../types/system';
import '../styles/launcher.css';

interface LauncherPageProps {
  settings: AppSettings;
}

const GRID_COL_CLASSES: Record<2 | 3 | 4 | 5 | 6, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 sm:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4',
  5: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5',
  6: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6',
};

function getTimeParts(now: Date, timezone: string): { hours: string; minutes: string } {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const hours = parts.find((p) => p.type === 'hour')?.value ?? '00';
    const minutes = parts.find((p) => p.type === 'minute')?.value ?? '00';
    return { hours, minutes };
  } catch {
    return {
      hours: String(now.getHours()).padStart(2, '0'),
      minutes: String(now.getMinutes()).padStart(2, '0'),
    };
  }
}

function formatDateDDMMYYYY(now: Date, timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'UTC',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).formatToParts(now);

    const day = parts.find((p) => p.type === 'day')?.value ?? '01';
    const month = parts.find((p) => p.type === 'month')?.value ?? '01';
    const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
    return `${day}-${month}-${year}`;
  } catch {
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    return `${day}-${month}-${year}`;
  }
}

function getTodayParts(
  now: Date,
  timezone: string,
): { weekday: string; day: string; monthYear: string } {
  try {
    const tz = timezone || 'UTC';
    const weekday = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long' }).format(now);
    const day = new Intl.DateTimeFormat('en-US', { timeZone: tz, day: 'numeric' }).format(now);
    const monthYear = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      month: 'long',
      year: 'numeric',
    }).format(now);
    return { weekday, day, monthYear };
  } catch {
    return {
      weekday: now.toLocaleDateString('en-US', { weekday: 'long' }),
      day: String(now.getDate()),
      monthYear: now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    };
  }
}

function getYearProgress(now: Date): number {
  const start = new Date(now.getFullYear(), 0, 1).getTime();
  const end = new Date(now.getFullYear() + 1, 0, 1).getTime();
  const pct = ((now.getTime() - start) / (end - start)) * 100;
  return Math.max(0, Math.min(100, pct));
}

function getWeatherIcon(code: number | null, className = 'h-5 w-5') {
  if (code === null) return <Cloud className={`${className} text-white/80`} />;
  if (code === 0 || code === 1) return <Sun className={`${className} text-amber-300`} />;
  if (code >= 71 && code <= 77) return <CloudSnow className={`${className} text-sky-200`} />;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 99)) {
    return <CloudRain className={`${className} text-sky-300`} />;
  }
  return <Cloud className={`${className} text-white/80`} />;
}

function resolveIconUrl(icon: string): string | null {
  const trimmed = icon.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed;
  }
  const slug = trimmed.toLowerCase().replace(/[^a-z0-9-_]/g, '');
  if (!slug) return null;
  return `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/${slug}.png`;
}

function getWeekDays(now: Date): Array<{ label: string; dateNum: number; isToday: boolean }> {
  const currentDay = now.getDay();
  const mondayOffset = currentDay === 0 ? -6 : 1 - currentDay;
  const monday = new Date(now);
  monday.setDate(now.getDate() + mondayOffset);

  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return labels.map((label, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const isToday =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    return { label, dateNum: d.getDate(), isToday };
  });
}

function ServiceIconBox({
  service,
  iconFailed,
  onIconError,
  sizeClass = 'h-10 w-10',
  imgClass = 'h-7 w-7',
}: {
  service: ServiceItem;
  iconFailed: boolean;
  onIconError: (id: number) => void;
  sizeClass?: string;
  imgClass?: string;
}) {
  const iconUrl = iconFailed ? null : resolveIconUrl(service.icon);
  const initial = service.name.trim().charAt(0).toUpperCase() || '?';
  return (
    <div
      className={`${sizeClass} flex items-center justify-center rounded-xl bg-white/10 overflow-hidden shrink-0`}
    >
      {iconUrl ? (
        <img
          src={iconUrl}
          alt=""
          className={`${imgClass} object-contain`}
          loading="lazy"
          onError={() => onIconError(service.id)}
        />
      ) : (
        <span className="text-sm font-bold text-white/90">{initial}</span>
      )}
    </div>
  );
}

function ServiceItemCard({
  service,
  displayMode,
  iconFailed,
  onIconError,
}: {
  service: ServiceItem;
  displayMode: ServiceDisplayMode;
  iconFailed: boolean;
  onIconError: (id: number) => void;
}) {
  const statusClass =
    service.last_status === 'up'
      ? 'launcher-status-up'
      : service.last_status === 'down'
        ? 'launcher-status-down'
        : 'bg-white/30';

  if (displayMode === 'row') {
    return (
      <a
        href={service.url}
        target="_blank"
        rel="noopener noreferrer"
        className="launcher-tile rounded-xl px-4 py-3 flex items-center justify-between gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <div className="flex items-center gap-3 min-w-0">
          <ServiceIconBox
            service={service}
            iconFailed={iconFailed}
            onIconError={onIconError}
            sizeClass="h-9 w-9"
            imgClass="h-5 w-5"
          />
          <div className="min-w-0">
            <div className="text-sm font-medium text-white/95 truncate">{service.name}</div>
            <div className="text-[11px] font-mono text-white/60 truncate">
              {service.ip_address || service.url}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {service.group_name && (
            <span className="hidden sm:inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] text-white/75">
              {service.group_name}
            </span>
          )}
          <span
            className={`h-2.5 w-2.5 rounded-full ${statusClass}`}
            title={`Status: ${service.last_status}`}
          />
        </div>
      </a>
    );
  }

  if (displayMode === 'compact') {
    return (
      <a
        href={service.url}
        target="_blank"
        rel="noopener noreferrer"
        className="launcher-tile rounded-xl px-3 py-2.5 flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <ServiceIconBox
          service={service}
          iconFailed={iconFailed}
          onIconError={onIconError}
          sizeClass="h-7 w-7"
          imgClass="h-4 w-4"
        />
        <span className="text-xs font-medium text-white/95 truncate flex-1">{service.name}</span>
        <span className={`h-2 w-2 rounded-full shrink-0 ${statusClass}`} />
      </a>
    );
  }

  return (
    <a
      href={service.url}
      target="_blank"
      rel="noopener noreferrer"
      className="launcher-tile relative flex flex-col items-center justify-center gap-2.5 rounded-2xl p-4 h-28 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span
        className={`absolute top-3 right-3 h-2 w-2 rounded-full ${statusClass}`}
        title={`Status: ${service.last_status}`}
        aria-label={`Status ${service.last_status}`}
      />
      <ServiceIconBox
        service={service}
        iconFailed={iconFailed}
        onIconError={onIconError}
      />
      <span className="text-xs font-medium text-white/95 truncate max-w-full px-1">
        {service.name}
      </span>
    </a>
  );
}

export function LauncherPage({ settings }: LauncherPageProps) {
  const {
    services,
    weather,
    host,
    notes,
    overview,
    docker,
    proxmox,
    storage,
    integrations,
    alerts,
    news,
    apiLatencyMs,
    loading,
  } = useLauncherData(settings);
  const {
    wallpaperUrl,
    showSideWidgets,
    widgetLayout,
    appearance,
    layoutPrefs,
    updateLayoutPrefs,
  } = useLauncherPrefs();

  const [now, setNow] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [page, setPage] = useState(0);
  const [failedIcons, setFailedIcons] = useState<Set<number>>(() => new Set());
  const [bgImgError, setBgImgError] = useState(false);

  useEffect(() => {
    setBgImgError(false);
  }, [wallpaperUrl, appearance.backgroundType]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const categories = useMemo(() => {
    const groups = new Set<string>();
    for (const svc of services) {
      const group = svc.group_name?.trim();
      if (group) groups.add(group);
    }
    return ['All', ...Array.from(groups)];
  }, [services]);

  useEffect(() => {
    if (!categories.includes(selectedCategory)) {
      setSelectedCategory('All');
    }
  }, [categories, selectedCategory]);

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((svc) => {
      if (selectedCategory !== 'All' && svc.group_name?.trim() !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const inName = svc.name.toLowerCase().includes(q);
      const inIp = (svc.ip_address ?? '').toLowerCase().includes(q);
      const inGroup = (svc.group_name ?? '').toLowerCase().includes(q);
      const inTags = svc.tags.some((t) => t.toLowerCase().includes(q));
      return inName || inIp || inGroup || inTags;
    });
  }, [services, selectedCategory, query]);

  const favoriteServices = useMemo(
    () => services.filter((s) => s.is_favorite).slice(0, 4),
    [services],
  );

  const itemsPerPage = layoutPrefs.tilesPerPage;
  const totalPages = Math.max(1, Math.ceil(filteredServices.length / itemsPerPage));
  const safePage = Math.min(page, totalPages - 1);
  const pagedServices = useMemo(() => {
    const start = safePage * itemsPerPage;
    return filteredServices.slice(start, start + itemsPerPage);
  }, [filteredServices, safePage, itemsPerPage]);

  useEffect(() => {
    setPage(0);
  }, [query, selectedCategory, itemsPerPage]);

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (filteredServices.length > 0) {
      const target = filteredServices[0];
      if (target.url) {
        window.open(target.url, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    if (trimmed) {
      window.open(
        `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`,
        '_blank',
        'noopener,noreferrer',
      );
    }
  }

  function handleIconError(id: number) {
    setFailedIcons((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }

  const { hours, minutes } = getTimeParts(now, settings.timezone);
  const formattedDate = formatDateDDMMYYYY(now, settings.timezone);
  const todayParts = useMemo(() => getTodayParts(now, settings.timezone), [now, settings.timezone]);
  const weekDays = useMemo(() => getWeekDays(now), [now]);
  const yearPct = useMemo(() => getYearProgress(now), [now]);

  const activePreset = useMemo(
    () => BACKGROUND_PRESETS.find((p) => p.id === appearance.presetId) ?? BACKGROUND_PRESETS[0],
    [appearance.presetId],
  );

  const rootStyle = {
    '--launcher-card-alpha': (appearance.cardOpacity / 100).toFixed(2),
    '--launcher-tile-alpha': (appearance.tileOpacity / 100).toFixed(2),
    '--launcher-blur': `${appearance.blurPx}px`,
  } as CSSProperties;

  function renderWidget(id: LauncherWidgetId, idx: number): ReactNode {
    const delayStyle = { animationDelay: `${idx * 55}ms` };

    const wrap = (node: ReactNode) => (
      <div key={id} className="launcher-animate-in" style={delayStyle}>
        {node}
      </div>
    );

    switch (id) {
      case 'today':
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 text-center">
            <p className="text-xs font-medium text-white/80">{todayParts.weekday}</p>
            <p className="text-3xl font-bold text-accent my-1 tabular-nums">{todayParts.day}</p>
            <p className="text-xs text-white/75">{todayParts.monthYear}</p>
          </div>,
        );

      case 'calendar':
        return wrap(<LauncherMonthCalendar now={now} />);

      case 'timer':
        return wrap(<LauncherFocusTimer />);

      case 'bookmarks':
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Bookmark className="h-3.5 w-3.5 text-accent" />
                <span>Latest Bookmarks</span>
              </div>
              <Link
                to="/services"
                aria-label="Manage bookmarks"
                className="text-white/60 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            {favoriteServices.length === 0 ? (
              <p className="text-xs text-white/60">No favorite services yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {favoriteServices.map((svc) => (
                  <li key={svc.id}>
                    <a
                      href={svc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between rounded-lg px-2 py-1 text-xs text-white/85 hover:bg-white/10 transition-colors"
                    >
                      <span className="truncate">{svc.name}</span>
                      <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>,
        );

      case 'notes':
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <StickyNote className="h-3.5 w-3.5 text-accent" />
                <span>Quick Notes</span>
              </div>
              <Link
                to="/dashboard"
                aria-label="Open notes in dashboard"
                className="text-white/60 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            {notes.length === 0 ? (
              <p className="text-xs text-white/60">No notes yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {notes.slice(0, 3).map((note) => (
                  <li
                    key={note.id}
                    className="rounded-lg bg-white/5 px-2.5 py-1.5 text-xs text-white/85 line-clamp-2"
                  >
                    {note.content}
                  </li>
                ))}
              </ul>
            )}
          </div>,
        );

      case 'weather':
        if (!weather || weather.temperature_c === null) return null;
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 flex items-center gap-3.5">
            {getWeatherIcon(weather.weather_code, 'h-9 w-9 shrink-0')}
            <div className="min-w-0">
              <p className="text-xl font-semibold leading-tight text-white">
                {Math.round(weather.temperature_c)}°C{' '}
                <span className="text-sm font-normal text-white/80">{weather.condition}</span>
              </p>
              {weather.location && (
                <p className="text-xs text-white/65 truncate mt-0.5">{weather.location}</p>
              )}
            </div>
          </div>,
        );

      case 'week':
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-3.5">
            <div className="grid grid-cols-7 gap-1 text-center">
              {weekDays.map((day, dIdx) => (
                <div
                  key={dIdx}
                  className="flex flex-col items-center justify-center gap-0.5 py-1 text-xs"
                >
                  <span
                    className={`h-6 w-6 rounded-full flex items-center justify-center tabular-nums ${
                      day.isToday ? 'bg-accent text-bg font-bold' : 'text-white/85 font-medium'
                    }`}
                  >
                    {day.dateNum}
                  </span>
                  <span className="text-[10px] text-white/65">{day.label}</span>
                </div>
              ))}
            </div>
          </div>,
        );

      case 'year':
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-white">
                <CalendarClock className="h-3.5 w-3.5 text-accent" />
                <span>Year {now.getFullYear()}</span>
              </div>
              <span className="font-mono text-white/80 tabular-nums">{yearPct.toFixed(1)}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-400 via-amber-300 to-accent transition-all duration-700"
                style={{ width: `${yearPct}%` }}
              />
            </div>
            <p className="text-[11px] text-white/65">{yearPct.toFixed(2)}% of the year has passed</p>
          </div>,
        );

      case 'host':
        if (!host || !host.latest) return null;
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-2 w-2 rounded-full launcher-status-up shrink-0" />
                <span className="text-xs font-semibold truncate text-white">{host.name}</span>
              </div>
              <Link
                to="/monitor"
                aria-label="Open monitor"
                className="text-white/60 hover:text-white shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-white/5 p-2">
                <Cpu className="h-3.5 w-3.5 mx-auto text-accent mb-1" />
                <div className="text-sm font-semibold tabular-nums text-white">
                  {host.latest.cpu_pct !== null ? `${host.latest.cpu_pct.toFixed(0)}%` : '—'}
                </div>
                <div className="text-[10px] text-white/65">CPU</div>
              </div>
              <div className="rounded-xl bg-white/5 p-2">
                <MemoryStick className="h-3.5 w-3.5 mx-auto text-accent mb-1" />
                <div className="text-sm font-semibold tabular-nums text-white">
                  {host.latest.mem_pct !== null ? `${host.latest.mem_pct.toFixed(0)}%` : '—'}
                </div>
                <div className="text-[10px] text-white/65">Memory</div>
              </div>
              <div className="rounded-xl bg-white/5 p-2">
                <HardDrive className="h-3.5 w-3.5 mx-auto text-accent mb-1" />
                <div className="text-sm font-semibold tabular-nums text-white">
                  {host.latest.disk_pct !== null ? `${host.latest.disk_pct.toFixed(0)}%` : '—'}
                </div>
                <div className="text-[10px] text-white/65">Storage</div>
              </div>
            </div>
          </div>,
        );

      case 'summary':
        if (!overview) return null;
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Activity className="h-3.5 w-3.5 text-accent" />
                <span>Homelab Summary</span>
              </div>
              <Link
                to="/dashboard"
                aria-label="Open classic dashboard"
                className="text-white/60 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-white/5 p-2">
                <div className="text-sm font-semibold tabular-nums text-emerald-300">
                  {overview.services_online}/{overview.services_total}
                </div>
                <div className="text-[10px] text-white/65">Services</div>
              </div>
              <div className="rounded-xl bg-white/5 p-2">
                <div className="text-sm font-semibold tabular-nums text-sky-300">
                  {overview.hosts_online}/{overview.hosts_total}
                </div>
                <div className="text-[10px] text-white/65">Hosts</div>
              </div>
              <div className="rounded-xl bg-white/5 p-2">
                <div className="text-sm font-semibold tabular-nums text-amber-300">
                  {overview.notes_count}
                </div>
                <div className="text-[10px] text-white/65">Notes</div>
              </div>
            </div>
          </div>,
        );

      case 'docker':
        if (!docker) return null;
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Container className="h-3.5 w-3.5 text-accent" />
                <span>Docker Containers</span>
              </div>
              <Link to="/docker" aria-label="Open Docker" className="text-white/60 hover:text-white">
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold text-white tabular-nums">
                {docker.running}
                <span className="text-sm font-normal text-white/60"> / {docker.total}</span>
              </span>
              <span className="text-[11px] text-emerald-300">Running</span>
            </div>
          </div>,
        );

      case 'proxmox':
        if (!proxmox) return null;
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Box className="h-3.5 w-3.5 text-accent" />
                <span>Virtualization</span>
              </div>
              <Link
                to="/virtualization"
                aria-label="Open Virtualization"
                className="text-white/60 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-white/5 p-2">
                <div className="text-sm font-semibold text-white tabular-nums">{proxmox.nodes}</div>
                <div className="text-[10px] text-white/65">Nodes</div>
              </div>
              <div className="rounded-xl bg-white/5 p-2">
                <div className="text-sm font-semibold text-accent tabular-nums">
                  {proxmox.guests}
                </div>
                <div className="text-[10px] text-white/65">VMs / LXC</div>
              </div>
            </div>
          </div>,
        );

      case 'storage':
        if (!storage) return null;
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Database className="h-3.5 w-3.5 text-accent" />
                <span>Storage Pools</span>
              </div>
              <Link
                to="/storage"
                aria-label="Open Storage"
                className="text-white/60 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-white/5 p-2">
                <div className="text-sm font-semibold text-white tabular-nums">{storage.pools}</div>
                <div className="text-[10px] text-white/65">TrueNAS Pools</div>
              </div>
              <div className="rounded-xl bg-white/5 p-2">
                <div className="text-sm font-semibold text-sky-300 tabular-nums">
                  {storage.datastores}
                </div>
                <div className="text-[10px] text-white/65">PBS Stores</div>
              </div>
            </div>
          </div>,
        );

      case 'integrations':
        if (integrations.length === 0) return null;
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Layers className="h-3.5 w-3.5 text-accent" />
                <span>Integrations</span>
              </div>
              <Link
                to="/integrations"
                aria-label="Open Integrations"
                className="text-white/60 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="space-y-2">
              {integrations.slice(0, 2).map((w) => (
                <div key={w.integration_id} className="rounded-xl bg-white/5 px-2.5 py-2">
                  <div className="flex items-center justify-between text-[11px] font-medium text-white mb-1">
                    <span className="truncate">{w.name}</span>
                    <span className={w.status === 'ok' ? 'text-emerald-300' : 'text-rose-300'}>
                      {w.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[10px] text-white/75">
                    {w.metrics.slice(0, 2).map((m) => (
                      <div key={m.label} className="truncate">
                        {m.label}: <span className="font-semibold text-white">{m.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>,
        );

      case 'network':
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Wifi className="h-4 w-4 text-accent" />
              <div>
                <p className="text-xs font-semibold text-white">API Latency</p>
                <p className="text-[10px] text-white/60">Backend round-trip</p>
              </div>
            </div>
            <span className="text-lg font-bold font-mono text-emerald-300 tabular-nums">
              {apiLatencyMs !== null ? `${apiLatencyMs}ms` : '—'}
            </span>
          </div>,
        );

      case 'alerts':
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Bell className="h-3.5 w-3.5 text-accent" />
                <span>Notifications</span>
              </div>
              <Link
                to="/notifications"
                aria-label="Open Notifications"
                className="text-white/60 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            {alerts.length === 0 ? (
              <p className="text-xs text-white/60">No recent notifications.</p>
            ) : (
              <ul className="space-y-1.5">
                {alerts.slice(0, 3).map((ev) => (
                  <li
                    key={ev.id}
                    className="rounded-lg bg-white/5 px-2.5 py-1.5 text-xs text-white/85 truncate"
                    title={ev.title}
                  >
                    {ev.title}
                  </li>
                ))}
              </ul>
            )}
          </div>,
        );

      case 'news':
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-white">
              <div className="flex items-center gap-2">
                <Newspaper className="h-3.5 w-3.5 text-accent" />
                <span>Tech &amp; Homelab News</span>
              </div>
              <span className="text-[10px] font-mono text-white/50">HN</span>
            </div>
            {news.length === 0 ? (
              <p className="text-xs text-white/60">Headlines unavailable offline.</p>
            ) : (
              <ul className="space-y-2">
                {news.map((item) => (
                  <li key={item.id}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-lg bg-white/5 hover:bg-white/10 px-2.5 py-1.5 transition-colors"
                    >
                      <p className="text-xs text-white/90 line-clamp-2 leading-snug">
                        {item.title}
                      </p>
                      <span className="text-[10px] text-white/50">{item.points} pts</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>,
        );
    }
  }

  const sideEnabled = showSideWidgets && layoutPrefs.density !== 'minimal';
  const leftNodes = sideEnabled
    ? widgetLayout.left.map((id, i) => renderWidget(id, i)).filter(Boolean)
    : [];
  const rightNodes = sideEnabled
    ? widgetLayout.right.map((id, i) => renderWidget(id, i)).filter(Boolean)
    : [];

  const hasLeft = leftNodes.length > 0;
  const hasRight = rightNodes.length > 0;
  const hasAnySide = hasLeft || hasRight;

  const containerMaxWidth =
    layoutPrefs.density === 'full' ? 'max-w-[1600px]' : 'max-w-6xl';
  const sidebarWidth = layoutPrefs.density === 'full' ? '290px' : '260px';

  const gridColumnsClass =
    hasLeft && hasRight
      ? `xl:grid-cols-[${sidebarWidth}_minmax(0,1fr)_${sidebarWidth}]`
      : hasLeft
        ? `xl:grid-cols-[${sidebarWidth}_minmax(0,1fr)]`
        : hasRight
          ? `xl:grid-cols-[minmax(0,1fr)_${sidebarWidth}]`
          : '';

  const serviceContainerClass =
    layoutPrefs.serviceDisplay === 'row'
      ? 'flex flex-col gap-2.5'
      : layoutPrefs.serviceDisplay === 'compact'
        ? `grid ${GRID_COL_CLASSES[layoutPrefs.gridColumns]} gap-2.5`
        : `grid ${GRID_COL_CLASSES[layoutPrefs.gridColumns]} gap-3.5`;

  const showImageBg =
    appearance.backgroundType === 'image' && Boolean(wallpaperUrl) && !bgImgError;

  return (
    <div style={rootStyle} className="launcher-root flex flex-col justify-between min-h-screen">
      {/* Fullscreen customizable wallpaper + animated aurora orbs + overlay */}
      <div className="fixed inset-0 -z-20 overflow-hidden">
        {showImageBg ? (
          <img
            src={wallpaperUrl}
            alt=""
            onError={() => setBgImgError(true)}
            style={{ filter: `blur(${appearance.blurPx}px)` }}
            className="h-full w-full object-cover scale-105"
          />
        ) : (
          <>
            <div className="h-full w-full" style={{ background: activePreset.css }} />
            <div
              className="launcher-orb h-96 w-96 -top-24 -left-24"
              style={{ background: 'color-mix(in srgb, var(--color-accent) 42%, transparent)' }}
            />
            <div
              className="launcher-orb launcher-orb-secondary h-[28rem] w-[28rem] -bottom-32 -right-24"
              style={{ background: 'rgba(56, 189, 248, 0.28)' }}
            />
          </>
        )}
      </div>
      <div
        className="fixed inset-0 -z-10"
        style={{ backgroundColor: `rgba(0, 0, 0, ${(appearance.overlayOpacity / 100).toFixed(2)})` }}
      />

      {/* 3-Column Header: Weather | Dot-Matrix Clock | Date */}
      <header
        className={`w-full ${containerMaxWidth} mx-auto px-6 pt-7 pb-3 grid grid-cols-3 items-center text-white launcher-animate-in`}
      >
        <div className="flex items-center gap-2 text-sm font-medium min-h-6">
          {layoutPrefs.showWeatherHeader && weather && weather.temperature_c !== null && (
            <>
              {getWeatherIcon(weather.weather_code)}
              <span>{Math.round(weather.temperature_c)}°C</span>
            </>
          )}
        </div>

        <div className="text-center">
          {layoutPrefs.showClock && (
            <div className="font-dotmatrix text-4xl sm:text-5xl md:text-6xl leading-none select-none">
              <span>{hours}</span>
              <span className="launcher-colon-blink mx-0.5">:</span>
              <span>{minutes}</span>
            </div>
          )}
        </div>

        <div className="text-right text-xs sm:text-sm font-medium text-white/85 tabular-nums">
          {formattedDate}
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 w-full ${containerMaxWidth} mx-auto px-4 sm:px-6 py-4 flex items-center justify-center`}
      >
        <div
          className={`w-full ${
            hasAnySide
              ? `grid grid-cols-1 gap-6 items-start ${gridColumnsClass}`
              : layoutPrefs.density === 'full'
                ? 'max-w-5xl'
                : 'max-w-3xl'
          }`}
        >
          {hasLeft && (
            <aside aria-label="Left launcher widgets" className="hidden xl:flex flex-col gap-3.5">
              {leftNodes}
            </aside>
          )}

          {/* Center Search + Categories + Display Mode + Service Grid */}
          <div className="w-full mx-auto flex flex-col items-center gap-4 launcher-animate-in">
            <form onSubmit={handleSearchSubmit} className="w-full">
              <div className="launcher-glass flex items-center gap-3 rounded-2xl px-4 py-3 focus-within:border-accent">
                <Search className="h-4 w-4 text-white/60 shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search services, IP, or web..."
                  aria-label="Search services or web"
                  className="w-full bg-transparent text-sm text-white placeholder:text-white/55 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="text-white/60 hover:text-white cursor-pointer rounded-md p-0.5 focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </form>

            {/* Category Pills + Tile/Row/Compact Switcher */}
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Service categories"
                className="flex flex-wrap items-center gap-2"
              >
                {categories.length > 1 &&
                  categories.map((cat) => {
                    const active = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedCategory(cat)}
                        className={`launcher-pill rounded-full px-4 py-1.5 text-xs font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                          active ? 'launcher-pill-active' : 'text-white/80'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
              </div>

              <div
                className="launcher-glass rounded-full p-1 flex items-center gap-0.5 ml-auto"
                role="group"
                aria-label="Service display mode"
              >
                {(
                  [
                    { id: 'tile', label: 'Tile view', icon: LayoutGrid },
                    { id: 'row', label: 'Row view (with IP)', icon: List },
                    { id: 'compact', label: 'Compact view', icon: Grip },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = layoutPrefs.serviceDisplay === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      title={label}
                      aria-label={label}
                      onClick={() => updateLayoutPrefs({ serviceDisplay: id })}
                      className={`h-7 w-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        active
                          ? 'bg-accent text-bg'
                          : 'text-white/70 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="w-full">
              {loading && services.length === 0 ? (
                <div className={`grid ${GRID_COL_CLASSES[layoutPrefs.gridColumns]} gap-3.5`}>
                  {Array.from({ length: 6 }, (_, idx) => (
                    <div
                      key={idx}
                      className="launcher-tile h-28 rounded-2xl animate-pulse bg-white/5"
                    />
                  ))}
                </div>
              ) : pagedServices.length === 0 ? (
                <div className="launcher-glass rounded-2xl p-8 text-center space-y-2">
                  <p className="text-sm text-white/85">
                    {query.trim()
                      ? `No matching services. Press Enter to search DuckDuckGo for "${query.trim()}".`
                      : 'No services configured yet.'}
                  </p>
                  {!query.trim() && (
                    <Link
                      to="/services"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                    >
                      <span>Add services in Service Catalog</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              ) : (
                <div className="relative flex items-center gap-2">
                  {totalPages > 1 && (
                    <button
                      type="button"
                      onClick={() => setPage((p) => (p - 1 + totalPages) % totalPages)}
                      aria-label="Previous page"
                      className="hidden sm:flex launcher-glass h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/80 hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                  )}

                  <div className={`flex-1 ${serviceContainerClass}`}>
                    {pagedServices.map((svc) => (
                      <ServiceItemCard
                        key={svc.id}
                        service={svc}
                        displayMode={layoutPrefs.serviceDisplay}
                        iconFailed={failedIcons.has(svc.id)}
                        onIconError={handleIconError}
                      />
                    ))}
                  </div>

                  {totalPages > 1 && (
                    <button
                      type="button"
                      onClick={() => setPage((p) => (p + 1) % totalPages)}
                      aria-label="Next page"
                      className="hidden sm:flex launcher-glass h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/80 hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}

              {totalPages > 1 && (
                <div className="mt-4 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((p) => (p - 1 + totalPages) % totalPages)}
                    aria-label="Previous page"
                    className="sm:hidden launcher-glass h-7 w-7 flex items-center justify-center rounded-full text-white/80"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  {Array.from({ length: totalPages }, (_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPage(idx)}
                      aria-label={`Page ${idx + 1}`}
                      aria-current={safePage === idx ? 'page' : undefined}
                      className={`h-2 rounded-full transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-accent ${
                        safePage === idx ? 'w-5 bg-white' : 'w-2 bg-white/35 hover:bg-white/60'
                      }`}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={() => setPage((p) => (p + 1) % totalPages)}
                    aria-label="Next page"
                    className="sm:hidden launcher-glass h-7 w-7 flex items-center justify-center rounded-full text-white/80"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {hasRight && (
            <aside aria-label="Right launcher widgets" className="hidden xl:flex flex-col gap-3.5">
              {rightNodes}
            </aside>
          )}
        </div>
      </main>

      {/* Bottom Bar */}
      <footer className={`w-full ${containerMaxWidth} mx-auto px-6 pb-6 pt-2 flex items-center justify-between`}>
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2.5 text-white/90 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent rounded-lg"
        >
          <span className="launcher-glass h-9 w-9 rounded-full flex items-center justify-center">
            <Hexagon className="h-4 w-4 text-accent" />
          </span>
          <span className="text-sm font-semibold tracking-tight">Homelab OS</span>
        </Link>

        <div className="flex items-center gap-2.5">
          <Link
            to="/notifications"
            aria-label="Notifications"
            className="launcher-glass h-10 w-10 rounded-full flex items-center justify-center text-white/85 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Bell className="h-4 w-4" />
          </Link>
          <ViewSwitcher />
        </div>
      </footer>
    </div>
  );
}
