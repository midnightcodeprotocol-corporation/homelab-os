/**
 * Homelab OS unified preset schema v1.
 *
 * A preset is a declarative document. It may change theme tokens, shell
 * geometry, per-mode layout, component variants, widgets, motion and local
 * assets, but arbitrary HTML, CSS, JavaScript and remote fonts are never
 * accepted. Every colour is normalised and corrected to WCAG AA before it is
 * stored or rendered.
 */
import { MODE_ORDER, type ModeId } from '../config/modes.ts';
import { sanitizeWidgetLayout, type WidgetLayout } from '../config/widgets.ts';
import {
  bestForeground,
  contrastRatio,
  ensureContrast,
  normalizeHexColor,
} from './contrast.ts';

export const PRESET_SCHEMA_VERSION = 1 as const;

export const PRESET_LIMITS = {
  maxCustomPresets: 30,
  maxPresetBytes: 256 * 1024,
  maxSavedColors: 18,
  /** Aggregate cap for the layout_json preference blob. */
  maxAggregateBytes: 4 * 1024 * 1024,
} as const;

export type PresetScope = ModeId | 'full-bundle';
export type ThemeName = 'light' | 'dark';
export type ThemePreference = 'default' | 'system' | 'light' | 'dark';
export type MotionLevel = 'full' | 'reduced' | 'none';

export interface ThemeTokens {
  accent: string;
  accentText: string;
  bg: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  text: string;
  muted: string;
  subtle: string;
  statusOnline: string;
  statusWarning: string;
  statusCritical: string;
  statusInfo: string;
  statusOkText: string;
  statusWarnText: string;
  statusErrorText: string;
  statusInfoText: string;
  focusRing: string;
}

export type PartialThemeTokens = Partial<ThemeTokens>;

export const THEME_TOKEN_KEYS: readonly (keyof ThemeTokens)[] = [
  'accent',
  'accentText',
  'bg',
  'surface',
  'surfaceElevated',
  'border',
  'text',
  'muted',
  'subtle',
  'statusOnline',
  'statusWarning',
  'statusCritical',
  'statusInfo',
  'statusOkText',
  'statusWarnText',
  'statusErrorText',
  'statusInfoText',
  'focusRing',
] as const;

const RAW_BASE_THEME: Record<ThemeName, ThemeTokens> = {
  dark: {
    accent: '#c8f560',
    accentText: '#0b0f17',
    bg: '#090b10',
    surface: '#11151e',
    surfaceElevated: '#171d29',
    border: '#ffffff14',
    text: '#f3f4f6',
    muted: '#9ca3af',
    subtle: '#6b7280',
    statusOnline: '#22c55e',
    statusWarning: '#f59e0b',
    statusCritical: '#ef4444',
    statusInfo: '#38bdf8',
    statusOkText: '#86efac',
    statusWarnText: '#fcd34d',
    statusErrorText: '#fca5a5',
    statusInfoText: '#7dd3fc',
    focusRing: '#c8f560',
  },
  light: {
    accent: '#c8f560',
    accentText: '#0b0f17',
    bg: '#f4f6f9',
    surface: '#ffffff',
    surfaceElevated: '#eef1f6',
    border: '#0f172a1c',
    text: '#0f172a',
    muted: '#475569',
    subtle: '#64748b',
    statusOnline: '#16a34a',
    statusWarning: '#d97706',
    statusCritical: '#dc2626',
    statusInfo: '#0284c7',
    statusOkText: '#15803d',
    statusWarnText: '#b45309',
    statusErrorText: '#b91c1c',
    statusInfoText: '#0369a1',
    focusRing: '#4d7c0f',
  },
};

interface ContrastTarget {
  token: keyof ThemeTokens;
  against: Array<keyof ThemeTokens>;
  ratio: number;
}

const CONTRAST_TARGETS: readonly ContrastTarget[] = [
  { token: 'text', against: ['bg', 'surface', 'surfaceElevated'], ratio: 4.5 },
  { token: 'muted', against: ['bg', 'surface'], ratio: 4.5 },
  { token: 'subtle', against: ['bg', 'surface'], ratio: 4.5 },
  { token: 'accent', against: ['bg', 'surface'], ratio: 4.5 },
  { token: 'statusOkText', against: ['surface'], ratio: 4.5 },
  { token: 'statusWarnText', against: ['surface'], ratio: 4.5 },
  { token: 'statusErrorText', against: ['surface'], ratio: 4.5 },
  { token: 'statusInfoText', against: ['surface'], ratio: 4.5 },
  { token: 'statusOnline', against: ['bg'], ratio: 3 },
  { token: 'statusWarning', against: ['bg'], ratio: 3 },
  { token: 'statusCritical', against: ['bg'], ratio: 3 },
  { token: 'statusInfo', against: ['bg'], ratio: 3 },
  { token: 'focusRing', against: ['bg'], ratio: 3 },
];

/**
 * Correct every foreground/background pair that would fail WCAG AA. The
 * function is idempotent, so it is safe to run on import and again whenever a
 * user override is merged at runtime.
 */
export function enforceThemeContrast(tokens: ThemeTokens): {
  tokens: ThemeTokens;
  fixes: string[];
} {
  const next = { ...tokens };
  const fixes: string[] = [];

  for (const target of CONTRAST_TARGETS) {
    for (const backgroundKey of target.against) {
      const before = next[target.token];
      const after = ensureContrast(before, next[backgroundKey], target.ratio);
      if (after.toLowerCase() !== before.toLowerCase()) {
        next[target.token] = after;
        fixes.push(`${target.token} on ${backgroundKey}`);
      }
    }
  }

  const accentText = bestForeground(next.accent);
  if (accentText.toLowerCase() !== next.accentText.toLowerCase()) {
    next.accentText = accentText;
    fixes.push('accentText on accent');
  }

  return { tokens: next, fixes };
}

