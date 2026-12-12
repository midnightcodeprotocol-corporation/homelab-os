import { useSyncExternalStore } from 'react';
import {
  fetchDashboardPreferences,
  updateDashboardPreferences,
} from '../services/api';
import {
  MODE_ORDER,
  getModeRoute,
  normalizeModeId,
  type ModeId,
} from '../config/modes.ts';
import {
  DEFAULT_WIDGET_LAYOUT,
  cloneWidgetLayout,
  sanitizeWidgetLayout,
  type LauncherWidgetId,
  type WidgetColumn,
  type WidgetLayout,
} from '../config/widgets.ts';
import {
  APP_HUB_PRESETS,
  CONSOLE_PRESETS,
  WALLBOARD_PRESETS,
  defaultBuiltInPreset,
  findBuiltInPreset,
  getBuiltInPresetById,
  type AppHubPresetId,
  type ConsolePresetId,
  type WallboardPresetId,
} from '../presets/catalog.ts';
import {
  BASE_THEME,
  DEFAULT_ASSETS,
  DEFAULT_COLOR_PREFS,
  DEFAULT_COMPONENTS,
  DEFAULT_MOTION,
  DEFAULT_PERFORMANCE_PREFS,
  DEFAULT_SHELL,
  DEFAULT_TOPOLOGY_PREFS,
  PRESET_LIMITS,
  PRESET_SCHEMA_VERSION,
  clearColorOverride as clearColorOverrideInPrefs,
  clonePreset,
  emptyColorOverrides,
  parsePresetJson,
  presetAppliesToMode,
  sanitizeColorOverride,
  sanitizeColorPrefs,
  sanitizeDevicePerformance,
  sanitizePerformancePrefs,
  sanitizePresetList,
  sanitizeTopologyPrefs,
  serializePreset,
  type BackgroundPresetId,
  type ColorOverride,
  type ColorPrefs,
  type DevicePerformanceState,
  type GridColumnsPref,
  type LauncherDensity,
  type PartialThemeTokens,
  type PerformancePrefs,
  type PresetColorOverrides,
  type PresetDocument,
  type PresetScope,
  type PresetSelection,
  type ServiceDisplayMode,
  type ThemeName,
  type ThemePreference,
  type TilesPerPagePref,
  type TopologyPrefs,
} from '../presets/schema.ts';
import type {
  DashboardPreferences,
  DashboardPreferencesPayload,
} from '../types/system';

export type {
  AppHubPresetId,
  BackgroundPresetId,
  ColorOverride,
  ColorPrefs,
  ConsolePresetId,
  DevicePerformanceState,
  GridColumnsPref,
  LauncherDensity,
  PerformancePrefs,
  PresetColorOverrides,
  PresetDocument,
  PresetScope,
  PresetSelection,
  ServiceDisplayMode,
  ThemeName,
  ThemePreference,
  TilesPerPagePref,
  TopologyPrefs,
  WallboardPresetId,
};
export type { LauncherWidgetId, WidgetColumn, WidgetLayout };
export {
  APP_HUB_PRESETS,
  CONSOLE_PRESETS,
  DEFAULT_COLOR_PREFS,
  DEFAULT_PERFORMANCE_PREFS,
  DEFAULT_TOPOLOGY_PREFS,
  DEFAULT_WIDGET_LAYOUT,
  PRESET_LIMITS,
  WALLBOARD_PRESETS,
};

export interface CustomFieldDef {
  id: string;
  key: string;
  label: string;
  target: 'service' | 'device' | 'widget';
  visible: boolean;
  order: number;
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
  gridColumns: GridColumnsPref;
  tilesPerPage: TilesPerPagePref;
  showClock: boolean;
  showWeatherHeader: boolean;
  brandName: string;
  brandLogoUrl: string;
  appHubPreset: AppHubPresetId;
  consolePreset: ConsolePresetId;
  wallboardPreset: WallboardPresetId;
  explorerSidebar: boolean;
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
    title: 'Planner Calendar',
    description: 'Monthly calendar with tasks by due date and per-day quick add',
    category: 'Core',
  },
  bookmarks: {
    id: 'bookmarks',
    title: 'Favorite Bookmarks',
    description: 'Quick links to your starred services',
    category: 'Core',
  },
  shortcuts: {
    id: 'shortcuts',
    title: 'Service Shortcuts',
    description: 'Favorite personal links for frequently used tools',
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
    description: 'Pomodoro focus ring with saved daily focus sessions',
    category: 'News & Focus',
  },
  'task-list': {
    id: 'task-list',
    title: 'Task List',
    description: 'Personal tasks with due dates, completion, and quick add',
    category: 'Activity',
  },
  kanban: {
    id: 'kanban',
    title: 'Kanban Board',
    description: 'To do, in progress, and done columns for personal tasks',
    category: 'Activity',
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
  gridColumns: 'auto',
  tilesPerPage: 'auto',
  showClock: true,
  showWeatherHeader: true,
  brandName: 'Homelab OS',
  brandLogoUrl: '',
  appHubPreset: 'glass-wallpaper',
  consolePreset: 'obsidian-ops',
  wallboardPreset: 'command-center',
  explorerSidebar: false,
};

