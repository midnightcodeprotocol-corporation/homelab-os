import { useSyncExternalStore } from 'react';

export type ViewMode = 'launcher' | 'classic' | 'kiosk';
export type LauncherWidgetId =
  | 'today'
  | 'calendar'
  | 'bookmarks'
  | 'notes'
  | 'weather'
  | 'week'
  | 'year'
  | 'timer'
  | 'host'
  | 'summary'
  | 'docker'
  | 'proxmox'
  | 'storage'
  | 'integrations'
  | 'network'
  | 'alerts'
  | 'news';
export type WidgetColumn = 'left' | 'right' | 'hidden';
export type BackgroundPresetId = 'aurora' | 'ocean' | 'midnight' | 'emerald' | 'sunset';
export type LauncherDensity = 'minimal' | 'balanced' | 'full';
export type ServiceDisplayMode = 'tile' | 'row' | 'compact';

export interface WidgetLayout {
  left: LauncherWidgetId[];
  right: LauncherWidgetId[];
  hidden: LauncherWidgetId[];
}

export interface LauncherAppearance {
  backgroundType: 'gradient' | 'image';
  presetId: BackgroundPresetId;
  blurPx: number;
  overlayOpacity: number;
  cardOpacity: number;
  tileOpacity: number;
}

export interface LauncherLayoutPrefs {
  density: LauncherDensity;
  serviceDisplay: ServiceDisplayMode;
  gridColumns: 2 | 3 | 4 | 5 | 6;
  tilesPerPage: 6 | 9 | 12 | 16 | 20 | 24;
  showClock: boolean;
  showWeatherHeader: boolean;
}

export interface WidgetMeta {
  id: LauncherWidgetId;
  title: string;
  description: string;
  category: 'Core' | 'Infrastructure' | 'Activity' | 'News & Focus';
}

export const BACKGROUND_PRESETS: Array<{
  id: BackgroundPresetId;
  label: string;
  css: string;
}> = [
  {
    id: 'aurora',
    label: 'Aurora',
    css: 'radial-gradient(circle at 18% 20%, color-mix(in srgb, var(--color-accent) 26%, transparent), transparent 48%), radial-gradient(circle at 82% 28%, rgba(56, 189, 248, 0.24), transparent 52%), linear-gradient(145deg, #0b1622 0%, #102a36 45%, #1d1b28 100%)',
  },
  {
    id: 'ocean',
    label: 'Deep Ocean',
    css: 'radial-gradient(circle at 25% 15%, rgba(14, 165, 233, 0.28), transparent 50%), radial-gradient(circle at 80% 80%, rgba(99, 102, 241, 0.24), transparent 52%), linear-gradient(155deg, #060d18 0%, #0b2239 50%, #091426 100%)',
  },
  {
    id: 'midnight',
    label: 'Midnight Slate',
    css: 'radial-gradient(circle at 75% 20%, rgba(168, 85, 247, 0.22), transparent 45%), linear-gradient(160deg, #05070c 0%, #111827 55%, #090d16 100%)',
  },
  {
    id: 'emerald',
    label: 'Forest Matrix',
    css: 'radial-gradient(circle at 20% 25%, rgba(16, 185, 129, 0.25), transparent 48%), radial-gradient(circle at 85% 75%, rgba(6, 182, 212, 0.2), transparent 50%), linear-gradient(150deg, #061412 0%, #0d2824 50%, #091318 100%)',
  },
  {
    id: 'sunset',
    label: 'Warm Dusk',
    css: 'radial-gradient(circle at 20% 20%, rgba(244, 63, 94, 0.24), transparent 48%), radial-gradient(circle at 80% 30%, rgba(245, 158, 11, 0.2), transparent 50%), linear-gradient(145deg, #170c14 0%, #261423 50%, #11131d 100%)',
  },
];