export const BASE_THEME: Record<ThemeName, ThemeTokens> = {
  dark: enforceThemeContrast(RAW_BASE_THEME.dark).tokens,
  light: enforceThemeContrast(RAW_BASE_THEME.light).tokens,
};

export interface PresetTheme {
  light: ThemeTokens;
  dark: ThemeTokens;
}

export type PresetThemeOverrides = Partial<
  Record<ModeId, { light?: PartialThemeTokens; dark?: PartialThemeTokens }>
>;

export type LauncherDensity = 'minimal' | 'balanced' | 'full';
export type ServiceDisplayMode = 'tile' | 'row' | 'compact';
export type GridColumnsPref = 'auto' | 2 | 3 | 4 | 5 | 6;
export type TilesPerPagePref = 'auto' | 6 | 9 | 12 | 16 | 20 | 24;
export type BackgroundPresetId = 'aurora' | 'ocean' | 'midnight' | 'emerald' | 'sunset';

export const BACKGROUND_PRESET_IDS: readonly BackgroundPresetId[] = [
  'aurora',
  'ocean',
  'midnight',
  'emerald',
  'sunset',
] as const;

export interface PresetAppearance {
  backgroundType: 'gradient' | 'image';
  presetId: BackgroundPresetId;
  blurPx: number;
  overlayOpacity: number;
  cardOpacity: number;
  tileOpacity: number;
}

export type TextureStyle = 'none' | 'grid' | 'noise' | 'scanline';
export type GlowStyle = 'none' | 'soft' | 'strong';

export interface PresetAssets {
  appearance?: Partial<PresetAppearance>;
  wallpaperUrl?: string;
  texture?: TextureStyle;
  glow?: GlowStyle;
}

export interface PresetLayoutAppHub {
  density?: LauncherDensity;
  serviceDisplay?: ServiceDisplayMode;
  gridColumns?: GridColumnsPref;
  tilesPerPage?: TilesPerPagePref;
  showClock?: boolean;
  showWeatherHeader?: boolean;
  brandName?: string;
  brandLogoUrl?: string;
}

export interface PresetLayoutConsole {
  explorerSidebar?: boolean;
  density?: 'comfortable' | 'compact';
}

export interface PresetLayoutWallboard {
  density?: 'comfortable' | 'compact' | 'wall';
  showChrome?: boolean;
  autoCycleSec?: number;
}

export interface PresetLayout {
  'app-hub'?: PresetLayoutAppHub;
  console?: PresetLayoutConsole;
  wallboard?: PresetLayoutWallboard;
}

export interface PresetWidgets {
  appHub?: {
    layout?: WidgetLayout;
    showSideWidgets?: boolean;
  };
}

export type ShellVariant = 'sidebar' | 'command' | 'editorial' | 'immersive';

export interface PresetShell {
  variant: ShellVariant;
  density: 'comfortable' | 'compact';
  showTopbar: boolean;
  showBreadcrumbs: boolean;
}

export type CardVariantStyle = 'tactile' | 'glass' | 'flat' | 'elevated' | 'outline';
export type ButtonVariantStyle = 'solid' | 'soft' | 'outline' | 'ghost' | 'pill';
export type TileVariantStyle = 'glass' | 'solid' | 'outline' | 'dashed' | 'glow';
export type NavVariantStyle = 'glow' | 'underline' | 'filled' | 'minimal';
export type BadgeVariantStyle = 'soft' | 'outline' | 'solid';
export type RadiusStyle = 'sharp' | 'soft' | 'round';
export type TypeStyle = 'neutral' | 'technical' | 'editorial' | 'bold';

export interface PresetComponents {
  card: CardVariantStyle;
  button: ButtonVariantStyle;
  tile: TileVariantStyle;
  nav: NavVariantStyle;
  badge: BadgeVariantStyle;
  radius: RadiusStyle;
  type: TypeStyle;
}

export interface PresetMotion {
  level: MotionLevel;
  pulse: boolean;
  parallax: boolean;
  ambient: boolean;
}

export interface PresetTopology {
  diagramStyle: 'top-down' | 'flow-canvas' | 'radial' | 'clean-tree' | 'service-mesh';
  widgetDisplay: 'mini-diagram' | 'summary';
  skin: 'standard' | 'neon';
}

export interface PresetDocument {
  schema_version: typeof PRESET_SCHEMA_VERSION;
  id: string;
  name: string;
  description: string;
  scope: PresetScope;
  built_in?: boolean;
  theme: PresetTheme;
  themes?: PresetThemeOverrides;
  shell: PresetShell;
  layout: PresetLayout;
  components: PresetComponents;
  widgets: PresetWidgets;
  motion: PresetMotion;
  assets: PresetAssets;
  topology?: PresetTopology;
}

export interface ColorOverride {
  accentColor?: string;
  bgBaseColor?: string;
  cardSurfaceColor?: string;
  textColor?: string;
  mutedColor?: string;
}

export type PresetColorOverrides = Record<
  ModeId,
  Record<string, Partial<Record<ThemeName, ColorOverride>>>
>;