const VIEW_MODE_KEY = 'homelab_os_view_mode';
const WALLPAPER_KEY = 'homelab_os_wallpaper_url';
const RECENT_WALLPAPERS_KEY = 'homelab_os_recent_wallpapers_v1';
const SIDE_WIDGETS_KEY = 'homelab_os_side_widgets';
const WIDGET_LAYOUT_KEY = 'homelab_os_launcher_widgets_v1';
const APPEARANCE_KEY = 'homelab_os_launcher_appearance_v1';
const LAYOUT_PREFS_KEY = 'homelab_os_launcher_layout_v1';
const PERFORMANCE_PREFS_KEY = 'homelab_os_performance_v1';
const COLOR_PREFS_KEY = 'homelab_os_colors_v1';
const CUSTOM_FIELDS_KEY = 'homelab_os_custom_fields_v1';
const TOPOLOGY_PREFS_KEY = 'homelab_os_topology_v1';
const DEVICE_PERFORMANCE_KEY = 'homelab_os_device_performance_v1';
const PRESET_SELECTION_KEY = 'homelab_os_preset_selection_v1';
const CUSTOM_PRESETS_KEY = 'homelab_os_custom_presets_v1';
const LEGACY_IMPORTED_PRESETS_KEY = 'homelab_os_imported_presets_v1';

interface LauncherPrefs {
  mode: ModeId;
  wallpaperUrl: string;
  recentWallpapers: string[];
  showSideWidgets: boolean;
  widgetLayout: WidgetLayout;
  appearance: LauncherAppearance;
  layoutPrefs: LauncherLayoutPrefs;
  performancePrefs: PerformancePrefs;
  devicePerformance: DevicePerformanceState;
  colorPrefs: ColorPrefs;
  customFields: CustomFieldDef[];
  topologyPrefs: TopologyPrefs;
  customPresets: PresetDocument[];
  presetSelection: Record<ModeId, PresetSelection>;
}

export interface LauncherPreferencesSync {
  status: 'idle' | 'loading' | 'ready' | 'saving' | 'error';
  error: string | null;
}

export interface PresetImportResult {
  preset: PresetDocument;
  warnings: string[];
  replaced: boolean;
}

/** Extract direct image URL if user pasted a Google Images wrapper link. */
export function normalizeWallpaperUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.origin === window.location.origin &&
      parsed.pathname.startsWith('/static/backgrounds/')
    ) {
      return `${parsed.pathname}${parsed.search}`;
    }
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

function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore private-mode restrictions
  }
}