export const LAUNCHER_WIDGET_META: Record<LauncherWidgetId, WidgetMeta> = {
  today: {
    id: 'today',
    title: 'Today Date',
    description: 'Current weekday, day number, and month',
    category: 'Core',
  },
  calendar: {
    id: 'calendar',
    title: 'Month Calendar',
    description: 'Full monthly calendar grid with today highlighted',
    category: 'Core',
  },
  bookmarks: {
    id: 'bookmarks',
    title: 'Favorite Bookmarks',
    description: 'Quick links to your starred services',
    category: 'Core',
  },
  weather: {
    id: 'weather',
    title: 'Weather Detail',
    description: 'Temperature, condition, and location',
    category: 'Core',
  },
  week: {
    id: 'week',
    title: 'Week Strip',
    description: 'Monday to Sunday strip with today highlighted',
    category: 'Core',
  },
  year: {
    id: 'year',
    title: 'Year Progress',
    description: 'Percentage of the current year elapsed',
    category: 'Core',
  },
  timer: {
    id: 'timer',
    title: 'Focus Timer',
    description: 'Interactive 25-minute Pomodoro focus ring',
    category: 'News & Focus',
  },
  news: {
    id: 'news',
    title: 'Tech & Homelab News',
    description: 'Live top tech headlines (Hacker News)',
    category: 'News & Focus',
  },
  host: {
    id: 'host',
    title: 'Server Stats',
    description: 'Primary online host CPU, memory, and storage',
    category: 'Infrastructure',
  },
  summary: {
    id: 'summary',
    title: 'Homelab Summary',
    description: 'Services online, hosts online, and notes count',
    category: 'Infrastructure',
  },
  docker: {
    id: 'docker',
    title: 'Docker Containers',
    description: 'Running vs total containers across endpoints',
    category: 'Infrastructure',
  },
  proxmox: {
    id: 'proxmox',
    title: 'Virtualization',
    description: 'Proxmox nodes and VM/LXC guest counts',
    category: 'Infrastructure',
  },
  storage: {
    id: 'storage',
    title: 'Storage Pools',
    description: 'TrueNAS pools & PBS datastores count',
    category: 'Infrastructure',
  },
  integrations: {
    id: 'integrations',
    title: 'Integration Metrics',
    description: 'Live stats from configured integrations',
    category: 'Infrastructure',
  },
  network: {
    id: 'network',
    title: 'API Latency',
    description: 'Live round-trip response time to Homelab OS',
    category: 'Infrastructure',
  },
  notes: {
    id: 'notes',
    title: 'Quick Notes',
    description: 'Latest homelab notes and reminders',
    category: 'Activity',
  },
  alerts: {
    id: 'alerts',
    title: 'Recent Notifications',
    description: 'Latest homelab alerts and unread events',
    category: 'Activity',
  },
};

export const DEFAULT_WIDGET_LAYOUT: WidgetLayout = {
  left: ['today', 'bookmarks', 'year'],
  right: ['weather', 'week', 'host', 'news'],
  hidden: [
    'calendar',
    'timer',
    'notes',
    'summary',
    'docker',
    'proxmox',
    'storage',
    'integrations',
    'network',
    'alerts',
  ],
};

export const DEFAULT_APPEARANCE: LauncherAppearance = {
  backgroundType: 'gradient',
  presetId: 'aurora',
  blurPx: 12,
  overlayOpacity: 35,
  cardOpacity: 46,
  tileOpacity: 8,
};

export const DEFAULT_LAYOUT_PREFS: LauncherLayoutPrefs = {
  density: 'balanced',
  serviceDisplay: 'tile',
  gridColumns: 4,
  tilesPerPage: 12,
  showClock: true,
  showWeatherHeader: true,
};

const ALL_WIDGET_IDS = Object.keys(LAUNCHER_WIDGET_META) as LauncherWidgetId[];