export interface ColorPrefs {
  themeMode: ThemePreference;
  /** Legacy/global fallback overrides. Empty string means inherit. */
  accentColor: string;
  bgBaseColor: string;
  cardSurfaceColor: string;
  savedColors: string[];
  /** mode -> preset id -> light/dark -> token overrides. */
  overrides: PresetColorOverrides;
}

export interface PerformancePrefs {
  lowPerformance: boolean;
  disableBlur: boolean;
  disableTransitions: boolean;
  disablePulse: boolean;
}

export interface TopologyPrefs {
  diagramStyle: PresetTopology['diagramStyle'];
  widgetDisplay: PresetTopology['widgetDisplay'];
  skin: 'standard' | 'neon';
}

export interface PresetSelection {
  source: 'builtin' | 'custom';
  id: string;
}

export interface DevicePerformanceState {
  enabled: boolean;
  prefs: PerformancePrefs;
}

export const DEFAULT_PERFORMANCE_PREFS: PerformancePrefs = {
  lowPerformance: false,
  disableBlur: false,
  disableTransitions: false,
  disablePulse: false,
};

export const DEFAULT_TOPOLOGY_PREFS: TopologyPrefs = {
  diagramStyle: 'top-down',
  widgetDisplay: 'mini-diagram',
  skin: 'standard',
};

export const DEFAULT_SHELL: PresetShell = {
  variant: 'sidebar',
  density: 'comfortable',
  showTopbar: true,
  showBreadcrumbs: true,
};

export const DEFAULT_COMPONENTS: PresetComponents = {
  card: 'tactile',
  button: 'solid',
  tile: 'glass',
  nav: 'glow',
  badge: 'soft',
  radius: 'soft',
  type: 'neutral',
};

export const DEFAULT_MOTION: PresetMotion = {
  level: 'full',
  pulse: true,
  parallax: true,
  ambient: true,
};

export const DEFAULT_ASSETS: PresetAssets = {
  texture: 'none',
  glow: 'soft',
};

export function emptyColorOverrides(): PresetColorOverrides {
  return {
    'app-hub': {},
    console: {},
    wallboard: {},
  };
}

export const DEFAULT_COLOR_PREFS: ColorPrefs = {
  themeMode: 'default',
  accentColor: '',
  bgBaseColor: '',
  cardSurfaceColor: '',
  savedColors: ['#c8f560', '#38bdf8', '#34d399', '#a78bfa', '#fbbf24', '#fb7185'],
  overrides: emptyColorOverrides(),
};

