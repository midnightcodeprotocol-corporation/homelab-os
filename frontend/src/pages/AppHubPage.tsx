import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Bell,
  Bookmark,
  Box,
  CalendarClock,
  Check,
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
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { LauncherMonthCalendar } from '../components/LauncherMonthCalendar';
import {
  PlannerCalendarWidget,
  PlannerFocusTimer,
  PlannerKanbanWidget,
  PlannerTaskListWidget,
} from '../components/PlannerWidgets';
import { MiniTopology } from '../components/MiniTopology';
import { ViewSwitcher } from '../components/ViewSwitcher';
import { LauncherShortcutsWidget } from '../components/LauncherShortcutsWidget';
import { useLauncherData } from '../hooks/useLauncherData';
import { usePlanner } from '../hooks/usePlanner';
import { markNotificationRead } from '../services/api';
import {
  useLauncherPrefs,
  type LauncherWidgetId,
  type ServiceDisplayMode,
} from '../stores/viewMode';
import type { AppSettings, ServiceItem, UserProfile } from '../types/system';
import { resolveCatalogIcon } from '../utils/icon';
import '../styles/launcher.css';

interface AppHubPageProps {
  settings: AppSettings;
  user?: UserProfile | null;
  version?: string;
}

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
  if (code === null) return <Cloud className={`${className} text-[color:var(--launcher-fg)]/80`} />;
  if (code === 0 || code === 1) return <Sun className={`${className} text-status-warning-ink`} />;
  if (code >= 71 && code <= 77) return <CloudSnow className={`${className} text-status-info-ink`} />;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 99)) {
    return <CloudRain className={`${className} text-status-info-ink`} />;
  }
  return <Cloud className={`${className} text-[color:var(--launcher-fg)]/80`} />;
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
  const iconUrl = iconFailed ? null : serviceIconUrl(service) ?? resolveCatalogIcon(service.icon);
  const initial = service.name.trim().charAt(0).toUpperCase() || '?';
  return (
    <div
      className={`${sizeClass} flex items-center justify-center rounded-xl bg-[color:var(--launcher-fg)]/10 overflow-hidden shrink-0`}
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
        <span className="text-sm font-bold text-[color:var(--launcher-fg)]/90">{initial}</span>
      )}
    </div>
  );
}