const VIEW_MODE_KEY = 'homelab_os_view_mode';
const WALLPAPER_KEY = 'homelab_os_wallpaper_url';
const RECENT_WALLPAPERS_KEY = 'homelab_os_recent_wallpapers_v1';
const SIDE_WIDGETS_KEY = 'homelab_os_side_widgets';
const WIDGET_LAYOUT_KEY = 'homelab_os_launcher_widgets_v1';
const APPEARANCE_KEY = 'homelab_os_launcher_appearance_v1';
const LAYOUT_PREFS_KEY = 'homelab_os_launcher_layout_v1';

interface LauncherPrefs {
  mode: ViewMode;
  wallpaperUrl: string;
  recentWallpapers: string[];
  showSideWidgets: boolean;
  widgetLayout: WidgetLayout;
  appearance: LauncherAppearance;
  layoutPrefs: LauncherLayoutPrefs;
}

/** Extract direct image URL if user pasted a Google Images wrapper link. */
export function normalizeWallpaperUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.hostname.includes('google.') &&
      parsed.pathname.includes('/imgres') &&
      parsed.searchParams.has('imgurl')
    ) {
      const inner = parsed.searchParams.get('imgurl') ?? '';
      if (inner) return inner;
    }
  } catch {
    // Keep trimmed string if not a valid URL
  }
  return trimmed;
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

function cloneDefaultLayout(): WidgetLayout {
  return {
    left: [...DEFAULT_WIDGET_LAYOUT.left],
    right: [...DEFAULT_WIDGET_LAYOUT.right],
    hidden: [...DEFAULT_WIDGET_LAYOUT.hidden],
  };
}