const LEGACY_SCOPE_MAP: Record<string, PresetScope> = {
  app_hub: 'app-hub',
  operations_console: 'console',
  wallboard: 'wallboard',
  full_bundle: 'full-bundle',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function normalizePresetId(value: unknown): string {
  const raw = normalizeText(value, 96).toLowerCase();
  if (!raw) return '';
  return raw.replace(/[^a-z0-9:-]+/g, '-').replace(/^-+|-+$/g, '');
}

export function normalizePresetScope(value: unknown): PresetScope | null {
  if (value === 'app-hub' || value === 'console' || value === 'wallboard' || value === 'full-bundle') {
    return value;
  }
  if (typeof value === 'string' && Object.prototype.hasOwnProperty.call(LEGACY_SCOPE_MAP, value)) {
    return LEGACY_SCOPE_MAP[value];
  }
  return null;
}

export function presetAppliesToMode(scope: PresetScope, mode: ModeId): boolean {
  return scope === 'full-bundle' || scope === mode;
}

function sanitizeThemeTokens(raw: unknown, base: ThemeTokens): {
  tokens: ThemeTokens;
  provided: PartialThemeTokens;
  warnings: string[];
} {
  const warnings: string[] = [];
  const provided: PartialThemeTokens = {};
  if (!isRecord(raw)) return { tokens: { ...base }, provided, warnings };

  for (const key of THEME_TOKEN_KEYS) {
    if (key === 'accentText') continue;
    const value = raw[key];
    if (value === undefined) continue;
    const normalized = normalizeHexColor(value);
    if (!normalized) {
      warnings.push(`Ignored invalid ${key} colour`);
      continue;
    }
    provided[key] = normalized;
  }

  const merged = { ...base, ...provided };
  const enforced = enforceThemeContrast(merged);
  for (const fix of enforced.fixes) warnings.push(`WCAG AA adjusted ${fix}`);
  return { tokens: enforced.tokens, provided, warnings };
}

function sanitizeThemePack(raw: unknown): { theme: PresetTheme; warnings: string[] } {
  const obj = isRecord(raw) ? raw : {};
  const light = sanitizeThemeTokens(obj.light, BASE_THEME.light);
  const dark = sanitizeThemeTokens(obj.dark, BASE_THEME.dark);
  return {
    theme: { light: light.tokens, dark: dark.tokens },
    warnings: [...light.warnings, ...dark.warnings],
  };
}

function sanitizeThemeOverrides(raw: unknown): PresetThemeOverrides | undefined {
  if (!isRecord(raw)) return undefined;
  const out: PresetThemeOverrides = {};
  for (const mode of MODE_ORDER) {
    const modeRaw = raw[mode];
    if (!isRecord(modeRaw)) continue;
    const light = sanitizePartialThemeTokens(modeRaw.light);
    const dark = sanitizePartialThemeTokens(modeRaw.dark);
    if (Object.keys(light).length > 0 || Object.keys(dark).length > 0) {
      out[mode] = { light, dark };
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizePartialThemeTokens(raw: unknown): PartialThemeTokens {
  const out: PartialThemeTokens = {};
  if (!isRecord(raw)) return out;
  for (const key of THEME_TOKEN_KEYS) {
    if (key === 'accentText') continue;
    const value = raw[key];
    if (value === undefined) continue;
    const normalized = normalizeHexColor(value);
    if (normalized) out[key] = normalized;
  }
  return out;
}

function sanitizeShell(raw: unknown): PresetShell {
  const obj = isRecord(raw) ? raw : {};
  const variant: ShellVariant =
    obj.variant === 'sidebar' ||
    obj.variant === 'command' ||
    obj.variant === 'editorial' ||
    obj.variant === 'immersive'
      ? obj.variant
      : DEFAULT_SHELL.variant;
  const density =
    obj.density === 'compact' || obj.density === 'comfortable' ? obj.density : DEFAULT_SHELL.density;
  return {
    variant,
    density,
    showTopbar: typeof obj.showTopbar === 'boolean' ? obj.showTopbar : DEFAULT_SHELL.showTopbar,
    showBreadcrumbs:
      typeof obj.showBreadcrumbs === 'boolean'
        ? obj.showBreadcrumbs
        : DEFAULT_SHELL.showBreadcrumbs,
  };
}

function sanitizeComponents(raw: unknown): PresetComponents {
  const obj = isRecord(raw) ? raw : {};
  const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
    typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
  return {
    card: pick(obj.card, ['tactile', 'glass', 'flat', 'elevated', 'outline'], DEFAULT_COMPONENTS.card),
    button: pick(obj.button, ['solid', 'soft', 'outline', 'ghost', 'pill'], DEFAULT_COMPONENTS.button),
    tile: pick(obj.tile, ['glass', 'solid', 'outline', 'dashed', 'glow'], DEFAULT_COMPONENTS.tile),
    nav: pick(obj.nav, ['glow', 'underline', 'filled', 'minimal'], DEFAULT_COMPONENTS.nav),
    badge: pick(obj.badge, ['soft', 'outline', 'solid'], DEFAULT_COMPONENTS.badge),
    radius: pick(obj.radius, ['sharp', 'soft', 'round'], DEFAULT_COMPONENTS.radius),
    type: pick(obj.type, ['neutral', 'technical', 'editorial', 'bold'], DEFAULT_COMPONENTS.type),
  };
}

function sanitizeMotion(raw: unknown): PresetMotion {
  const obj = isRecord(raw) ? raw : {};
  const level: MotionLevel =
    obj.level === 'reduced' || obj.level === 'none' || obj.level === 'full'
      ? obj.level
      : DEFAULT_MOTION.level;
  return {
    level,
    pulse: typeof obj.pulse === 'boolean' ? obj.pulse : DEFAULT_MOTION.pulse,
    parallax: typeof obj.parallax === 'boolean' ? obj.parallax : DEFAULT_MOTION.parallax,
    ambient: typeof obj.ambient === 'boolean' ? obj.ambient : DEFAULT_MOTION.ambient,
  };
}

function sanitizeLocalWallpaper(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const url = value.trim();
  if (!url) return '';
  if (!url.startsWith('/static/backgrounds/') || url.includes('..') || url.includes('\\')) {
    return undefined;
  }
  return url.slice(0, 512);
}

function sanitizeBrandLogoUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const url = value.trim();
  if (!url) return '';
  if (url.length > 200_000) return undefined;
  if (url.startsWith('data:image/')) return url;
  if (url.startsWith('/static/')) return url;
  if (url.startsWith('https://')) return url;
  return undefined;
}

function sanitizeAssets(raw: unknown): PresetAssets {
  if (!isRecord(raw)) return { ...DEFAULT_ASSETS };
  const out: PresetAssets = { ...DEFAULT_ASSETS };
  const texture: TextureStyle =
    raw.texture === 'grid' || raw.texture === 'noise' || raw.texture === 'scanline' || raw.texture === 'none'
      ? raw.texture
      : DEFAULT_ASSETS.texture ?? 'none';
  const glow: GlowStyle =
    raw.glow === 'none' || raw.glow === 'soft' || raw.glow === 'strong'
      ? raw.glow
      : DEFAULT_ASSETS.glow ?? 'soft';
  out.texture = texture;
  out.glow = glow;

  const wallpaper = sanitizeLocalWallpaper(raw.wallpaperUrl);
  if (wallpaper !== undefined) out.wallpaperUrl = wallpaper;

  if (isRecord(raw.appearance)) {
    const appearance = raw.appearance;
    const next: Partial<PresetAppearance> = {};
    if (appearance.backgroundType === 'gradient' || appearance.backgroundType === 'image') {
      next.backgroundType = appearance.backgroundType;
    }
    if (typeof appearance.presetId === 'string') {
      const presetId = appearance.presetId as BackgroundPresetId;
      if (BACKGROUND_PRESET_IDS.includes(presetId)) next.presetId = presetId;
    }
    if (typeof appearance.blurPx === 'number' && Number.isFinite(appearance.blurPx)) {
      next.blurPx = Math.max(0, Math.min(24, Math.round(appearance.blurPx)));
    }
    if (typeof appearance.overlayOpacity === 'number' && Number.isFinite(appearance.overlayOpacity)) {
      next.overlayOpacity = Math.max(0, Math.min(85, Math.round(appearance.overlayOpacity)));
    }
    if (typeof appearance.cardOpacity === 'number' && Number.isFinite(appearance.cardOpacity)) {
      next.cardOpacity = Math.max(10, Math.min(85, Math.round(appearance.cardOpacity)));
    }
    if (typeof appearance.tileOpacity === 'number' && Number.isFinite(appearance.tileOpacity)) {
      next.tileOpacity = Math.max(4, Math.min(40, Math.round(appearance.tileOpacity)));
    }
    if (Object.keys(next).length > 0) out.appearance = next;
  }

  return out;
}

function sanitizeAppHubLayout(raw: unknown): PresetLayoutAppHub {
  const obj = isRecord(raw) ? raw : {};
  const out: PresetLayoutAppHub = {};
  if (obj.density === 'minimal' || obj.density === 'balanced' || obj.density === 'full') {
    out.density = obj.density;
  }
  if (obj.serviceDisplay === 'tile' || obj.serviceDisplay === 'row' || obj.serviceDisplay === 'compact') {
    out.serviceDisplay = obj.serviceDisplay;
  }
  if (obj.gridColumns === 'auto' || ([2, 3, 4, 5, 6] as const).includes(obj.gridColumns as 4)) {
    out.gridColumns = obj.gridColumns as GridColumnsPref;
  }
  if (obj.tilesPerPage === 'auto' || ([6, 9, 12, 16, 20, 24] as const).includes(obj.tilesPerPage as 12)) {
    out.tilesPerPage = obj.tilesPerPage as TilesPerPagePref;
  }
  if (typeof obj.showClock === 'boolean') out.showClock = obj.showClock;
  if (typeof obj.showWeatherHeader === 'boolean') out.showWeatherHeader = obj.showWeatherHeader;
  if (typeof obj.brandName === 'string' && obj.brandName.trim()) {
    out.brandName = obj.brandName.trim().slice(0, 40);
  }
  const logo = sanitizeBrandLogoUrl(obj.brandLogoUrl);
  if (logo !== undefined) out.brandLogoUrl = logo;
  return out;
}

function sanitizeLayout(raw: unknown, scope: PresetScope): PresetLayout {
  if (!isRecord(raw)) return {};
  const out: PresetLayout = {};
  if ((scope === 'app-hub' || scope === 'full-bundle') && isRecord(raw['app-hub'])) {
    out['app-hub'] = sanitizeAppHubLayout(raw['app-hub']);
  }
  if ((scope === 'console' || scope === 'full-bundle') && isRecord(raw.console)) {
    const consoleRaw = raw.console;
    const consoleLayout: PresetLayoutConsole = {};
    if (typeof consoleRaw.explorerSidebar === 'boolean') {
      consoleLayout.explorerSidebar = consoleRaw.explorerSidebar;
    }
    if (consoleRaw.density === 'comfortable' || consoleRaw.density === 'compact') {
      consoleLayout.density = consoleRaw.density;
    }
    out.console = consoleLayout;
  }
  if ((scope === 'wallboard' || scope === 'full-bundle') && isRecord(raw.wallboard)) {
    const wallboardRaw = raw.wallboard;
    const wallboardLayout: PresetLayoutWallboard = {};
    if (
      wallboardRaw.density === 'comfortable' ||
      wallboardRaw.density === 'compact' ||
      wallboardRaw.density === 'wall'
    ) {
      wallboardLayout.density = wallboardRaw.density;
    }
    if (typeof wallboardRaw.showChrome === 'boolean') wallboardLayout.showChrome = wallboardRaw.showChrome;
    if (typeof wallboardRaw.autoCycleSec === 'number' && Number.isFinite(wallboardRaw.autoCycleSec)) {
      wallboardLayout.autoCycleSec = Math.max(5, Math.min(3600, Math.round(wallboardRaw.autoCycleSec)));
    }
    out.wallboard = wallboardLayout;
  }
  return out;
}

function sanitizeWidgets(raw: unknown, scope: PresetScope): PresetWidgets {
  if (!isRecord(raw)) return {};
  const out: PresetWidgets = {};
  if ((scope === 'app-hub' || scope === 'full-bundle') && isRecord(raw.appHub)) {
    const appHubRaw = raw.appHub;
    const appHub: NonNullable<PresetWidgets['appHub']> = {};
    if (appHubRaw.layout !== undefined) appHub.layout = sanitizeWidgetLayout(appHubRaw.layout);
    if (typeof appHubRaw.showSideWidgets === 'boolean') {
      appHub.showSideWidgets = appHubRaw.showSideWidgets;
    }
    out.appHub = appHub;
  }
  return out;
}

function sanitizeTopology(raw: unknown): PresetTopology | undefined {
  if (!isRecord(raw)) return undefined;
  const diagramStyle =
    raw.diagramStyle === 'top-down' ||
    raw.diagramStyle === 'flow-canvas' ||
    raw.diagramStyle === 'radial' ||
    raw.diagramStyle === 'clean-tree' ||
    raw.diagramStyle === 'service-mesh'
      ? raw.diagramStyle
      : DEFAULT_TOPOLOGY_PREFS.diagramStyle;
  const widgetDisplay =
    raw.widgetDisplay === 'mini-diagram' || raw.widgetDisplay === 'summary'
      ? raw.widgetDisplay
      : DEFAULT_TOPOLOGY_PREFS.widgetDisplay;
  const skin = raw.skin === 'neon' ? 'neon' : 'standard';
  return { diagramStyle, widgetDisplay, skin };
}

function legacyThemeFromColors(colors: unknown): { light: PartialThemeTokens; dark: PartialThemeTokens } {
  if (!isRecord(colors)) return { light: {}, dark: {} };
  const accent = normalizeHexColor(colors.accentColor);
  const bg = normalizeHexColor(colors.bgBaseColor);
  const surface = normalizeHexColor(colors.cardSurfaceColor);
  const light: PartialThemeTokens = {};
  const dark: PartialThemeTokens = {};
  if (accent) {
    light.accent = accent;
    dark.accent = accent;
  }
  if (bg) {
    light.bg = bg;
    dark.bg = bg;
  }
  if (surface) {
    light.surface = surface;
    dark.surface = surface;
  }
  return { light, dark };
}

function legacyMotionFromPerformance(raw: unknown): PresetMotion {
  if (!isRecord(raw)) return { ...DEFAULT_MOTION };
  const low = raw.lowPerformance === true;
  return {
    level: low ? 'none' : 'full',
    pulse: !low && raw.disablePulse !== true,
    parallax: !low && raw.disableTransitions !== true,
    ambient: !low && raw.disableBlur !== true,
  };
}

interface LegacyPresetMigration {
  scope: PresetScope;
  theme: { light: PartialThemeTokens; dark: PartialThemeTokens };
  shell: PresetShell;
  layout: PresetLayout;
  components: PresetComponents;
  widgets: PresetWidgets;
  motion: PresetMotion;
  assets: PresetAssets;
  topology?: PresetTopology;
}

function migrateLegacyPreset(obj: Record<string, unknown>, scope: PresetScope): LegacyPresetMigration {
  const legacyColors = legacyThemeFromColors(obj.colors);
  const appHub = isRecord(obj.app_hub) ? obj.app_hub : {};
  const consoleRaw = isRecord(obj.operations_console) ? obj.operations_console : {};
  const wallboardRaw = isRecord(obj.wallboard) ? obj.wallboard : {};

  const layout: PresetLayout = {
    ...(scope === 'app-hub' || scope === 'full-bundle'
      ? { 'app-hub': sanitizeAppHubLayout(appHub.layout) }
      : {}),
    ...(scope === 'console' || scope === 'full-bundle'
      ? {
          console: {
            ...(typeof consoleRaw.explorer_sidebar === 'boolean'
              ? { explorerSidebar: consoleRaw.explorer_sidebar }
              : {}),
          },
        }
      : {}),
    ...(scope === 'wallboard' || scope === 'full-bundle'
      ? {
          wallboard: {
            ...(typeof wallboardRaw.auto_cycle_sec === 'number'
              ? {
                  autoCycleSec: Math.max(
                    5,
                    Math.min(3600, Math.round(wallboardRaw.auto_cycle_sec)),
                  ),
                }
              : {}),
          },
        }
      : {}),
  };

  const assets = sanitizeAssets({
    appearance: isRecord(appHub.appearance) ? appHub.appearance : undefined,
  });

  return {
    scope,
    theme: legacyColors,
    shell: { ...DEFAULT_SHELL },
    layout,
    components: { ...DEFAULT_COMPONENTS },
    widgets:
      scope === 'app-hub' || scope === 'full-bundle'
        ? {
            appHub: {
              ...(appHub.widgets !== undefined
                ? { layout: sanitizeWidgetLayout(appHub.widgets) }
                : {}),
              ...(typeof appHub.show_side_widgets === 'boolean'
                ? { showSideWidgets: appHub.show_side_widgets }
                : {}),
            },
          }
        : {},
    motion: legacyMotionFromPerformance(obj.performance),
    assets,
    topology: sanitizeTopology(obj.topology),
  };
}

export interface PresetParseSuccess {
  ok: true;
  preset: PresetDocument;
  warnings: string[];
}

export interface PresetParseFailure {
  ok: false;
  error: string;
}

export type PresetParseResult = PresetParseSuccess | PresetParseFailure;

export interface SanitizePresetOptions {
  /** Only the built-in catalog may mark a preset as built-in. */
  builtIn?: boolean;
}

export function sanitizePresetDocument(
  raw: unknown,
  options: SanitizePresetOptions = {},
): PresetParseResult {
  if (!isRecord(raw)) return { ok: false, error: 'Preset must be a JSON object.' };
  const schemaVersion = raw.schema_version;
  if (schemaVersion !== PRESET_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported preset schema_version. Expected ${PRESET_SCHEMA_VERSION}.`,
    };
  }

  const scope = normalizePresetScope(raw.scope);
  if (!scope) {
    return {
      ok: false,
      error: 'Preset scope must be app-hub, console, wallboard, or full-bundle.',
    };
  }

  const id = normalizePresetId(raw.id);
  const name = normalizeText(raw.name, 64);
  if (!id || !name) {
    return { ok: false, error: 'Preset id and name are required.' };
  }

  const warnings: string[] = [];
  const isLegacy =
    raw.scope === 'app_hub' ||
    raw.scope === 'operations_console' ||
    raw.scope === 'full_bundle' ||
    raw.app_hub !== undefined ||
    raw.operations_console !== undefined;
  const legacy = isLegacy ? migrateLegacyPreset(raw, scope) : null;
  if (legacy && isRecord(raw.operations_console) && raw.operations_console.custom_fields !== undefined) {
    warnings.push('Custom field definitions are managed by administrators and were ignored.');
  }

  const themeSource = legacy
    ? legacy.theme
    : raw.theme;
  const { theme, warnings: themeWarnings } = sanitizeThemePack(themeSource);
  warnings.push(...themeWarnings);

  const motion = legacy ? legacy.motion : sanitizeMotion(raw.motion);
  const assets = legacy ? legacy.assets : sanitizeAssets(raw.assets);
  const themeOverrides = sanitizeThemeOverrides(raw.themes);
  const topology = legacy?.topology ?? sanitizeTopology(raw.topology);
  const preset: PresetDocument = {
    schema_version: PRESET_SCHEMA_VERSION,
    id,
    name,
    description: normalizeText(raw.description, 200),
    scope,
    ...(options.builtIn ? { built_in: true } : {}),
    theme,
    ...(themeOverrides ? { themes: themeOverrides } : {}),
    shell: legacy ? legacy.shell : sanitizeShell(raw.shell),
    layout: legacy ? legacy.layout : sanitizeLayout(raw.layout, scope),
    components: legacy ? legacy.components : sanitizeComponents(raw.components),
    widgets: legacy ? legacy.widgets : sanitizeWidgets(raw.widgets, scope),
    motion,
    assets,
    ...(topology ? { topology } : {}),
  };

  const bytes = presetByteLength(preset);
  if (bytes > PRESET_LIMITS.maxPresetBytes) {
    return {
      ok: false,
      error: `Preset is ${Math.ceil(bytes / 1024)} KB; the limit is ${
        PRESET_LIMITS.maxPresetBytes / 1024
      } KB.`,
    };
  }

  return { ok: true, preset, warnings };
}

export function parsePresetJson(rawText: string): PresetParseResult {
  const text = rawText.trim();
  if (!text) return { ok: false, error: 'Preset file is empty.' };
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > PRESET_LIMITS.maxPresetBytes) {
    return {
      ok: false,
      error: `Preset file is ${Math.ceil(bytes / 1024)} KB; the limit is ${
        PRESET_LIMITS.maxPresetBytes / 1024
      } KB.`,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Preset file is not valid JSON.' };
  }
  return sanitizePresetDocument(parsed);
}

export function presetByteLength(preset: PresetDocument): number {
  return new TextEncoder().encode(JSON.stringify(preset)).length;
}

export function serializePreset(preset: PresetDocument): string {
  return JSON.stringify(preset, null, 2);
}

export function clonePreset(preset: PresetDocument): PresetDocument {
  return JSON.parse(JSON.stringify(preset)) as PresetDocument;
}

export function sanitizePresetList(raw: unknown): {
  presets: PresetDocument[];
  warnings: string[];
} {
  if (!Array.isArray(raw)) return { presets: [], warnings: [] };
  const warnings: string[] = [];
  const presets: PresetDocument[] = [];
  const seen = new Set<string>();
  let totalBytes = 0;

  for (const item of raw) {
    if (presets.length >= PRESET_LIMITS.maxCustomPresets) {
      warnings.push(`Only ${PRESET_LIMITS.maxCustomPresets} custom presets are kept.`);
      break;
    }
    const result = sanitizePresetDocument(item);
    if (!result.ok) {
      warnings.push(result.error);
      continue;
    }
    if (seen.has(result.preset.id)) continue;
    const bytes = presetByteLength(result.preset);
    if (totalBytes + bytes > PRESET_LIMITS.maxAggregateBytes) {
      warnings.push('Stored presets exceeded the aggregate size limit; extra presets were dropped.');
      break;
    }
    seen.add(result.preset.id);
    presets.push(result.preset);
    totalBytes += bytes;
  }

  return { presets, warnings };
}

export function sanitizeColorOverride(raw: unknown): ColorOverride {
  if (!isRecord(raw)) return {};
  const out: ColorOverride = {};
  const mapping: Array<[keyof ColorOverride, string]> = [
    ['accentColor', 'accentColor'],
    ['bgBaseColor', 'bgBaseColor'],
    ['cardSurfaceColor', 'cardSurfaceColor'],
    ['textColor', 'textColor'],
    ['mutedColor', 'mutedColor'],
  ];
  for (const [key, source] of mapping) {
    const normalized = normalizeHexColor(raw[source]);
    if (normalized) out[key] = normalized;
  }
  return out;
}

function sanitizeColorOverrides(raw: unknown): PresetColorOverrides {
  const out = emptyColorOverrides();
  if (!isRecord(raw)) return out;
  for (const mode of MODE_ORDER) {
    const modeRaw = raw[mode];
    if (!isRecord(modeRaw)) continue;
    let presetCount = 0;
    for (const [presetId, presetRaw] of Object.entries(modeRaw)) {
      if (presetCount >= PRESET_LIMITS.maxCustomPresets) break;
      const normalizedId = normalizePresetId(presetId);
      if (!normalizedId || !isRecord(presetRaw)) continue;
      const light = sanitizeColorOverride(presetRaw.light);
      const dark = sanitizeColorOverride(presetRaw.dark);
      if (Object.keys(light).length === 0 && Object.keys(dark).length === 0) continue;
      out[mode][normalizedId] = {
        ...(Object.keys(light).length > 0 ? { light } : {}),
        ...(Object.keys(dark).length > 0 ? { dark } : {}),
      };
      presetCount += 1;
    }
  }
  return out;
}

export function sanitizeColorPrefs(raw: unknown): ColorPrefs {
  if (!isRecord(raw)) {
    return {
      ...DEFAULT_COLOR_PREFS,
      savedColors: [...DEFAULT_COLOR_PREFS.savedColors],
      overrides: emptyColorOverrides(),
    };
  }

  const themeMode: ThemePreference =
    raw.themeMode === 'system' ||
    raw.themeMode === 'light' ||
    raw.themeMode === 'dark' ||
    raw.themeMode === 'default'
      ? raw.themeMode
      : DEFAULT_COLOR_PREFS.themeMode;

  const accentColor = normalizeHexColor(raw.accentColor) ?? '';
  const bgBaseColor = normalizeHexColor(raw.bgBaseColor) ?? '';
  const cardSurfaceColor = normalizeHexColor(raw.cardSurfaceColor) ?? '';
  const savedColors = Array.isArray(raw.savedColors)
    ? raw.savedColors
        .map((value) => normalizeHexColor(value))
        .filter((value): value is string => value !== null)
        .filter((value, index, all) => all.indexOf(value) === index)
        .slice(0, PRESET_LIMITS.maxSavedColors)
    : [...DEFAULT_COLOR_PREFS.savedColors];

  return {
    themeMode,
    accentColor,
    bgBaseColor,
    cardSurfaceColor,
    savedColors,
    overrides: sanitizeColorOverrides(raw.overrides),
  };
}

export function sanitizePerformancePrefs(raw: unknown): PerformancePrefs {
  if (!isRecord(raw)) return { ...DEFAULT_PERFORMANCE_PREFS };
  return {
    lowPerformance: raw.lowPerformance === true,
    disableBlur: raw.disableBlur === true,
    disableTransitions: raw.disableTransitions === true,
    disablePulse: raw.disablePulse === true,
  };
}

export function sanitizeDevicePerformance(raw: unknown): DevicePerformanceState {
  if (!isRecord(raw)) return { enabled: false, prefs: { ...DEFAULT_PERFORMANCE_PREFS } };
  return {
    enabled: raw.enabled === true,
    prefs: sanitizePerformancePrefs(raw.prefs),
  };
}

export function sanitizeTopologyPrefs(raw: unknown): TopologyPrefs {
  const parsed = sanitizeTopology(raw);
  return parsed
    ? { ...parsed, skin: parsed.skin ?? DEFAULT_TOPOLOGY_PREFS.skin }
    : { ...DEFAULT_TOPOLOGY_PREFS };
}

export interface ResolvedTheme {
  tokens: ThemeTokens;
  fixes: string[];
}

function mergeProvidedTokens(base: ThemeTokens, provided: PartialThemeTokens | undefined): ThemeTokens {
  if (!provided) return { ...base };
  const next = { ...base };
  for (const key of THEME_TOKEN_KEYS) {
    const value = provided[key];
    if (value) next[key] = value;
  }
  return next;
}

/**
 * Resolve the final token set for a mode, theme and preset, including the
 * per-preset user overrides, then enforce WCAG AA one last time.
 */
export function resolveThemeTokens(
  preset: PresetDocument,
  mode: ModeId,
  themeName: ThemeName,
  colorPrefs: ColorPrefs,
): ResolvedTheme {
  let tokens: ThemeTokens = { ...preset.theme[themeName] };
  const modeOverride = preset.themes?.[mode]?.[themeName];
  tokens = mergeProvidedTokens(tokens, modeOverride);

  if (colorPrefs.accentColor) tokens.accent = colorPrefs.accentColor;
  if (colorPrefs.bgBaseColor) tokens.bg = colorPrefs.bgBaseColor;
  if (colorPrefs.cardSurfaceColor) tokens.surface = colorPrefs.cardSurfaceColor;

  const presetOverride = colorPrefs.overrides?.[mode]?.[preset.id]?.[themeName];
  if (presetOverride?.accentColor) tokens.accent = presetOverride.accentColor;
  if (presetOverride?.bgBaseColor) tokens.bg = presetOverride.bgBaseColor;
  if (presetOverride?.cardSurfaceColor) tokens.surface = presetOverride.cardSurfaceColor;
  if (presetOverride?.textColor) tokens.text = presetOverride.textColor;
  if (presetOverride?.mutedColor) tokens.muted = presetOverride.mutedColor;

  return enforceThemeContrast(tokens);
}

/** Reset a theme token back to the preset value for one mode/theme pair. */
export function clearColorOverride(
  colorPrefs: ColorPrefs,
  mode: ModeId,
  presetId: string,
  themeName: ThemeName,
  keys?: Array<keyof ColorOverride>,
): ColorPrefs {
  const overrides = sanitizeColorOverrides(colorPrefs.overrides);
  const presetEntry = overrides[mode]?.[presetId];
  if (!presetEntry) return colorPrefs;
  const themeEntry = presetEntry[themeName];
  if (!themeEntry) return colorPrefs;

  if (!keys || keys.length === 0) {
    delete presetEntry[themeName];
  } else {
    for (const key of keys) delete themeEntry[key];
    if (Object.keys(themeEntry).length === 0) delete presetEntry[themeName];
  }
  if (Object.keys(presetEntry).length === 0) delete overrides[mode][presetId];
  return { ...colorPrefs, overrides };
}

/** Report which token pairs are currently at or below a target ratio. */
export function contrastWarnings(tokens: ThemeTokens): string[] {
  const checks: Array<[keyof ThemeTokens, keyof ThemeTokens, number]> = [
    ['text', 'bg', 4.5],
    ['text', 'surface', 4.5],
    ['muted', 'bg', 4.5],
    ['muted', 'surface', 4.5],
    ['subtle', 'bg', 4.5],
    ['accent', 'bg', 4.5],
    ['accent', 'surface', 4.5],
  ];
  return checks
    .filter(([foreground, background, minimum]) => {
      return contrastRatio(tokens[foreground], tokens[background]) < minimum;
    })
    .map(([foreground, background]) => `${foreground} on ${background}`);
}

