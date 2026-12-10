/**
 * Translate a resolved preset document into root data attributes and CSS
 * custom properties. Nothing here accepts free-form CSS: values come from the
 * validated schema or fixed font stacks.
 */
import type { ModeId } from '../config/modes.ts';
import {
  resolveThemeTokens,
  type ColorPrefs,
  type PerformancePrefs,
  type PresetDocument,
  type ThemeName,
  type ThemePreference,
  type ThemeTokens,
  type TypeStyle,
} from './schema.ts';

export interface PresetRuntime {
  tokens: ThemeTokens;
  cssVars: Record<string, string>;
  fontVars: Record<string, string>;
  attributes: Record<string, string>;
  fixes: string[];
  presetId: string;
  presetName: string;
  motionLevel: 'full' | 'reduced' | 'none';
}

export interface PresetRuntimeInput {
  preset: PresetDocument;
  mode: ModeId;
  theme: ThemeName;
  colorPrefs: ColorPrefs;
  performance: PerformancePrefs;
  reduceMotion: boolean;
}

const TOKEN_VARS: Record<keyof ThemeTokens, string> = {
  accent: '--color-accent',
  accentText: '--color-accent-text',
  bg: '--color-bg',
  surface: '--color-surface',
  surfaceElevated: '--color-surface-elevated',
  border: '--color-border',
  text: '--color-text',
  muted: '--color-muted',
  subtle: '--color-subtle',
  statusOnline: '--color-status-online',
  statusWarning: '--color-status-warning',
  statusCritical: '--color-status-critical',
  statusInfo: '--color-status-info',
  statusOkText: '--color-status-ok-text',
  statusWarnText: '--color-status-warn-text',
  statusErrorText: '--color-status-error-text',
  statusInfoText: '--color-status-info-text',
  focusRing: '--color-focus-ring',
};

const FONT_STACKS: Record<
  TypeStyle,
  { heading: string; body: string; mono: string }
> = {
  neutral: {
    heading: "'Inter', 'DM Sans', system-ui, -apple-system, sans-serif",
    body: "'Inter', 'DM Sans', system-ui, -apple-system, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, Consolas, monospace",
  },
  technical: {
    heading: "'JetBrains Mono', ui-monospace, Consolas, monospace",
    body: "'Inter', 'DM Sans', system-ui, -apple-system, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, Consolas, monospace",
  },
  editorial: {
    heading: "Georgia, 'Times New Roman', 'Iowan Old Style', serif",
    body: "'Inter', 'DM Sans', system-ui, -apple-system, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, Consolas, monospace",
  },
  bold: {
    heading: "'Inter', 'DM Sans', system-ui, -apple-system, sans-serif",
    body: "'Inter', 'DM Sans', system-ui, -apple-system, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, Consolas, monospace",
  },
};

export function resolveThemeName(
  preference: ThemePreference,
  appDefault: 'light' | 'dark' | string | undefined,
  systemTheme: ThemeName,
): ThemeName {
  if (preference === 'light' || preference === 'dark') return preference;
  if (preference === 'system') return systemTheme;
  return appDefault === 'light' ? 'light' : 'dark';
}

export function buildPresetRuntime(input: PresetRuntimeInput): PresetRuntime {
  const { preset, mode, theme, colorPrefs, performance, reduceMotion } = input;
  const resolved = resolveThemeTokens(preset, mode, theme, colorPrefs);
  const fonts = FONT_STACKS[preset.components.type];

  const motionLevel: 'full' | 'reduced' | 'none' = performance.lowPerformance
    ? 'none'
    : reduceMotion
      ? preset.motion.level === 'none'
        ? 'none'
        : 'reduced'
      : preset.motion.level;

  const cssVars: Record<string, string> = {};
  for (const [token, variable] of Object.entries(TOKEN_VARS) as Array<[keyof ThemeTokens, string]>) {
    cssVars[variable] = resolved.tokens[token];
  }

  // Status *text* readouts reuse the contrast-checked preset status text
  // tokens, so a preset also decides how "online/overdue/running" labels look.
  cssVars['--color-status-online-ink'] = resolved.tokens.statusOkText;
  cssVars['--color-status-warning-ink'] = resolved.tokens.statusWarnText;
  cssVars['--color-status-critical-ink'] = resolved.tokens.statusErrorText;
  cssVars['--color-status-info-ink'] = resolved.tokens.statusInfoText;

  const fontVars: Record<string, string> = {
    '--font-heading': fonts.heading,
    '--font-display': fonts.heading,
    '--font-sans': fonts.body,
    '--font-mono': fonts.mono,
  };

  // Radius scale: overriding the Tailwind radius tokens makes every
  // `rounded-*` utility follow the preset instead of only hand-written
  // component classes. `rounded-full` is intentionally absent.
  const radiusVars =
    preset.components.radius === 'sharp'
      ? { '--radius-lg': '4px', '--radius-xl': '6px', '--radius-2xl': '8px', '--radius-3xl': '10px' }
      : preset.components.radius === 'round'
        ? { '--radius-lg': '14px', '--radius-xl': '20px', '--radius-2xl': '26px', '--radius-3xl': '32px' }
        : { '--radius-lg': '10px', '--radius-xl': '14px', '--radius-2xl': '18px', '--radius-3xl': '22px' };
  Object.assign(fontVars, radiusVars);

  const attributes: Record<string, string> = {
    mode,
    theme,
    preset: preset.id,
    shell: preset.shell.variant,
    shellDensity: preset.shell.density,
    card: preset.components.card,
    button: preset.components.button,
    tile: preset.components.tile,
    nav: preset.components.nav,
    badge: preset.components.badge,
    radius: preset.components.radius,
    type: preset.components.type,
    motion: motionLevel,
    motionPulse: String(preset.motion.pulse && !performance.disablePulse && !performance.lowPerformance),
    motionAmbient: String(
      preset.motion.ambient && !performance.lowPerformance && !performance.disableBlur,
    ),
    texture: performance.lowPerformance ? 'none' : preset.assets.texture ?? 'none',
    glow: performance.lowPerformance ? 'none' : preset.assets.glow ?? 'soft',
  };

  return {
    tokens: resolved.tokens,
    cssVars,
    fontVars,
    attributes,
    fixes: resolved.fixes,
    presetId: preset.id,
    presetName: preset.name,
    motionLevel,
  };
}

const RUNTIME_DATA_KEYS = [
  'mode',
  'theme',
  'preset',
  'shell',
  'shellDensity',
  'card',
  'button',
  'tile',
  'nav',
  'badge',
  'radius',
  'type',
  'motion',
  'motionPulse',
  'motionAmbient',
  'texture',
  'glow',
] as const;

export function applyPresetRuntime(runtime: PresetRuntime): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  for (const key of RUNTIME_DATA_KEYS) {
    const value = runtime.attributes[key];
    if (value === undefined) {
      delete root.dataset[key];
    } else {
      root.dataset[key] = value;
    }
  }

  for (const [variable, value] of Object.entries(runtime.cssVars)) {
    root.style.setProperty(variable, value);
  }
  for (const [variable, value] of Object.entries(runtime.fontVars)) {
    root.style.setProperty(variable, value);
  }
}