function sanitizeLayout(raw: unknown): WidgetLayout {
  if (!raw || typeof raw !== 'object') return cloneDefaultLayout();
  const obj = raw as Record<string, unknown>;
  const seen = new Set<LauncherWidgetId>();

  const pickList = (val: unknown): LauncherWidgetId[] => {
    if (!Array.isArray(val)) return [];
    const out: LauncherWidgetId[] = [];
    for (const item of val) {
      if (
        typeof item === 'string' &&
        (ALL_WIDGET_IDS as string[]).includes(item) &&
        !seen.has(item as LauncherWidgetId)
      ) {
        const id = item as LauncherWidgetId;
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  };

  const left = pickList(obj.left);
  const right = pickList(obj.right);
  const hidden = pickList(obj.hidden);

  for (const id of ALL_WIDGET_IDS) {
    if (!seen.has(id)) {
      hidden.push(id);
    }
  }

  return { left, right, hidden };
}

function clamp(num: unknown, min: number, max: number, fallback: number): number {
  if (typeof num !== 'number' || Number.isNaN(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeAppearance(raw: unknown, wallpaperUrl: string): LauncherAppearance {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_APPEARANCE,
      backgroundType: wallpaperUrl ? 'image' : 'gradient',
    };
  }
  const obj = raw as Record<string, unknown>;
  const validPreset = BACKGROUND_PRESETS.some((p) => p.id === obj.presetId)
    ? (obj.presetId as BackgroundPresetId)
    : DEFAULT_APPEARANCE.presetId;

  const backgroundType =
    obj.backgroundType === 'image' || obj.backgroundType === 'gradient'
      ? obj.backgroundType
      : wallpaperUrl
        ? 'image'
        : 'gradient';

  return {
    backgroundType,
    presetId: validPreset,
    blurPx: clamp(obj.blurPx, 0, 24, DEFAULT_APPEARANCE.blurPx),
    overlayOpacity: clamp(obj.overlayOpacity, 0, 85, DEFAULT_APPEARANCE.overlayOpacity),
    cardOpacity: clamp(obj.cardOpacity, 10, 85, DEFAULT_APPEARANCE.cardOpacity),
    tileOpacity: clamp(obj.tileOpacity, 4, 40, DEFAULT_APPEARANCE.tileOpacity),
  };
}

function sanitizeLayoutPrefs(raw: unknown): LauncherLayoutPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LAYOUT_PREFS };
  const obj = raw as Record<string, unknown>;
  const density: LauncherDensity =
    obj.density === 'minimal' || obj.density === 'balanced' || obj.density === 'full'
      ? obj.density
      : DEFAULT_LAYOUT_PREFS.density;
  const serviceDisplay: ServiceDisplayMode =
    obj.serviceDisplay === 'tile' || obj.serviceDisplay === 'row' || obj.serviceDisplay === 'compact'
      ? obj.serviceDisplay
      : DEFAULT_LAYOUT_PREFS.serviceDisplay;
  const gridColumns = ([2, 3, 4, 5, 6] as const).includes(obj.gridColumns as 4)
    ? (obj.gridColumns as 2 | 3 | 4 | 5 | 6)
    : DEFAULT_LAYOUT_PREFS.gridColumns;
  const tilesPerPage = ([6, 9, 12, 16, 20, 24] as const).includes(obj.tilesPerPage as 12)
    ? (obj.tilesPerPage as 6 | 9 | 12 | 16 | 20 | 24)
    : DEFAULT_LAYOUT_PREFS.tilesPerPage;

  return {
    density,
    serviceDisplay,
    gridColumns,
    tilesPerPage,
    showClock: typeof obj.showClock === 'boolean' ? obj.showClock : true,
    showWeatherHeader: typeof obj.showWeatherHeader === 'boolean' ? obj.showWeatherHeader : true,
  };
}

function loadInitialPrefs(): LauncherPrefs {
  const savedMode = readStorage(VIEW_MODE_KEY);
  const mode: ViewMode =
    savedMode === 'launcher' || savedMode === 'classic' || savedMode === 'kiosk'
      ? savedMode
      : 'launcher';

  const rawWallpaper = readStorage(WALLPAPER_KEY) ?? '';
  const wallpaperUrl = normalizeWallpaperUrl(rawWallpaper);

  let recentWallpapers: string[] = [];
  const savedRecent = readStorage(RECENT_WALLPAPERS_KEY);
  if (savedRecent) {
    try {
      const parsed = JSON.parse(savedRecent);
      if (Array.isArray(parsed)) {
        recentWallpapers = parsed.filter((u): u is string => typeof u === 'string' && u.length > 0).slice(0, 8);
      }
    } catch {
      recentWallpapers = [];
    }
  }

  const savedSide = readStorage(SIDE_WIDGETS_KEY);
  const showSideWidgets = savedSide === null ? true : savedSide === 'true';

  let widgetLayout = cloneDefaultLayout();
  const savedLayout = readStorage(WIDGET_LAYOUT_KEY);
  if (savedLayout) {
    try {
      widgetLayout = sanitizeLayout(JSON.parse(savedLayout));
    } catch {
      widgetLayout = cloneDefaultLayout();
    }
  }

  let appearance = sanitizeAppearance(null, wallpaperUrl);
  const savedAppearance = readStorage(APPEARANCE_KEY);
  if (savedAppearance) {
    try {
      appearance = sanitizeAppearance(JSON.parse(savedAppearance), wallpaperUrl);
    } catch {
      appearance = sanitizeAppearance(null, wallpaperUrl);
    }
  }

  let layoutPrefs = { ...DEFAULT_LAYOUT_PREFS };
  const savedLayoutPrefs = readStorage(LAYOUT_PREFS_KEY);
  if (savedLayoutPrefs) {
    try {
      layoutPrefs = sanitizeLayoutPrefs(JSON.parse(savedLayoutPrefs));
    } catch {
      layoutPrefs = { ...DEFAULT_LAYOUT_PREFS };
    }
  }

  return {
    mode,
    wallpaperUrl,
    recentWallpapers,
    showSideWidgets,
    widgetLayout,
    appearance,
    layoutPrefs,
  };
}

let state: LauncherPrefs = loadInitialPrefs();
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): LauncherPrefs {
  return state;
}

export function setViewMode(mode: ViewMode): void {
  if (state.mode === mode) return;
  state = { ...state, mode };
  writeStorage(VIEW_MODE_KEY, mode);
  emit();
}

