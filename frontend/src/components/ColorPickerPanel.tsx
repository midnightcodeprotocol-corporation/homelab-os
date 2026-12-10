import { useEffect, useState } from 'react';
import { Moon, Palette, Plus, RotateCcw, Sun } from 'lucide-react';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { saveLauncherPreferences, useLauncherPrefs } from '../stores/viewMode';
import { resolveThemeName } from '../presets/runtime.ts';
import { resolveThemeTokens } from '../presets/schema.ts';
import type { ColorOverride, ThemeName, ThemePreference, ThemeTokens } from '../presets/schema.ts';

type ColorFormat = 'hex' | 'rgb' | 'hsl';
type ColorTarget = keyof Pick<
  ColorOverride,
  'accentColor' | 'bgBaseColor' | 'cardSurfaceColor' | 'textColor' | 'mutedColor'
>;

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 200, g: 245, b: 96 };
  return {
    r: Number.parseInt(clean.slice(0, 2), 16),
    g: Number.parseInt(clean.slice(2, 4), 16),
    b: Number.parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: Math.round(l * 100) };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: Math.round((h / 6) * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToHex(h: number, s: number, l: number): string {
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = ln - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color);
  };
  return rgbToHex(f(0), f(8), f(4));
}

const TARGETS: Array<{ id: ColorTarget; token: keyof ThemeTokens; label: string }> = [
  { id: 'accentColor', token: 'accent', label: 'Accent Color' },
  { id: 'bgBaseColor', token: 'bg', label: 'Background Base' },
  { id: 'cardSurfaceColor', token: 'surface', label: 'Card Surface' },
  { id: 'textColor', token: 'text', label: 'Primary Text' },
  { id: 'mutedColor', token: 'muted', label: 'Muted Text' },
];