function parseStoredJson(key: string): unknown {
  const raw = readStorage(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function defaultPresetSelection(mode: ModeId): PresetSelection {
  return { source: 'builtin', id: defaultBuiltInPreset(mode).id };
}

function legacyPresetId(
  preset: PresetDocument,
  mode: ModeId,
): AppHubPresetId | ConsolePresetId | WallboardPresetId | null {
  if (!preset.built_in || !preset.id.startsWith(`${mode}:`)) return null;
  const suffix = preset.id.slice(mode.length + 1);
  if (mode === 'app-hub' && APP_HUB_PRESETS.some((item) => item.id === suffix)) {
    return suffix as AppHubPresetId;
  }
  if (mode === 'console' && CONSOLE_PRESETS.some((item) => item.id === suffix)) {
    return suffix as ConsolePresetId;
  }
  if (mode === 'wallboard' && WALLBOARD_PRESETS.some((item) => item.id === suffix)) {
    return suffix as WallboardPresetId;
  }
  return null;
}

function legacySelection(layoutPrefs: LauncherLayoutPrefs, mode: ModeId): PresetSelection {
  const legacyId =
    mode === 'app-hub'
      ? layoutPrefs.appHubPreset
      : mode === 'console'
        ? layoutPrefs.consolePreset
        : layoutPrefs.wallboardPreset;
  const preset = findBuiltInPreset(mode, legacyId) ?? defaultBuiltInPreset(mode);
  return { source: 'builtin', id: preset.id };
}

/**
 * Resolve the preset that should drive a mode. Custom full-bundle presets may
 * apply to every mode; built-ins only apply to the mode encoded in their id.
 */
export function resolvePresetForMode(
  mode: ModeId,
  selection: Record<ModeId, PresetSelection>,
  customPresets: PresetDocument[],
): PresetDocument {
  const selected = selection[mode];
  if (selected) {
    if (selected.source === 'custom') {
      const custom = customPresets.find(
        (preset) => preset.id === selected.id && presetAppliesToMode(preset.scope, mode),
      );
      if (custom) return custom;
    } else {
      const builtIn = getBuiltInPresetById(selected.id);
      if (builtIn && presetAppliesToMode(builtIn.scope, mode)) return builtIn;
    }
    const fallbackCustom = customPresets.find(
      (preset) => preset.id === selected.id && presetAppliesToMode(preset.scope, mode),
    );
    if (fallbackCustom) return fallbackCustom;
  }
  return defaultBuiltInPreset(mode);
}

export function resolvePerformancePrefs(
  performancePrefs: PerformancePrefs,
  devicePerformance: DevicePerformanceState,
): PerformancePrefs {
  return devicePerformance.enabled ? devicePerformance.prefs : performancePrefs;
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
  const gridColumns: GridColumnsPref =
    obj.gridColumns === 'auto' || ([2, 3, 4, 5, 6] as const).includes(obj.gridColumns as 4)
      ? (obj.gridColumns as GridColumnsPref)
      : DEFAULT_LAYOUT_PREFS.gridColumns;
  const tilesPerPage: TilesPerPagePref =
    obj.tilesPerPage === 'auto' || ([6, 9, 12, 16, 20, 24] as const).includes(obj.tilesPerPage as 12)
      ? (obj.tilesPerPage as TilesPerPagePref)
      : DEFAULT_LAYOUT_PREFS.tilesPerPage;
  const brandName =
    typeof obj.brandName === 'string' && obj.brandName.trim().length > 0
      ? obj.brandName.trim().slice(0, 40)
      : DEFAULT_LAYOUT_PREFS.brandName;
  const brandLogoUrl =
    typeof obj.brandLogoUrl === 'string' ? obj.brandLogoUrl.trim().slice(0, 250_000) : '';
  const appHubPreset: AppHubPresetId =
    APP_HUB_PRESETS.some((p) => p.id === obj.appHubPreset)
      ? (obj.appHubPreset as AppHubPresetId)
      : DEFAULT_LAYOUT_PREFS.appHubPreset;
  const consolePreset: ConsolePresetId =
    CONSOLE_PRESETS.some((p) => p.id === obj.consolePreset)
      ? (obj.consolePreset as ConsolePresetId)
      : DEFAULT_LAYOUT_PREFS.consolePreset;
  const wallboardPreset: WallboardPresetId =
    WALLBOARD_PRESETS.some((p) => p.id === obj.wallboardPreset)
      ? (obj.wallboardPreset as WallboardPresetId)
      : DEFAULT_LAYOUT_PREFS.wallboardPreset;

  return {
    density,
    serviceDisplay,
    gridColumns,
    tilesPerPage,
    showClock: typeof obj.showClock === 'boolean' ? obj.showClock : true,
    showWeatherHeader: typeof obj.showWeatherHeader === 'boolean' ? obj.showWeatherHeader : true,
    brandName,
    brandLogoUrl,
    appHubPreset,
    consolePreset,
    wallboardPreset,
    explorerSidebar: typeof obj.explorerSidebar === 'boolean' ? obj.explorerSidebar : false,
  };
}

function sanitizeCustomFields(raw: unknown): CustomFieldDef[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((f): f is Record<string, unknown> => Boolean(f) && typeof f === 'object')
    .slice(0, 50)
    .map((f, idx) => ({
      id: typeof f.id === 'string' && f.id.trim() ? f.id.trim().slice(0, 48) : `field-${idx}`,
      key: typeof f.key === 'string' ? f.key.trim().slice(0, 48) : `field_${idx}`,
      label: typeof f.label === 'string' ? f.label.trim().slice(0, 64) : `Field ${idx + 1}`,
      target:
        f.target === 'service' || f.target === 'device' || f.target === 'widget'
          ? f.target
          : 'service',
      visible: typeof f.visible === 'boolean' ? f.visible : true,
      order: typeof f.order === 'number' && !Number.isNaN(f.order) ? f.order : idx,
    }));
}

function sanitizePresetSelection(
  raw: unknown,
  mode: ModeId,
  customPresets: PresetDocument[],
  fallback: PresetSelection,
): PresetSelection {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  if (!id) return fallback;
  if (obj.source === 'custom') {
    const exists = customPresets.some(
      (preset) => preset.id === id && presetAppliesToMode(preset.scope, mode),
    );
    return exists ? { source: 'custom', id } : fallback;
  }
  if (obj.source === 'builtin') {
    const preset = getBuiltInPresetById(id);
    return preset && presetAppliesToMode(preset.scope, mode)
      ? { source: 'builtin', id }
      : fallback;
  }
  return fallback;
}

function sanitizePresetSelectionMap(
  raw: unknown,
  customPresets: PresetDocument[],
  fallback: Record<ModeId, PresetSelection>,
): Record<ModeId, PresetSelection> {
  const out = { ...fallback };
  if (!raw || typeof raw !== 'object') return out;
  const obj = raw as Record<string, unknown>;
  for (const mode of MODE_ORDER) {
    out[mode] = sanitizePresetSelection(obj[mode], mode, customPresets, fallback[mode]);
  }
  return out;
}

function colorOverrideToTheme(override: ColorOverride): PartialThemeTokens {
  const out: PartialThemeTokens = {};
  if (override.accentColor) out.accent = override.accentColor;
  if (override.bgBaseColor) out.bg = override.bgBaseColor;
  if (override.cardSurfaceColor) out.surface = override.cardSurfaceColor;
  if (override.textColor) out.text = override.textColor;
  if (override.mutedColor) out.muted = override.mutedColor;
  return out;
}

function legacyColorOverride(prefs: ColorPrefs): ColorOverride {
  const out: ColorOverride = {};
  if (prefs.accentColor) out.accentColor = prefs.accentColor;
  if (prefs.bgBaseColor) out.bgBaseColor = prefs.bgBaseColor;
  if (prefs.cardSurfaceColor) out.cardSurfaceColor = prefs.cardSurfaceColor;
  return out;
}

/**
 * Older builds stored one global accent/background/surface. Move those values
 * into the per-mode, per-preset, per-theme override map so they do not leak
 * into presets the user has not touched.
 */
function migrateLegacyColorPrefs(
  prefs: ColorPrefs,
  raw: unknown,
  selection: Record<ModeId, PresetSelection>,
  customPresets: PresetDocument[],
): ColorPrefs {
  if (!raw || typeof raw !== 'object') return prefs;
  const obj = raw as Record<string, unknown>;
  if (obj.overrides !== undefined) return prefs;
  const legacy = legacyColorOverride(prefs);
  if (Object.keys(legacy).length === 0) return prefs;
  const overrides = emptyColorOverrides();
  for (const mode of MODE_ORDER) {
    const preset = resolvePresetForMode(mode, selection, customPresets);
    overrides[mode][preset.id] = {
      light: { ...legacy },
      dark: { ...legacy },
    };
  }
  return {
    ...prefs,
    accentColor: '',
    bgBaseColor: '',
    cardSurfaceColor: '',
    overrides,
  };
}

function loadCustomPresets(): PresetDocument[] {
  const fromNewKey = parseStoredJson(CUSTOM_PRESETS_KEY);
  if (fromNewKey !== null) {
    return sanitizePresetList(fromNewKey).presets;
  }
  const legacy = parseStoredJson(LEGACY_IMPORTED_PRESETS_KEY);
  if (legacy !== null) {
    const migrated = sanitizePresetList(legacy).presets;
    writeStorage(CUSTOM_PRESETS_KEY, JSON.stringify(migrated));
    removeStorage(LEGACY_IMPORTED_PRESETS_KEY);
    return migrated;
  }
  return [];
}

function loadInitialPrefs(): LauncherPrefs {
  const savedMode = readStorage(VIEW_MODE_KEY);
  const mode = normalizeModeId(savedMode);
  if (savedMode && savedMode !== mode) {
    writeStorage(VIEW_MODE_KEY, mode);
  }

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

  const savedLayout = parseStoredJson(WIDGET_LAYOUT_KEY);
  const widgetLayout = sanitizeWidgetLayout(savedLayout);

  const savedAppearance = parseStoredJson(APPEARANCE_KEY);
  const appearance = sanitizeAppearance(savedAppearance, wallpaperUrl);

  const savedLayoutPrefs = parseStoredJson(LAYOUT_PREFS_KEY);
  const layoutPrefs = sanitizeLayoutPrefs(savedLayoutPrefs);

  const savedPerf = parseStoredJson(PERFORMANCE_PREFS_KEY);
  const performancePrefs = sanitizePerformancePrefs(savedPerf);

  const savedDevicePerf = parseStoredJson(DEVICE_PERFORMANCE_KEY);
  const devicePerformance = sanitizeDevicePerformance(savedDevicePerf);

  const customPresets = loadCustomPresets();

  const savedSelection = parseStoredJson(PRESET_SELECTION_KEY);
  const fallbackSelection = {
    'app-hub': legacySelection(layoutPrefs, 'app-hub'),
    console: legacySelection(layoutPrefs, 'console'),
    wallboard: legacySelection(layoutPrefs, 'wallboard'),
  } satisfies Record<ModeId, PresetSelection>;
  const presetSelection = sanitizePresetSelectionMap(
    savedSelection,
    customPresets,
    fallbackSelection,
  );
  writeStorage(PRESET_SELECTION_KEY, JSON.stringify(presetSelection));

  const savedColors = parseStoredJson(COLOR_PREFS_KEY);
  const colorPrefs = migrateLegacyColorPrefs(
    sanitizeColorPrefs(savedColors),
    savedColors,
    presetSelection,
    customPresets,
  );

  const savedFields = parseStoredJson(CUSTOM_FIELDS_KEY);
  const customFields = sanitizeCustomFields(savedFields);

  const savedTopo = parseStoredJson(TOPOLOGY_PREFS_KEY);
  const topologyPrefs = sanitizeTopologyPrefs(savedTopo);

  return {
    mode,
    wallpaperUrl,
    recentWallpapers,
    showSideWidgets,
    widgetLayout,
    appearance,
    layoutPrefs,
    performancePrefs,
    devicePerformance,
    colorPrefs,
    customFields,
    topologyPrefs,
    customPresets,
    presetSelection,
  };
}

let state: LauncherPrefs = loadInitialPrefs();
const listeners = new Set<() => void>();
let syncState: LauncherPreferencesSync = { status: 'idle', error: null };

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function setSyncState(next: LauncherPreferencesSync): void {
  syncState = next;
  emit();
}

function persistPresetState(): void {
  writeStorage(PRESET_SELECTION_KEY, JSON.stringify(state.presetSelection));
  writeStorage(CUSTOM_PRESETS_KEY, JSON.stringify(state.customPresets));
}

function serverLayout(): Record<string, unknown> {
  return {
    widgetLayout: state.widgetLayout,
    layoutPrefs: state.layoutPrefs,
    showSideWidgets: state.showSideWidgets,
    performancePrefs: state.performancePrefs,
    colorPrefs: state.colorPrefs,
    customFields: state.customFields,
    topologyPrefs: state.topologyPrefs,
    customPresets: state.customPresets,
    presetSelection: state.presetSelection,
  };
}

function toServerPayload(): DashboardPreferencesPayload {
  return {
    background_type: state.appearance.backgroundType,
    background_url: state.wallpaperUrl,
    preset_id: state.appearance.presetId,
    blur_px: state.appearance.blurPx,
    dim_opacity: state.appearance.overlayOpacity / 100,
    card_opacity: state.appearance.cardOpacity / 100,
    tile_opacity: state.appearance.tileOpacity / 100,
    layout: serverLayout(),
  };
}

function isServerBackgroundUrl(value: string): boolean {
  return value === '' || value.startsWith('/static/backgrounds/');
}

function serverDefaults(preferences: DashboardPreferences): boolean {
  return (
    !preferences.background_url &&
    preferences.background_type === 'gradient' &&
    preferences.preset_id === DEFAULT_APPEARANCE.presetId &&
    preferences.blur_px === DEFAULT_APPEARANCE.blurPx &&
    Math.abs(preferences.dim_opacity - DEFAULT_APPEARANCE.overlayOpacity / 100) < 0.001
  );
}

function applyServerPreferences(preferences: DashboardPreferences): void {
  const candidateWallpaper = normalizeWallpaperUrl(preferences.background_url ?? '');
  const nextWallpaper = isServerBackgroundUrl(candidateWallpaper) ? candidateWallpaper : '';
  const rawLayout = preferences.layout ?? {};
  const layout = rawLayout as Record<string, unknown>;
  const nextWidgetLayout = layout.widgetLayout
    ? sanitizeWidgetLayout(layout.widgetLayout)
    : state.widgetLayout;
  const nextLayoutPrefs = layout.layoutPrefs
    ? sanitizeLayoutPrefs(layout.layoutPrefs)
    : state.layoutPrefs;
  const nextPerf = layout.performancePrefs
    ? sanitizePerformancePrefs(layout.performancePrefs)
    : state.performancePrefs;
  const nextColors = layout.colorPrefs
    ? sanitizeColorPrefs(layout.colorPrefs)
    : state.colorPrefs;
  const nextFields = layout.customFields
    ? sanitizeCustomFields(layout.customFields)
    : state.customFields;
  const nextTopo = layout.topologyPrefs
    ? sanitizeTopologyPrefs(layout.topologyPrefs)
    : state.topologyPrefs;
  const presetSource =
    layout.customPresets !== undefined ? layout.customPresets : layout.importedPresets;
  const nextCustomPresets = presetSource !== undefined
    ? sanitizePresetList(presetSource).presets
    : state.customPresets;
  const fallbackSelection = {
    'app-hub': legacySelection(nextLayoutPrefs, 'app-hub'),
    console: legacySelection(nextLayoutPrefs, 'console'),
    wallboard: legacySelection(nextLayoutPrefs, 'wallboard'),
  } satisfies Record<ModeId, PresetSelection>;
  const nextSelection = layout.presetSelection !== undefined
    ? sanitizePresetSelectionMap(layout.presetSelection, nextCustomPresets, state.presetSelection)
    : sanitizePresetSelectionMap(state.presetSelection, nextCustomPresets, fallbackSelection);
  const recentAssets = preferences.recent_backgrounds
    .map((asset) => asset.url_path)
    .filter((url) => typeof url === 'string' && url.length > 0);
  const nextRecent = [...recentAssets, ...state.recentWallpapers]
    .filter((url, index, all) => all.indexOf(url) === index)
    .slice(0, 8);
  const nextAppearance = sanitizeAppearance(
    {
      backgroundType: preferences.background_type === 'image' ? 'image' : 'gradient',
      presetId: preferences.preset_id,
      blurPx: preferences.blur_px,
      overlayOpacity: preferences.dim_opacity * 100,
      cardOpacity: preferences.card_opacity * 100,
      tileOpacity: preferences.tile_opacity * 100,
    },
    nextWallpaper,
  );
  state = {
    ...state,
    wallpaperUrl: nextWallpaper,
    recentWallpapers: nextRecent,
    showSideWidgets:
      typeof layout.showSideWidgets === 'boolean' ? layout.showSideWidgets : state.showSideWidgets,
    widgetLayout: nextWidgetLayout,
    layoutPrefs: nextLayoutPrefs,
    appearance: nextAppearance,
    performancePrefs: nextPerf,
    colorPrefs: nextColors,
    customFields: nextFields,
    topologyPrefs: nextTopo,
    customPresets: nextCustomPresets,
    presetSelection: nextSelection,
  };
  writeStorage(WALLPAPER_KEY, nextWallpaper);
  writeStorage(RECENT_WALLPAPERS_KEY, JSON.stringify(nextRecent));
  writeStorage(APPEARANCE_KEY, JSON.stringify(nextAppearance));
  writeStorage(WIDGET_LAYOUT_KEY, JSON.stringify(nextWidgetLayout));
  writeStorage(LAYOUT_PREFS_KEY, JSON.stringify(nextLayoutPrefs));
  writeStorage(PERFORMANCE_PREFS_KEY, JSON.stringify(nextPerf));
  writeStorage(COLOR_PREFS_KEY, JSON.stringify(nextColors));
  writeStorage(CUSTOM_FIELDS_KEY, JSON.stringify(nextFields));
  writeStorage(TOPOLOGY_PREFS_KEY, JSON.stringify(nextTopo));
  writeStorage(SIDE_WIDGETS_KEY, String(state.showSideWidgets));
  persistPresetState();
  emit();
}

export function dashboardPreferencesPayload(): DashboardPreferencesPayload {
  return toServerPayload();
}

export async function hydrateLauncherPreferences(csrfToken?: string): Promise<void> {
  if (syncState.status === 'loading' || syncState.status === 'saving') return;
  setSyncState({ status: 'loading', error: null });
  try {
    const serverPreferences = await fetchDashboardPreferences();
    if (
      csrfToken &&
      serverDefaults(serverPreferences) &&
      isServerBackgroundUrl(state.wallpaperUrl) &&
      (state.wallpaperUrl || state.appearance.presetId !== DEFAULT_APPEARANCE.presetId)
    ) {
      setSyncState({ status: 'saving', error: null });
      const migrated = await updateDashboardPreferences(toServerPayload(), csrfToken);
      applyServerPreferences(migrated);
    } else {
      applyServerPreferences(serverPreferences);
    }
    setSyncState({ status: 'ready', error: null });
  } catch (error: unknown) {
    setSyncState({
      status: 'error',
      error: error instanceof Error ? error.message : 'Failed to load launcher preferences',
    });
  }
}

export async function saveLauncherPreferences(csrfToken: string): Promise<DashboardPreferences> {
  setSyncState({ status: 'saving', error: null });
  try {
    const saved = await updateDashboardPreferences(toServerPayload(), csrfToken);
    applyServerPreferences(saved);
    setSyncState({ status: 'ready', error: null });
    return saved;
  } catch (error: unknown) {
    setSyncState({
      status: 'error',
      error: error instanceof Error ? error.message : 'Failed to save launcher preferences',
    });
    throw error;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): LauncherPrefs {
  return state;
}

export function setViewMode(mode: ModeId): void {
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
    center: state.widgetLayout.center.filter((id) => id !== widgetId),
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
  const next = cloneWidgetLayout();
  state = { ...state, widgetLayout: next };
  writeStorage(WIDGET_LAYOUT_KEY, JSON.stringify(next));
  emit();
}

export function getRouteForViewMode(mode: ModeId): string {
  return getModeRoute(mode);
}

export function effectivePerformancePrefs(): PerformancePrefs {
  return resolvePerformancePrefs(state.performancePrefs, state.devicePerformance);
}

export function updatePerformancePrefs(patch: Partial<PerformancePrefs>): void {
  if (state.devicePerformance.enabled) {
    updateDevicePerformancePrefs(patch);
    return;
  }
  const next = sanitizePerformancePrefs({ ...state.performancePrefs, ...patch });
  state = { ...state, performancePrefs: next };
  writeStorage(PERFORMANCE_PREFS_KEY, JSON.stringify(next));
  emit();
}

export function setDevicePerformanceEnabled(enabled: boolean): void {
  const next: DevicePerformanceState = enabled
    ? { enabled: true, prefs: { ...effectivePerformancePrefs() } }
    : { ...state.devicePerformance, enabled: false };
  state = { ...state, devicePerformance: next };
  writeStorage(DEVICE_PERFORMANCE_KEY, JSON.stringify(next));
  emit();
}

export function updateDevicePerformancePrefs(patch: Partial<PerformancePrefs>): void {
  const next: DevicePerformanceState = {
    enabled: true,
    prefs: sanitizePerformancePrefs({ ...state.devicePerformance.prefs, ...patch }),
  };
  state = { ...state, devicePerformance: next };
  writeStorage(DEVICE_PERFORMANCE_KEY, JSON.stringify(next));
  emit();
}

export function resetDevicePerformance(): void {
  const next: DevicePerformanceState = {
    enabled: false,
    prefs: { ...DEFAULT_PERFORMANCE_PREFS },
  };
  state = { ...state, devicePerformance: next };
  writeStorage(DEVICE_PERFORMANCE_KEY, JSON.stringify(next));
  emit();
}

export function updateColorPrefs(patch: Partial<ColorPrefs>): void {
  const next = sanitizeColorPrefs({ ...state.colorPrefs, ...patch });
  state = { ...state, colorPrefs: next };
  writeStorage(COLOR_PREFS_KEY, JSON.stringify(next));
  emit();
}

export function setColorOverride(
  mode: ModeId,
  presetId: string,
  themeName: ThemeName,
  patch: ColorOverride,
): void {
  const overrides: PresetColorOverrides = JSON.parse(
    JSON.stringify(state.colorPrefs.overrides),
  ) as PresetColorOverrides;
  const modeEntry = overrides[mode] ?? {};
  const presetEntry = modeEntry[presetId] ?? {};
  const merged = sanitizeColorOverride({ ...presetEntry[themeName], ...patch });
  if (Object.keys(merged).length === 0) {
    delete presetEntry[themeName];
  } else {
    presetEntry[themeName] = merged;
  }
  if (Object.keys(presetEntry).length === 0) {
    delete modeEntry[presetId];
  } else {
    modeEntry[presetId] = presetEntry;
  }
  overrides[mode] = modeEntry;
  updateColorPrefs({ overrides });
}

export function resetColorOverride(
  mode: ModeId,
  presetId: string,
  themeName: ThemeName,
  keys?: Array<keyof ColorOverride>,
): void {
  const next = clearColorOverrideInPrefs(state.colorPrefs, mode, presetId, themeName, keys);
  updateColorPrefs(next);
}

export function resetAllColorOverrides(): void {
  updateColorPrefs({
    accentColor: '',
    bgBaseColor: '',
    cardSurfaceColor: '',
    overrides: emptyColorOverrides(),
  });
}

export function setCustomFields(fields: CustomFieldDef[]): void {
  const next = sanitizeCustomFields(fields);
  state = { ...state, customFields: next };
  writeStorage(CUSTOM_FIELDS_KEY, JSON.stringify(next));
  emit();
}

export function updateTopologyPrefs(patch: Partial<TopologyPrefs>): void {
  const next = sanitizeTopologyPrefs({ ...state.topologyPrefs, ...patch });
  state = { ...state, topologyPrefs: next };
  writeStorage(TOPOLOGY_PREFS_KEY, JSON.stringify(next));
  emit();
}

function applyPresetConfiguration(preset: PresetDocument): void {
  let next: LauncherPrefs = { ...state };
  const modes: ModeId[] = preset.scope === 'full-bundle' ? [...MODE_ORDER] : [preset.scope];

  if (presetAppliesToMode(preset.scope, 'app-hub')) {
    const appHub = preset.layout['app-hub'];
    const legacyId = legacyPresetId(preset, 'app-hub');
    if (appHub || legacyId) {
      next = {
        ...next,
        layoutPrefs: sanitizeLayoutPrefs({
          ...next.layoutPrefs,
          ...(appHub ?? {}),
          ...(legacyId ? { appHubPreset: legacyId } : {}),
        }),
      };
    }
    if (preset.widgets.appHub?.layout) {
      next = { ...next, widgetLayout: sanitizeWidgetLayout(preset.widgets.appHub.layout) };
    }
    if (typeof preset.widgets.appHub?.showSideWidgets === 'boolean') {
      next = { ...next, showSideWidgets: preset.widgets.appHub.showSideWidgets };
    }
    if (preset.assets.appearance || preset.assets.wallpaperUrl !== undefined) {
      const wallpaper =
        preset.assets.wallpaperUrl !== undefined
          ? normalizeWallpaperUrl(preset.assets.wallpaperUrl)
          : next.wallpaperUrl;
      next = {
        ...next,
        wallpaperUrl: wallpaper,
        appearance: sanitizeAppearance(
          { ...next.appearance, ...(preset.assets.appearance ?? {}) },
          wallpaper,
        ),
      };
    }
  }

  if (presetAppliesToMode(preset.scope, 'console')) {
    const consoleLayout = preset.layout.console;
    const legacyId = legacyPresetId(preset, 'console');
    if (consoleLayout || legacyId) {
      next = {
        ...next,
        layoutPrefs: sanitizeLayoutPrefs({
          ...next.layoutPrefs,
          ...(consoleLayout?.explorerSidebar !== undefined
            ? { explorerSidebar: consoleLayout.explorerSidebar }
            : {}),
          ...(legacyId ? { consolePreset: legacyId } : {}),
        }),
      };
    }
  }

  if (presetAppliesToMode(preset.scope, 'wallboard')) {
    const legacyId = legacyPresetId(preset, 'wallboard');
    if (legacyId) {
      next = {
        ...next,
        layoutPrefs: sanitizeLayoutPrefs({ ...next.layoutPrefs, wallboardPreset: legacyId }),
      };
    }
  }

  if (preset.topology) {
    next = { ...next, topologyPrefs: sanitizeTopologyPrefs(preset.topology) };
  }

  const source: PresetSelection['source'] = preset.built_in ? 'builtin' : 'custom';
  const presetSelection = { ...next.presetSelection };
  for (const mode of modes) presetSelection[mode] = { source, id: preset.id };
  next = { ...next, presetSelection };

  state = next;
  writeStorage(WALLPAPER_KEY, state.wallpaperUrl);
  writeStorage(SIDE_WIDGETS_KEY, String(state.showSideWidgets));
  writeStorage(WIDGET_LAYOUT_KEY, JSON.stringify(state.widgetLayout));
  writeStorage(APPEARANCE_KEY, JSON.stringify(state.appearance));
  writeStorage(LAYOUT_PREFS_KEY, JSON.stringify(state.layoutPrefs));
  writeStorage(TOPOLOGY_PREFS_KEY, JSON.stringify(state.topologyPrefs));
  persistPresetState();
  emit();
}

export function selectPreset(mode: ModeId, selection: PresetSelection): void {
  const preset = resolvePresetForMode(mode, { ...state.presetSelection, [mode]: selection }, state.customPresets);
  applyPresetConfiguration(preset);
}

export function selectBuiltInPreset(mode: ModeId, presetId: string): void {
  const preset = findBuiltInPreset(mode, presetId);
  if (!preset) return;
  selectPreset(mode, { source: 'builtin', id: preset.id });
}

export function selectCustomPreset(mode: ModeId, presetId: string): void {
  const preset = state.customPresets.find(
    (item) => item.id === presetId && presetAppliesToMode(item.scope, mode),
  );
  if (!preset) return;
  selectPreset(mode, { source: 'custom', id: preset.id });
}

export function buildPresetTemplateJson(): string {
  const template: PresetDocument = {
    schema_version: PRESET_SCHEMA_VERSION,
    id: 'my-custom-preset',
    name: 'My Custom Homelab Preset',
    description:
      'Template compatible with Homelab OS v3.4.3+ (App Hub, Operations Console, Wallboard)',
    scope: 'full-bundle',
    theme: {
      light: { ...BASE_THEME.light },
      dark: { ...BASE_THEME.dark },
    },
    shell: { ...DEFAULT_SHELL },
    layout: {
      'app-hub': {
        density: 'balanced',
        serviceDisplay: 'tile',
        gridColumns: 'auto',
        tilesPerPage: 'auto',
        showClock: true,
        showWeatherHeader: true,
      },
      console: { explorerSidebar: false, density: 'comfortable' },
      wallboard: { density: 'wall', showChrome: false, autoCycleSec: 30 },
    },
    components: { ...DEFAULT_COMPONENTS },
    widgets: {
      appHub: {
        layout: cloneWidgetLayout(),
        showSideWidgets: false,
      },
    },
    motion: { ...DEFAULT_MOTION },
    assets: { ...DEFAULT_ASSETS },
    topology: { ...DEFAULT_TOPOLOGY_PREFS },
  };
  return serializePreset(template);
}

export function exportPresetJson(mode: ModeId, name?: string): string {
  const preset = clonePreset(resolvePresetForMode(mode, state.presetSelection, state.customPresets));
  delete preset.built_in;
  if (name?.trim()) preset.name = name.trim().slice(0, 64);

  if (presetAppliesToMode(preset.scope, 'app-hub')) {
    preset.layout['app-hub'] = {
      ...preset.layout['app-hub'],
      density: state.layoutPrefs.density,
      serviceDisplay: state.layoutPrefs.serviceDisplay,
      gridColumns: state.layoutPrefs.gridColumns,
      tilesPerPage: state.layoutPrefs.tilesPerPage,
      showClock: state.layoutPrefs.showClock,
      showWeatherHeader: state.layoutPrefs.showWeatherHeader,
      brandName: state.layoutPrefs.brandName,
      brandLogoUrl: state.layoutPrefs.brandLogoUrl,
    };
    preset.widgets.appHub = {
      layout: cloneWidgetLayout(state.widgetLayout),
      showSideWidgets: state.showSideWidgets,
    };
    preset.assets = {
      ...preset.assets,
      appearance: { ...state.appearance },
      ...(state.wallpaperUrl ? { wallpaperUrl: state.wallpaperUrl } : {}),
    };
  }
  if (presetAppliesToMode(preset.scope, 'console')) {
    preset.layout.console = {
      ...preset.layout.console,
      explorerSidebar: state.layoutPrefs.explorerSidebar,
    };
  }
  preset.topology = { ...state.topologyPrefs };

  const override = state.colorPrefs.overrides[mode]?.[preset.id];
  if (override) {
    const themes = { ...(preset.themes ?? {}) };
    themes[mode] = {
      light: { ...themes[mode]?.light, ...(override.light ? colorOverrideToTheme(override.light) : {}) },
      dark: { ...themes[mode]?.dark, ...(override.dark ? colorOverrideToTheme(override.dark) : {}) },
    };
    preset.themes = themes;
  }

  return serializePreset(preset);
}

export async function importPresetJson(
  rawText: string,
  csrfToken?: string,
): Promise<PresetImportResult> {
  const parsed = parsePresetJson(rawText);
  if (!parsed.ok) throw new Error(parsed.error);
  const existing = state.customPresets.findIndex((preset) => preset.id === parsed.preset.id);
  if (existing < 0 && state.customPresets.length >= PRESET_LIMITS.maxCustomPresets) {
    throw new Error(
      `You can keep at most ${PRESET_LIMITS.maxCustomPresets} custom presets. Delete one first.`,
    );
  }
  const nextCustomPresets = [
    parsed.preset,
    ...state.customPresets.filter((preset) => preset.id !== parsed.preset.id),
  ];
  state = { ...state, customPresets: nextCustomPresets };
  writeStorage(CUSTOM_PRESETS_KEY, JSON.stringify(nextCustomPresets));
  applyPresetConfiguration(parsed.preset);
  if (csrfToken) {
    await saveLauncherPreferences(csrfToken);
  }
  return { preset: parsed.preset, warnings: parsed.warnings, replaced: existing >= 0 };
}

export async function deleteCustomPreset(
  presetId: string,
  csrfToken?: string,
): Promise<void> {
  const nextCustomPresets = state.customPresets.filter((preset) => preset.id !== presetId);
  if (nextCustomPresets.length === state.customPresets.length) return;

  const affectedModes = MODE_ORDER.filter(
    (mode) =>
      state.presetSelection[mode].source === 'custom' &&
      state.presetSelection[mode].id === presetId,
  );
  const presetSelection = { ...state.presetSelection };
  for (const mode of affectedModes) {
    presetSelection[mode] = defaultPresetSelection(mode);
  }

  state = { ...state, customPresets: nextCustomPresets, presetSelection };
  persistPresetState();

  // Keep the layout in sync with the default preset that takes over, so a
  // deleted preset cannot leave behind its shell/layout/widget configuration.
  if (affectedModes.length > 0) {
    for (const mode of affectedModes) {
      applyPresetConfiguration(defaultBuiltInPreset(mode));
    }
  } else {
    emit();
  }

  if (csrfToken) {
    await saveLauncherPreferences(csrfToken);
  }
}

export function useLauncherPrefs() {
  const prefs = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const activePreset = resolvePresetForMode(
    prefs.mode,
    prefs.presetSelection,
    prefs.customPresets,
  );
  return {
    ...prefs,
    activePreset,
    effectivePerformancePrefs: resolvePerformancePrefs(
      prefs.performancePrefs,
      prefs.devicePerformance,
    ),
    setViewMode,
    setWallpaperUrl,
    removeRecentWallpaper,
    setShowSideWidgets,
    updateAppearance,
    updateLayoutPrefs,
    updatePerformancePrefs,
    setDevicePerformanceEnabled,
    updateDevicePerformancePrefs,
    resetDevicePerformance,
    updateColorPrefs,
    setColorOverride,
    resetColorOverride,
    resetAllColorOverrides,
    setCustomFields,
    updateTopologyPrefs,
    resetAppearance,
    moveWidget,
    resetWidgetLayout,
    selectPreset,
    selectBuiltInPreset,
    selectCustomPreset,
    importPresetJson,
    deleteCustomPreset,
    exportPresetJson,
    buildPresetTemplateJson,
    syncState,
  };
}