export function setWallpaperUrl(rawUrl: string): void {
  const normalized = normalizeWallpaperUrl(rawUrl);
  const nextAppearance: LauncherAppearance = {
    ...state.appearance,
    backgroundType: normalized ? 'image' : 'gradient',
  };
  let nextRecent = state.recentWallpapers;
  if (normalized) {
    nextRecent = [normalized, ...state.recentWallpapers.filter((u) => u !== normalized)].slice(0, 8);
    writeStorage(RECENT_WALLPAPERS_KEY, JSON.stringify(nextRecent));
  }
  state = {
    ...state,
    wallpaperUrl: normalized,
    recentWallpapers: nextRecent,
    appearance: nextAppearance,
  };
  writeStorage(WALLPAPER_KEY, normalized);
  writeStorage(APPEARANCE_KEY, JSON.stringify(nextAppearance));
  emit();
}

export function removeRecentWallpaper(url: string): void {
  const nextRecent = state.recentWallpapers.filter((u) => u !== url);
  state = { ...state, recentWallpapers: nextRecent };
  writeStorage(RECENT_WALLPAPERS_KEY, JSON.stringify(nextRecent));
  emit();
}

export function setShowSideWidgets(showSideWidgets: boolean): void {
  if (state.showSideWidgets === showSideWidgets) return;
  state = { ...state, showSideWidgets };
  writeStorage(SIDE_WIDGETS_KEY, String(showSideWidgets));
  emit();
}

export function updateAppearance(patch: Partial<LauncherAppearance>): void {
  const next = sanitizeAppearance({ ...state.appearance, ...patch }, state.wallpaperUrl);
  state = { ...state, appearance: next };
  writeStorage(APPEARANCE_KEY, JSON.stringify(next));
  emit();
}

export function updateLayoutPrefs(patch: Partial<LauncherLayoutPrefs>): void {
  const next = sanitizeLayoutPrefs({ ...state.layoutPrefs, ...patch });
  state = { ...state, layoutPrefs: next };
  writeStorage(LAYOUT_PREFS_KEY, JSON.stringify(next));
  emit();
}

export function resetAppearance(): void {
  const next = { ...DEFAULT_APPEARANCE };
  state = { ...state, wallpaperUrl: '', appearance: next };
  writeStorage(WALLPAPER_KEY, '');
  writeStorage(APPEARANCE_KEY, JSON.stringify(next));
  emit();
}

export function moveWidget(
  widgetId: LauncherWidgetId,
  targetColumn: WidgetColumn,
  targetIndex?: number,
): void {
  const next: WidgetLayout = {
    left: state.widgetLayout.left.filter((id) => id !== widgetId),
    right: state.widgetLayout.right.filter((id) => id !== widgetId),
    hidden: state.widgetLayout.hidden.filter((id) => id !== widgetId),
  };

  const dest = [...next[targetColumn]];
  const clampedIdx =
    targetIndex === undefined ? dest.length : Math.max(0, Math.min(targetIndex, dest.length));
  dest.splice(clampedIdx, 0, widgetId);
  next[targetColumn] = dest;

  state = { ...state, widgetLayout: next };
  writeStorage(WIDGET_LAYOUT_KEY, JSON.stringify(next));
  emit();
}

export function resetWidgetLayout(): void {
  const next = cloneDefaultLayout();
  state = { ...state, widgetLayout: next };
  writeStorage(WIDGET_LAYOUT_KEY, JSON.stringify(next));
  emit();
}

export function getRouteForViewMode(mode: ViewMode): string {
  switch (mode) {
    case 'classic':
      return '/dashboard';
    case 'kiosk':
      return '/kiosk';
    default:
      return '/';
  }
}

export function useLauncherPrefs() {
  const prefs = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return {
    ...prefs,
    setViewMode,
    setWallpaperUrl,
    removeRecentWallpaper,
    setShowSideWidgets,
    updateAppearance,
    updateLayoutPrefs,
    resetAppearance,
    moveWidget,
    resetWidgetLayout,
  };
}