const THEME_OPTIONS: Array<{ id: ThemePreference; label: string }> = [
  { id: 'default', label: 'Follow app default' },
  { id: 'system', label: 'Follow system' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

function currentSystemTheme(): ThemeName {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ColorPickerPanel({
  csrfToken,
  appTheme = 'dark',
}: {
  csrfToken: string;
  appTheme?: string;
}) {
  const {
    mode,
    colorPrefs,
    activePreset,
    updateColorPrefs,
    setColorOverride,
    resetColorOverride,
    resetAllColorOverrides,
  } = useLauncherPrefs();
  const [target, setTarget] = useState<ColorTarget>('accentColor');
  const [format, setFormat] = useState<ColorFormat>('hex');
  const [notice, setNotice] = useState<string | null>(null);
  const [systemTheme, setSystemTheme] = useState<ThemeName>(currentSystemTheme);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystemTheme(query.matches ? 'dark' : 'light');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const themeName = resolveThemeName(colorPrefs.themeMode, appTheme, systemTheme);
  const resolvedTokens = resolveThemeTokens(activePreset, mode, themeName, colorPrefs).tokens;
  const override = colorPrefs.overrides[mode]?.[activePreset.id]?.[themeName] ?? {};
  const targetDef = TARGETS.find((item) => item.id === target) ?? TARGETS[0];
  const currentHex = override[targetDef.id] ?? resolvedTokens[targetDef.token];
  const isOverridden = Boolean(override[targetDef.id]);
  const rgb = hexToRgb(currentHex);
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);

  function applyColor(hex: string) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    setColorOverride(mode, activePreset.id, themeName, { [targetDef.id]: hex });
    setNotice(null);
  }

  async function persistColors() {
    if (!csrfToken) {
      setNotice('Color overrides applied locally.');
      return;
    }
    try {
      await saveLauncherPreferences(csrfToken);
      setNotice('Color overrides saved & synced.');
    } catch {
      setNotice('Color overrides applied locally.');
    }
  }

  function saveCurrentSwatch() {
    const lower = currentHex.toLowerCase();
    if (colorPrefs.savedColors.some((c) => c.toLowerCase() === lower)) return;
    updateColorPrefs({ savedColors: [currentHex, ...colorPrefs.savedColors].slice(0, 18) });
  }

  return (
    <Card
      title="Color Overrides (Mode, Preset &amp; Theme)"
      subtitle="Override accent, background, surface, and text per mode and theme; preset values are restored with one click"
      action={
        <Button
          type="button"
          variant="secondary"
          className="px-3 py-1.5 text-xs"
          onClick={() => {
            resetAllColorOverrides();
            setNotice('All color overrides reset to preset values.');
            void persistColors();
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset All</span>
        </Button>
      }
    >
      <div className="space-y-4">
        {notice && (
          <p className="status-banner-ok rounded-xl px-3 py-2 text-xs" role="status" aria-live="polite">
            {notice}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface-elevated/60 p-3">
          <span className="text-[11px] font-mono uppercase tracking-wider text-muted">
            Editing scope
          </span>
          <span className="text-xs font-semibold text-text">
            {mode === 'app-hub' ? 'App Hub' : mode === 'console' ? 'Operations Console' : 'Wallboard'}
            {' · '}
            {activePreset.name}
            {' · '}
            {themeName}
          </span>
          <label className="ml-auto flex items-center gap-2 text-xs text-muted">
            <span>Theme</span>
            <select
              value={colorPrefs.themeMode}
              aria-label="Theme preference"
              onChange={(e) => {
                updateColorPrefs({ themeMode: e.target.value as ThemePreference });
                setNotice(null);
              }}
              className="rounded-lg border border-border bg-bg px-2 py-1.5 text-xs text-text"
            >
              {THEME_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            {themeName === 'dark' ? (
              <Moon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            )}
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {TARGETS.map((item) => {
            const active = target === item.id;
            const value = override[item.id] ?? resolvedTokens[item.token];
            const overridden = Boolean(override[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTarget(item.id)}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus-ring)] ${
                  active ? 'glow-active-nav text-text' : 'border-border bg-surface-elevated text-muted hover:text-text'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-text truncate">{item.label}</div>
                  <div className="text-[10px] font-mono text-muted">
                    {overridden ? value : 'Preset value'}
                  </div>
                </div>
                <span
                  className="h-6 w-6 rounded-lg border border-white/20 shrink-0"
                  style={{ backgroundColor: value }}
                />
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4 items-center rounded-2xl border border-border bg-bg/50 p-4">
          <label className="flex flex-col items-center gap-1.5 cursor-pointer">
            <input
              type="color"
              aria-label={`Pick ${targetDef.label}`}
              value={currentHex}
              onChange={(e) => applyColor(e.target.value)}
              className="h-16 w-20 cursor-pointer rounded-xl border border-border bg-transparent p-0.5"
            />
            <span className="text-[10px] font-mono text-muted flex items-center gap-1">
              <Palette className="h-3 w-3 text-accent" />
              Wheel
            </span>
          </label>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={format}
                aria-label="Color format"
                onChange={(e) => setFormat(e.target.value as ColorFormat)}
                className="rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs font-mono text-text"
              >
                <option value="hex">HEX</option>
                <option value="rgb">RGB</option>
                <option value="hsl">HSL</option>
              </select>

              {format === 'hex' && (
                <input
                  type="text"
                  aria-label="Hex color value"
                  value={currentHex}
                  onChange={(e) => applyColor(e.target.value)}
                  pattern="^#[0-9a-fA-F]{6}$"
                  className="w-28 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-mono text-text"
                />
              )}

              {format === 'rgb' && (
                <div className="flex items-center gap-1.5">
                  {(['r', 'g', 'b'] as const).map((ch) => (
                    <input
                      key={ch}
                      type="number"
                      min={0}
                      max={255}
                      aria-label={`RGB ${ch.toUpperCase()}`}
                      value={rgb[ch]}
                      onChange={(e) => {
                        const next = { ...rgb, [ch]: Number(e.target.value) };
                        applyColor(rgbToHex(next.r, next.g, next.b));
                      }}
                      className="w-16 rounded-xl border border-border bg-surface px-2 py-1.5 text-xs font-mono text-text"
                    />
                  ))}
                </div>
              )}

              {format === 'hsl' && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={360}
                    aria-label="HSL Hue"
                    value={hsl.h}
                    onChange={(e) => applyColor(hslToHex(Number(e.target.value), hsl.s, hsl.l))}
                    className="w-16 rounded-xl border border-border bg-surface px-2 py-1.5 text-xs font-mono text-text"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    aria-label="HSL Saturation"
                    value={hsl.s}
                    onChange={(e) => applyColor(hslToHex(hsl.h, Number(e.target.value), hsl.l))}
                    className="w-16 rounded-xl border border-border bg-surface px-2 py-1.5 text-xs font-mono text-text"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    aria-label="HSL Lightness"
                    value={hsl.l}
                    onChange={(e) => applyColor(hslToHex(hsl.h, hsl.s, Number(e.target.value)))}
                    className="w-16 rounded-xl border border-border bg-surface px-2 py-1.5 text-xs font-mono text-text"
                  />
                </div>
              )}

              <Button type="button" variant="secondary" className="px-2.5 py-1.5 text-xs" onClick={saveCurrentSwatch}>
                <Plus className="h-3.5 w-3.5" />
                <span>Save Swatch</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                className="px-2.5 py-1.5 text-xs"
                disabled={!isOverridden}
                onClick={() => {
                  resetColorOverride(mode, activePreset.id, themeName, [targetDef.id]);
                  setNotice(`${targetDef.label} reset to the preset value.`);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset token</span>
              </Button>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-mono uppercase tracking-wider text-muted block">
                Saved Colors ({colorPrefs.savedColors.length}/18)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {colorPrefs.savedColors.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Apply saved color ${hex}`}
                    onClick={() => applyColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`h-6 w-6 rounded-full border-2 cursor-pointer transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus-ring)] ${
                      currentHex.toLowerCase() === hex.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-transparent opacity-85 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>

            <p className="text-[11px] text-muted">
              Overrides are stored for this mode, preset, and theme. Values are
              automatically corrected to keep WCAG AA contrast.
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="button" onClick={() => void persistColors()}>
            Save Color Overrides
          </Button>
        </div>
      </div>
    </Card>
  );
}