function serviceIconUrl(service: ServiceItem): string | null {
  return resolveCatalogIcon(service.icon);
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
        : 'bg-[color:var(--launcher-fg)]/30';

  if (displayMode === 'row') {
    return (
      <a
        href={service.url}
        target="_blank"
        rel="noopener noreferrer"
        className="launcher-tile w-full rounded-xl px-4 py-3 flex items-center justify-between gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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
            <div className="text-sm font-medium text-[color:var(--launcher-fg)]/95 truncate">{service.name}</div>
            <div className="text-[11px] font-mono text-[color:var(--launcher-fg)]/60 truncate">
              {service.ip_address || service.url}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {service.group_name && (
            <span className="hidden sm:inline-block rounded-full bg-[color:var(--launcher-fg)]/10 px-2.5 py-0.5 text-[10px] text-[color:var(--launcher-fg)]/75">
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
        className="launcher-tile w-full rounded-xl px-3 py-2.5 flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <ServiceIconBox
          service={service}
          iconFailed={iconFailed}
          onIconError={onIconError}
          sizeClass="h-7 w-7"
          imgClass="h-4 w-4"
        />
        <span className="text-xs font-medium text-[color:var(--launcher-fg)]/95 truncate flex-1">{service.name}</span>
        <span className={`h-2 w-2 rounded-full shrink-0 ${statusClass}`} />
      </a>
    );
  }

  return (
    <a
      href={service.url}
      target="_blank"
      rel="noopener noreferrer"
      className="launcher-tile relative w-full flex flex-col items-center justify-center gap-2.5 rounded-2xl p-4 h-28 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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
      <span className="text-xs font-medium text-[color:var(--launcher-fg)]/95 truncate max-w-full px-1">
        {service.name}
      </span>
    </a>
  );
}

export function AppHubPage({ settings, user, version }: AppHubPageProps) {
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
    networkDevices,
    apiLatencyMs,
    loading,
  } = useLauncherData(settings);
  const {
    wallpaperUrl,
    showSideWidgets,
    widgetLayout,
    appearance,
    layoutPrefs,
    topologyPrefs,
    updateLayoutPrefs,
    activePreset,
  } = useLauncherPrefs();
  const planner = usePlanner(user?.csrf_token ?? '');

  const [now, setNow] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [page, setPage] = useState(0);
  const [failedIcons, setFailedIcons] = useState<Set<number>>(() => new Set());
  const wallpaperKey = `${appearance.backgroundType}:${wallpaperUrl}`;
  const [failedWallpaperKey, setFailedWallpaperKey] = useState<string | null>(null);
  const bgImgError = failedWallpaperKey === wallpaperKey;
  const searchRef = useRef<HTMLInputElement>(null);
  const catListRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [dismissedAlertIds, setDismissedAlertIds] = useState<Set<number>>(() => new Set());
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    const onDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [notifOpen]);

  useEffect(() => {
    function handleSearchShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener('keydown', handleSearchShortcut);
    return () => window.removeEventListener('keydown', handleSearchShortcut);
  }, []);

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

  const activeCategory = categories.includes(selectedCategory) ? selectedCategory : 'All';

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((svc) => {
      if (activeCategory !== 'All' && svc.group_name?.trim() !== activeCategory) {
        return false;
      }
      if (!q) return true;
      const inName = svc.name.toLowerCase().includes(q);
      const inIp = (svc.ip_address ?? '').toLowerCase().includes(q);
      const inGroup = (svc.group_name ?? '').toLowerCase().includes(q);
      const inTags = svc.tags.some((t) => t.toLowerCase().includes(q));
      return inName || inIp || inGroup || inTags;
    });
  }, [services, activeCategory, query]);

  const favoriteServices = useMemo(
    () => services.filter((s) => s.is_favorite).slice(0, 4),
    [services],
  );

  const sideEnabled = showSideWidgets && layoutPrefs.density !== 'minimal';
  const resolvedColumns = useMemo(() => {
    if (layoutPrefs.gridColumns !== 'auto') return layoutPrefs.gridColumns;
    if (viewport.width < 640) return 2;
    if (viewport.width < 1024) return 3;
    if (viewport.width < 1280) return 4;
    if (viewport.width < 1536) return sideEnabled ? 4 : 5;
    return sideEnabled ? 5 : 6;
  }, [layoutPrefs.gridColumns, viewport.width, sideEnabled]);

  const itemsPerPage = useMemo(() => {
    if (layoutPrefs.tilesPerPage !== 'auto') return layoutPrefs.tilesPerPage;
    if (layoutPrefs.serviceDisplay === 'row') return 8;
    if (layoutPrefs.serviceDisplay === 'compact') return resolvedColumns * 5;
    const rows = viewport.height >= 920 ? 4 : 3;
    return resolvedColumns * rows;
  }, [layoutPrefs.tilesPerPage, layoutPrefs.serviceDisplay, resolvedColumns, viewport.height]);

  const totalPages = Math.max(1, Math.ceil(filteredServices.length / itemsPerPage));
  const safePage = Math.min(page, totalPages - 1);
  const pagedServices = useMemo(() => {
    const start = safePage * itemsPerPage;
    return filteredServices.slice(start, start + itemsPerPage);
  }, [filteredServices, safePage, itemsPerPage]);

  const visibleAlerts = useMemo(
    () => alerts.filter((a) => !dismissedAlertIds.has(a.id)),
    [alerts, dismissedAlertIds],
  );
  const unreadAlertsCount = useMemo(
    () => visibleAlerts.filter((a) => !a.is_read).length,
    [visibleAlerts],
  );

  async function handleDismissAlert(alertId: number) {
    setDismissedAlertIds((prev) => new Set(prev).add(alertId));
    if (user?.csrf_token) {
      await markNotificationRead(alertId, user.csrf_token).catch(() => {});
    }
  }

  async function handleClearAllAlerts() {
    const ids = visibleAlerts.map((a) => a.id);
    setDismissedAlertIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
    if (user?.csrf_token) {
      await Promise.all(
        visibleAlerts
          .filter((a) => !a.is_read)
          .map((a) => markNotificationRead(a.id, user.csrf_token).catch(() => {})),
      );
    }
  }

  function scrollCategories(direction: -1 | 1) {
    const el = catListRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 220, behavior: 'smooth' });
  }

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

  const rootStyle = {
    '--launcher-card-alpha': (appearance.cardOpacity / 100).toFixed(2),
    '--launcher-tile-alpha': (appearance.tileOpacity / 100).toFixed(2),
    '--launcher-blur': `${appearance.blurPx}px`,
    '--launcher-service-columns': resolvedColumns,
    '--launcher-scrim': `color-mix(in srgb, var(--color-bg) ${appearance.overlayOpacity}%, transparent)`,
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
            <p className="text-xs font-medium text-[color:var(--launcher-fg)]/80">{todayParts.weekday}</p>
            <p className="text-3xl font-bold text-accent my-1 tabular-nums">{todayParts.day}</p>
            <p className="text-xs text-[color:var(--launcher-fg)]/75">{todayParts.monthYear}</p>
          </div>,
        );

      case 'calendar':
        return wrap(<PlannerCalendarWidget controller={planner} />);

      case 'timer':
        return wrap(<PlannerFocusTimer controller={planner} />);

      case 'task-list':
        return wrap(<PlannerTaskListWidget controller={planner} />);

      case 'kanban':
        return wrap(<PlannerKanbanWidget controller={planner} />);

      case 'bookmarks':
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[color:var(--launcher-fg)]">
                <Bookmark className="h-3.5 w-3.5 text-accent" />
                <span>Latest Bookmarks</span>
              </div>
              <Link
                to="/services"
                aria-label="Manage bookmarks"
                className="text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            {favoriteServices.length === 0 ? (
              <p className="text-xs text-[color:var(--launcher-fg)]/60">No favorite services yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {favoriteServices.map((svc) => (
                  <li key={svc.id}>
                    <a
                      href={svc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between rounded-lg px-2 py-1 text-xs text-[color:var(--launcher-fg)]/85 hover:bg-[color:var(--launcher-fg)]/10 transition-colors"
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

      case 'shortcuts':
        return wrap(<LauncherShortcutsWidget />);

      case 'notes':
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[color:var(--launcher-fg)]">
                <StickyNote className="h-3.5 w-3.5 text-accent" />
                <span>Quick Notes</span>
              </div>
              <Link
                to="/console"
                aria-label="Open notes in Operations Console"
                className="text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            {notes.length === 0 ? (
              <p className="text-xs text-[color:var(--launcher-fg)]/60">No notes yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {notes.slice(0, 3).map((note) => (
                  <li
                    key={note.id}
                    className="rounded-lg bg-[color:var(--launcher-fg)]/5 px-2.5 py-1.5 text-xs text-[color:var(--launcher-fg)]/85 line-clamp-2"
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
              <p className="text-xl font-semibold leading-tight text-[color:var(--launcher-fg)]">
                {Math.round(weather.temperature_c)}&deg;C{' '}
                <span className="text-sm font-normal text-[color:var(--launcher-fg)]/80">{weather.condition}</span>
              </p>
              {weather.location && (
                <p className="text-xs text-[color:var(--launcher-fg)]/65 truncate mt-0.5">{weather.location}</p>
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
                      day.isToday ? 'bg-accent text-bg font-bold' : 'text-[color:var(--launcher-fg)]/85 font-medium'
                    }`}
                  >
                    {day.dateNum}
                  </span>
                  <span className="text-[10px] text-[color:var(--launcher-fg)]/65">{day.label}</span>
                </div>
              ))}
            </div>
          </div>,
        );

      case 'year':
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[color:var(--launcher-fg)]">
                <CalendarClock className="h-3.5 w-3.5 text-accent" />
                <span>Year {now.getFullYear()}</span>
              </div>
              <span className="font-mono text-[color:var(--launcher-fg)]/80 tabular-nums">{yearPct.toFixed(1)}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-[color:var(--launcher-fg)]/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[color:var(--launcher-fg)]/70 transition-all duration-700"
                style={{ width: `${yearPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[color:var(--launcher-fg)]/65">{yearPct.toFixed(2)}% of the year has passed</p>
          </div>,
        );

      case 'host':
        if (!host || !host.latest) return null;
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-2 w-2 rounded-full launcher-status-up shrink-0" />
                <span className="text-xs font-semibold truncate text-[color:var(--launcher-fg)]">{host.name}</span>
              </div>
              <Link
                to="/monitor"
                aria-label="Open monitor"
                className="text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)] shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[color:var(--launcher-fg)]/5 p-2">
                <Cpu className="h-3.5 w-3.5 mx-auto text-accent mb-1" />
                <div className="text-sm font-semibold tabular-nums text-[color:var(--launcher-fg)]">
                  {host.latest.cpu_pct !== null ? `${host.latest.cpu_pct.toFixed(0)}%` : '—'}
                </div>
                <div className="text-[10px] text-[color:var(--launcher-fg)]/65">CPU</div>
              </div>
              <div className="rounded-xl bg-[color:var(--launcher-fg)]/5 p-2">
                <MemoryStick className="h-3.5 w-3.5 mx-auto text-accent mb-1" />
                <div className="text-sm font-semibold tabular-nums text-[color:var(--launcher-fg)]">
                  {host.latest.mem_pct !== null ? `${host.latest.mem_pct.toFixed(0)}%` : '—'}
                </div>
                <div className="text-[10px] text-[color:var(--launcher-fg)]/65">Memory</div>
              </div>
              <div className="rounded-xl bg-[color:var(--launcher-fg)]/5 p-2">
                <HardDrive className="h-3.5 w-3.5 mx-auto text-accent mb-1" />
                <div className="text-sm font-semibold tabular-nums text-[color:var(--launcher-fg)]">
                  {host.latest.disk_pct !== null ? `${host.latest.disk_pct.toFixed(0)}%` : '—'}
                </div>
                <div className="text-[10px] text-[color:var(--launcher-fg)]/65">Storage</div>
              </div>
            </div>
          </div>,
        );

      case 'summary':
        if (!overview) return null;
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[color:var(--launcher-fg)]">
                <Activity className="h-3.5 w-3.5 text-accent" />
                <span>Homelab Summary</span>
              </div>
              <Link
                to="/console"
                aria-label="Open Operations Console"
                className="text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            {topologyPrefs.widgetDisplay === 'mini-diagram' && networkDevices.length > 0 ? (
              <MiniTopology devices={networkDevices} />
            ) : (
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-[color:var(--launcher-fg)]/5 p-2">
                  <div className="text-sm font-semibold tabular-nums text-status-online-ink">
                    {overview.services_online}/{overview.services_total}
                  </div>
                  <div className="text-[10px] text-[color:var(--launcher-fg)]/65">Services</div>
                </div>
                <div className="rounded-xl bg-[color:var(--launcher-fg)]/5 p-2">
                  <div className="text-sm font-semibold tabular-nums text-status-info-ink">
                    {overview.hosts_online}/{overview.hosts_total}
                  </div>
                  <div className="text-[10px] text-[color:var(--launcher-fg)]/65">Hosts</div>
                </div>
                <div className="rounded-xl bg-[color:var(--launcher-fg)]/5 p-2">
                  <div className="text-sm font-semibold tabular-nums text-status-warning-ink">
                    {overview.notes_count}
                  </div>
                  <div className="text-[10px] text-[color:var(--launcher-fg)]/65">Notes</div>
                </div>
              </div>
            )}
          </div>,
        );

      case 'docker':
        if (!docker) return null;
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[color:var(--launcher-fg)]">
                <Container className="h-3.5 w-3.5 text-accent" />
                <span>Docker Containers</span>
              </div>
              <Link to="/docker" aria-label="Open Docker" className="text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)]">
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold text-[color:var(--launcher-fg)] tabular-nums">
                {docker.running}
                <span className="text-sm font-normal text-[color:var(--launcher-fg)]/60"> / {docker.total}</span>
              </span>
              <span className="text-[11px] text-status-online-ink">Running</span>
            </div>
          </div>,
        );

      case 'proxmox':
        if (!proxmox) return null;
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[color:var(--launcher-fg)]">
                <Box className="h-3.5 w-3.5 text-accent" />
                <span>Virtualization</span>
              </div>
              <Link
                to="/virtualization"
                aria-label="Open Virtualization"
                className="text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-[color:var(--launcher-fg)]/5 p-2">
                <div className="text-sm font-semibold text-[color:var(--launcher-fg)] tabular-nums">{proxmox.nodes}</div>
                <div className="text-[10px] text-[color:var(--launcher-fg)]/65">Nodes</div>
              </div>
              <div className="rounded-xl bg-[color:var(--launcher-fg)]/5 p-2">
                <div className="text-sm font-semibold text-accent tabular-nums">
                  {proxmox.guests}
                </div>
                <div className="text-[10px] text-[color:var(--launcher-fg)]/65">VMs / LXC</div>
              </div>
            </div>
          </div>,
        );

      case 'storage':
        if (!storage) return null;
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[color:var(--launcher-fg)]">
                <Database className="h-3.5 w-3.5 text-accent" />
                <span>Storage Pools</span>
              </div>
              <Link
                to="/storage"
                aria-label="Open Storage"
                className="text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-[color:var(--launcher-fg)]/5 p-2">
                <div className="text-sm font-semibold text-[color:var(--launcher-fg)] tabular-nums">{storage.pools}</div>
                <div className="text-[10px] text-[color:var(--launcher-fg)]/65">TrueNAS Pools</div>
              </div>
              <div className="rounded-xl bg-[color:var(--launcher-fg)]/5 p-2">
                <div className="text-sm font-semibold text-status-info-ink tabular-nums">
                  {storage.datastores}
                </div>
                <div className="text-[10px] text-[color:var(--launcher-fg)]/65">PBS Stores</div>
              </div>
            </div>
          </div>,
        );

      case 'integrations':
        if (integrations.length === 0) return null;
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[color:var(--launcher-fg)]">
                <Layers className="h-3.5 w-3.5 text-accent" />
                <span>Integrations</span>
              </div>
              <Link
                to="/integrations"
                aria-label="Open Integrations"
                className="text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="space-y-2">
              {integrations.slice(0, 2).map((w) => (
                <div key={w.integration_id} className="rounded-xl bg-[color:var(--launcher-fg)]/5 px-2.5 py-2">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[color:var(--launcher-fg)] mb-1">
                    <span className="truncate">{w.name}</span>
                    <span className={w.status === 'ok' ? 'text-status-online-ink' : 'text-status-critical-ink'}>
                      {w.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[10px] text-[color:var(--launcher-fg)]/75">
                    {w.metrics.slice(0, 2).map((m) => (
                      <div key={m.label} className="truncate">
                        {m.label}: <span className="font-semibold text-[color:var(--launcher-fg)]">{m.value}</span>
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
                <p className="text-xs font-semibold text-[color:var(--launcher-fg)]">API Latency</p>
                <p className="text-[10px] text-[color:var(--launcher-fg)]/60">Backend round-trip</p>
              </div>
            </div>
            <span className="text-lg font-bold font-mono text-status-online-ink tabular-nums">
              {apiLatencyMs !== null ? `${apiLatencyMs}ms` : '—'}
            </span>
          </div>,
        );

      case 'alerts':
        return wrap(
          <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[color:var(--launcher-fg)]">
                <Bell className="h-3.5 w-3.5 text-accent" />
                <span>Notifications</span>
              </div>
              <Link
                to="/notifications"
                aria-label="Open Notifications"
                className="text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
            {alerts.length === 0 ? (
              <p className="text-xs text-[color:var(--launcher-fg)]/60">No recent notifications.</p>
            ) : (
              <ul className="space-y-1.5">
                {alerts.slice(0, 3).map((ev) => (
                  <li
                    key={ev.id}
                    className="rounded-lg bg-[color:var(--launcher-fg)]/5 px-2.5 py-1.5 text-xs text-[color:var(--launcher-fg)]/85 truncate"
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
            <div className="flex items-center justify-between text-xs font-semibold text-[color:var(--launcher-fg)]">
              <div className="flex items-center gap-2">
                <Newspaper className="h-3.5 w-3.5 text-accent" />
                <span>Tech &amp; Homelab News</span>
              </div>
              <span className="text-[10px] font-mono text-[color:var(--launcher-fg)]/62">HN</span>
            </div>
            {news.length === 0 ? (
              <p className="text-xs text-[color:var(--launcher-fg)]/60">Headlines unavailable offline.</p>
            ) : (
              <ul className="space-y-2">
                {news.map((item) => (
                  <li key={item.id}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-lg bg-[color:var(--launcher-fg)]/5 hover:bg-[color:var(--launcher-fg)]/10 px-2.5 py-1.5 transition-colors"
                    >
                      <p className="text-xs text-[color:var(--launcher-fg)]/90 line-clamp-2 leading-snug">
                        {item.title}
                      </p>
                      <span className="text-[10px] text-[color:var(--launcher-fg)]/62">{item.points} pts</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>,
        );
    }
  }

  const leftNodes = sideEnabled
    ? widgetLayout.left.map((id, i) => renderWidget(id, i)).filter(Boolean)
    : [];
  const rightNodes = sideEnabled
    ? widgetLayout.right.map((id, i) => renderWidget(id, i)).filter(Boolean)
    : [];
  const centerNodes = widgetLayout.center.map((id, i) => renderWidget(id, i)).filter(Boolean);

  const hasLeft = leftNodes.length > 0;
  const hasRight = rightNodes.length > 0;
  const containerMaxWidth = layoutPrefs.density === 'full' ? 'max-w-[1680px]' : 'max-w-[1440px]';

  const showImageBg =
    appearance.backgroundType === 'image' && Boolean(wallpaperUrl) && !bgImgError;

  return (
    <div
      style={rootStyle}
      data-apphub-shell={`${activePreset.shell.variant}-${activePreset.shell.density}`}
      className={`launcher-root launcher-density-${layoutPrefs.density} flex min-h-screen flex-col`}>
      {/* Full-viewport local wallpaper and neutral scrim */}
      <div className="fixed inset-0 -z-20 overflow-hidden">
        {showImageBg ? (
          <img
            src={wallpaperUrl}
            alt=""
            onError={() => setFailedWallpaperKey(wallpaperKey)}
            style={{ filter: `blur(${appearance.blurPx}px)` }}
            className="h-full w-full object-cover scale-105"
          />
        ) : (
          <div className="h-full w-full bg-bg" />
        )}
      </div>
      <div className="launcher-scrim fixed inset-0 -z-10" />

      <header className={`launcher-header w-full ${containerMaxWidth} mx-auto px-4 pb-3 pt-4 sm:px-6 launcher-animate-in`}>
        <div className="launcher-header-bar">
          <Link to="/console" className="launcher-brand" aria-label={`Open ${layoutPrefs.brandName} Operations Console`}>
            <span className="launcher-brand-mark">
              {layoutPrefs.brandLogoUrl ? (
                <img src={layoutPrefs.brandLogoUrl} alt="" className="h-5 w-5 object-contain" />
              ) : (
                <Hexagon className="h-4 w-4 text-accent" />
              )}
            </span>
            <span><strong>{layoutPrefs.brandName}</strong><small>App Hub</small></span>
          </Link>

          <div className="launcher-clock-block text-center text-[color:var(--launcher-fg)]">
            {layoutPrefs.showClock && (
              <div className="font-dotmatrix select-none text-4xl leading-none sm:text-5xl md:text-6xl">
                <span>{hours}</span><span className="launcher-colon-blink mx-0.5">:</span><span>{minutes}</span>
              </div>
            )}
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <span className="font-telemetry text-[11px] tracking-[0.12em] text-[color:var(--launcher-fg)]/75">{formattedDate}</span>
              {layoutPrefs.showWeatherHeader && weather?.temperature_c !== null && weather && (
                <span className="launcher-glass inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] text-[color:var(--launcher-fg)]/85">
                  {getWeatherIcon(weather.weather_code, 'h-3.5 w-3.5')}
                  <span className="font-telemetry">{Math.round(weather.temperature_c)}&deg;C</span>
                  <span className="text-[color:var(--launcher-fg)]/60">{weather.condition}</span>
                </span>
              )}
            </div>
          </div>

          <div className="launcher-header-actions">
            <div ref={notifRef} className="relative">
              <button
                type="button"
                aria-label={`Notifications${unreadAlertsCount > 0 ? ` (${unreadAlertsCount} unread)` : ''}`}
                aria-expanded={notifOpen}
                aria-haspopup="dialog"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="launcher-header-action relative cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadAlertsCount > 0 && (
                  <span
                    className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-telemetry text-[9px] font-bold text-[color:var(--color-accent-text)] shadow"
                    aria-hidden="true"
                  >
                    {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="Notifications"
                  className="launcher-glass-strong animate-modal-pop absolute right-0 top-11 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-2xl p-3.5 shadow-2xl"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[color:var(--launcher-fg)]/10">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[color:var(--launcher-fg)]">Notifications</span>
                      {unreadAlertsCount > 0 && (
                        <span className="rounded-full bg-accent/20 px-2 py-0.5 font-telemetry text-[10px] font-semibold text-accent">
                          {unreadAlertsCount} new
                        </span>
                      )}
                    </div>
                    {visibleAlerts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleClearAllAlerts()}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[color:var(--launcher-fg)]/75 hover:bg-[color:var(--launcher-fg)]/10 hover:text-[color:var(--launcher-fg)] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Clear all</span>
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5 max-h-64 overflow-y-auto space-y-2">
                    {visibleAlerts.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[color:var(--launcher-fg)]/60">
                        All caught up. No notifications.
                      </p>
                    ) : (
                      visibleAlerts.slice(0, 8).map((ev) => (
                        <div
                          key={ev.id}
                          className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                            ev.is_read
                              ? 'border-[color:var(--launcher-fg)]/5 bg-[color:var(--launcher-fg)]/[0.03] text-[color:var(--launcher-fg)]/65'
                              : 'border-accent/25 bg-[color:var(--launcher-fg)]/[0.08] text-[color:var(--launcher-fg)]/95'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-medium truncate">{ev.title}</p>
                            {ev.message && (
                              <p className="text-[11px] text-[color:var(--launcher-fg)]/65 line-clamp-2 mt-0.5">{ev.message}</p>
                            )}
                          </div>
                          <button
                            type="button"
                            aria-label={`Dismiss notification ${ev.title}`}
                            onClick={() => void handleDismissAlert(ev.id)}
                            className="shrink-0 rounded-md p-1 text-[color:var(--launcher-fg)]/62 hover:bg-[color:var(--launcher-fg)]/10 hover:text-[color:var(--launcher-fg)] cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-[color:var(--launcher-fg)]/10 flex justify-end">
                    <Link
                      to="/notifications"
                      onClick={() => setNotifOpen(false)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
                    >
                      <span>Open Notifications</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
            <ViewSwitcher />
          </div>
        </div>
      </header>

      <main className={`mx-auto flex w-full flex-1 ${containerMaxWidth} items-start px-4 pb-6 pt-4 sm:px-6`}>
        <div
          className={`launcher-stage launcher-stage-${sideEnabled ? 'with-rails' : 'center-only'}`}
        >
          {sideEnabled && (
            <aside aria-label="Left App Hub widgets" className="launcher-rail launcher-left-rail">
              <section className="launcher-glass rounded-2xl p-3.5">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="launcher-micro-label">{todayParts.weekday}</p>
                    <p className="mt-1 font-telemetry text-3xl font-medium leading-none text-[color:var(--launcher-fg)]">{todayParts.day}</p>
                    <p className="mt-1 text-xs text-[color:var(--launcher-fg)]/65">{todayParts.monthYear}</p>
                  </div>
                  <CalendarClock className="h-4 w-4 text-[color:var(--launcher-fg)]/62" strokeWidth={1.5} />
                </div>
                <div className="mt-3 border-t border-[color:var(--launcher-fg)]/10 pt-2">
                  <LauncherMonthCalendar now={now} />
                </div>
              </section>

              <section className="launcher-glass rounded-2xl p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="launcher-micro-label flex items-center gap-1.5"><Bookmark className="h-3 w-3" strokeWidth={1.5} /> Quick bookmarks</h2>
                  <Link to="/services" aria-label="Manage bookmarks" className="text-[color:var(--launcher-fg)]/62 hover:text-[color:var(--launcher-fg)]"><ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} /></Link>
                </div>
                {favoriteServices.length ? (
                  <ul className="space-y-1">
                    {favoriteServices.slice(0, 4).map((svc) => (
                      <li key={svc.id}><a href={svc.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs text-[color:var(--launcher-fg)]/80 transition-colors hover:bg-[color:var(--launcher-fg)]/[0.06] hover:text-[color:var(--launcher-fg)]"><span className="truncate">{svc.name}</span><span className={`h-1.5 w-1.5 shrink-0 rounded-full ${svc.last_status === 'up' ? 'launcher-status-up' : svc.last_status === 'down' ? 'launcher-status-down' : 'bg-[color:var(--launcher-fg)]/30'}`} /></a></li>
                    ))}
                  </ul>
                ) : <p className="text-xs text-[color:var(--launcher-fg)]/62">No bookmarked services</p>}
              </section>

              <section className="launcher-glass rounded-2xl p-3.5">
                <div className="mb-2 flex items-center gap-1.5"><Activity className="h-3.5 w-3.5 text-[color:var(--launcher-fg)]/62" strokeWidth={1.5} /><h2 className="launcher-micro-label">Recent activity</h2></div>
                {alerts.length ? <ul className="space-y-1.5">{alerts.slice(0, 3).map((event) => <li key={event.id} className="truncate border-l border-[color:var(--launcher-fg)]/15 pl-2 text-xs text-[color:var(--launcher-fg)]/70" title={event.title}>{event.title}</li>)}</ul> : <p className="text-xs text-[color:var(--launcher-fg)]/62">No recent activity</p>}
              </section>
              {hasLeft && <section aria-label="Additional left widgets" className="flex flex-col gap-3">{leftNodes.filter((_, index) => widgetLayout.left[index] !== 'bookmarks' && widgetLayout.left[index] !== 'calendar' && widgetLayout.left[index] !== 'today' && widgetLayout.left[index] !== 'alerts')}</section>}
            </aside>
          )}

          <section className="launcher-center flex min-w-0 flex-col items-center gap-4 launcher-animate-in">
            <form onSubmit={handleSearchSubmit} className="w-full">
              <div className="launcher-glass launcher-search flex items-center gap-3 rounded-2xl px-4 py-3 focus-within:border-[color:var(--launcher-fg)]/25">
                <Search className="h-4 w-4 text-[color:var(--launcher-fg)]/60 shrink-0" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
                  placeholder="Search services, IP, or web..."
                  aria-label="Search services or web"
                  className="w-full bg-transparent text-sm text-[color:var(--launcher-fg)] placeholder:text-[color:var(--launcher-fg)]/62 focus:outline-none"
                />
                <kbd className="hidden shrink-0 rounded-md border border-[color:var(--launcher-fg)]/10 px-1.5 py-1 font-telemetry text-[10px] text-[color:var(--launcher-fg)]/62 sm:inline-flex">⌘K</kbd>
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                  setQuery('');
                  setPage(0);
                }}
                    aria-label="Clear search"
                    className="text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)] cursor-pointer rounded-md p-0.5 focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </form>

            {/* Category Pills + Tile/Row/Compact Switcher */}
            <div className="launcher-service-controls w-full">
              <div className="launcher-glass flex min-w-0 flex-1 items-center gap-1 rounded-2xl p-1">
                <button
                  type="button"
                  onClick={() => scrollCategories(-1)}
                  aria-label="Scroll categories left"
                  className="shrink-0 rounded-full p-1.5 text-[color:var(--launcher-fg)]/65 hover:bg-[color:var(--launcher-fg)]/10 hover:text-[color:var(--launcher-fg)] cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <div
                  ref={catListRef}
                  role="tablist"
                  aria-label="Service categories"
                  onWheel={(e) => {
                    if (e.deltaY !== 0 && catListRef.current) {
                      catListRef.current.scrollLeft += e.deltaY;
                    }
                  }}
                  className="launcher-category-list flex flex-1 items-center gap-1"
                >
                  {categories.length > 1 &&
                    categories.map((cat) => {
                      const active = activeCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            setSelectedCategory(cat);
                            setPage(0);
                          }}
                          className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                            active ? 'border-[color:var(--launcher-fg)]/20 bg-[color:var(--launcher-fg)]/15 text-[color:var(--launcher-fg)]' : 'border-transparent text-[color:var(--launcher-fg)]/75 hover:bg-[color:var(--launcher-fg)]/[0.08] hover:text-[color:var(--launcher-fg)]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                </div>
                <button
                  type="button"
                  onClick={() => scrollCategories(1)}
                  aria-label="Scroll categories right"
                  className="shrink-0 rounded-full p-1.5 text-[color:var(--launcher-fg)]/65 hover:bg-[color:var(--launcher-fg)]/10 hover:text-[color:var(--launcher-fg)] cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div
                className="launcher-display-switcher launcher-glass rounded-full p-1 flex items-center gap-0.5"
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
                          : 'text-[color:var(--launcher-fg)]/70 hover:text-[color:var(--launcher-fg)] hover:bg-[color:var(--launcher-fg)]/10'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="launcher-shortcut-heading w-full">
              <div>
                <p className="launcher-micro-label text-[color:var(--launcher-fg)]/95">Service shortcuts</p>
                <p className="mt-0.5 text-xs text-[color:var(--launcher-fg)]/80">Open a configured service or search the web from this workspace.</p>
              </div>
              <span className="launcher-shortcut-count font-telemetry">{filteredServices.length} available</span>
            </div>

            <div className="w-full">
              {loading && services.length === 0 ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {Array.from({ length: 12 }, (_, idx) => (
                    <div
                      key={idx}
                      className="launcher-tile h-[112px] rounded-[18px] animate-pulse bg-[color:var(--launcher-fg)]/5"
                    />
                  ))}
                </div>
              ) : pagedServices.length === 0 ? (
                <div className="launcher-glass rounded-2xl p-8 text-center space-y-2">
                  <p className="text-sm text-[color:var(--launcher-fg)]/85">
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
                <div className="relative flex w-full items-center gap-2">
                  {totalPages > 1 && (
                    <button
                      type="button"
                      onClick={() => setPage((p) => (p - 1 + totalPages) % totalPages)}
                      aria-label="Previous page"
                      className="hidden sm:flex launcher-glass h-9 w-9 shrink-0 items-center justify-center rounded-full text-[color:var(--launcher-fg)]/80 hover:text-[color:var(--launcher-fg)] cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                  )}

                  <div className={`launcher-service-grid launcher-service-${layoutPrefs.serviceDisplay}`}>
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
                      className="hidden sm:flex launcher-glass h-9 w-9 shrink-0 items-center justify-center rounded-full text-[color:var(--launcher-fg)]/80 hover:text-[color:var(--launcher-fg)] cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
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
                    className="sm:hidden launcher-glass h-7 w-7 flex items-center justify-center rounded-full text-[color:var(--launcher-fg)]/80"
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
                        safePage === idx ? 'w-5 bg-[color:var(--launcher-fg)]' : 'w-2 bg-[color:var(--launcher-fg)]/35 hover:bg-[color:var(--launcher-fg)]/60'
                      }`}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={() => setPage((p) => (p + 1) % totalPages)}
                    aria-label="Next page"
                    className="sm:hidden launcher-glass h-7 w-7 flex items-center justify-center rounded-full text-[color:var(--launcher-fg)]/80"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
            {centerNodes.length > 0 && <section aria-label="Center App Hub widgets" className="w-full grid grid-cols-1 gap-3 sm:grid-cols-2">{centerNodes}</section>}
          </section>

          {sideEnabled && (
            <aside aria-label="Right App Hub widgets" className="launcher-rail launcher-right-rail">
              <section className="launcher-glass rounded-2xl p-3.5">
                <div className="mb-3 flex items-center justify-between">
                  <div><h2 className="launcher-micro-label">Node telemetry</h2><p className="mt-1 truncate text-xs font-medium text-[color:var(--launcher-fg)]/85">{host?.name ?? 'Primary node'}</p></div>
                  <Link to="/monitor" aria-label="Open monitor" className="text-[color:var(--launcher-fg)]/62 hover:text-[color:var(--launcher-fg)]"><ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} /></Link>
                </div>
                {host?.latest ? ([
                  { label: 'CPU', value: host.latest.cpu_pct, detail: host.latest.cpu_pct === null ? '—' : `${host.latest.cpu_pct.toFixed(1)}%` },
                  { label: 'RAM', value: host.latest.mem_pct, detail: host.latest.mem_used_bytes !== null && host.latest.mem_total_bytes !== null ? `${(host.latest.mem_used_bytes / 1024 ** 3).toFixed(1)} / ${(host.latest.mem_total_bytes / 1024 ** 3).toFixed(1)} GB · ${host.latest.mem_pct?.toFixed(1) ?? '—'}%` : `${host.latest.mem_pct?.toFixed(1) ?? '—'}%` },
                  { label: 'Storage', value: host.latest.disk_pct, detail: host.latest.disk_used_bytes !== null && host.latest.disk_total_bytes !== null ? `${(host.latest.disk_used_bytes / 1024 ** 3).toFixed(1)} / ${(host.latest.disk_total_bytes / 1024 ** 3).toFixed(1)} GB · ${host.latest.disk_pct?.toFixed(1) ?? '—'}%` : `${host.latest.disk_pct?.toFixed(1) ?? '—'}%` },
                ]).map((metric) => <div key={metric.label} className="mb-3 last:mb-0"><div className="mb-1 flex items-baseline justify-between gap-2"><span className="launcher-micro-label">{metric.label}</span><span className="font-telemetry text-[10px] text-[color:var(--launcher-fg)]/80">{metric.label === 'CPU' ? metric.detail : metric.detail}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--launcher-fg)]/10"><div className="h-full rounded-full bg-[color:var(--launcher-fg)]/65" style={{ width: `${Math.max(0, Math.min(100, metric.value ?? 0))}%` }} /></div></div>) : <p className="text-xs text-[color:var(--launcher-fg)]/62">Waiting for host metrics</p>}
              </section>

              <section className="launcher-glass rounded-2xl p-3.5">
                <div className="mb-2 flex items-center justify-between"><h2 className="launcher-micro-label flex items-center gap-1.5"><Layers className="h-3 w-3" strokeWidth={1.5} /> Live integrations</h2><Link to="/integrations" aria-label="Open integrations" className="text-[color:var(--launcher-fg)]/62 hover:text-[color:var(--launcher-fg)]"><ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} /></Link></div>
                {integrations.length ? <div className="space-y-2">{integrations.slice(0, 2).map((item) => <div key={item.integration_id} className="border-t border-[color:var(--launcher-fg)]/10 pt-2 first:border-0 first:pt-0"><div className="flex items-center justify-between gap-2"><span className="truncate text-xs text-[color:var(--launcher-fg)]/80">{item.name}</span><span className={`font-telemetry text-[9px] uppercase ${item.status === 'ok' ? 'text-status-online-ink' : 'text-status-warning-ink'}`}>{item.status}</span></div>{item.metrics.slice(0, 2).map((metric) => <div key={metric.label} className="mt-1 flex justify-between gap-2 text-[10px] text-[color:var(--launcher-fg)]/62"><span className="truncate">{metric.label}</span><span className="truncate font-telemetry text-[color:var(--launcher-fg)]/75">{metric.value}</span></div>)}</div>)}</div> : <p className="text-xs text-[color:var(--launcher-fg)]/62">No integration metrics</p>}
              </section>
              {hasRight && <section aria-label="Additional right widgets" className="flex flex-col gap-3">{rightNodes.filter((_, index) => !['host', 'integrations', 'bookmarks', 'alerts', 'calendar', 'today'].includes(widgetLayout.right[index]))}</section>}
            </aside>
          )}
        </div>
      </main>

      <footer
        className="pointer-events-none fixed bottom-3 right-4 z-10 flex items-center gap-2 rounded-full bg-[var(--launcher-overlay)] px-3 py-1 backdrop-blur-sm border border-[color:var(--launcher-fg)]/10 font-telemetry text-[10px] tracking-wider text-[color:var(--launcher-fg)]/70 select-none"
        aria-label="Application version watermark"
      >
        <span>{layoutPrefs.brandName}</span>
        <span aria-hidden="true">·</span>
        <span>v{version || '3.3.1'}</span>
      </footer>
    </div>
  );
}
