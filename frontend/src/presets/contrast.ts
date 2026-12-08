/**
 * WCAG 2.x colour maths used by the theme/preset engine.
 *
 * Only hex colours are accepted. Values may include an alpha channel; contrast
 * calculations composite translucent colours over an opaque backdrop so a
 * decorative border can never crash validation.
 */
export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_RE.test(value.trim());
}

export function normalizeHexColor(value: unknown): string | null {
  if (!isHexColor(value)) return null;
  let hex = value.trim().toLowerCase();
  if (hex.length === 4) {
    hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  return hex;
}

export function parseHexColor(value: string): RgbaColor | null {
  const hex = normalizeHexColor(value);
  if (!hex) return null;
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
    a: hex.length === 9 ? Number.parseInt(hex.slice(7, 9), 16) / 255 : 1,
  };
}

export function toHexColor(color: RgbaColor): string {
  const channel = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');
  const base = `#${channel(color.r)}${channel(color.g)}${channel(color.b)}`;
  return color.a >= 0.999 ? base : `${base}${channel(color.a * 255)}`;
}

function composite(foreground: RgbaColor, background: RgbaColor): RgbaColor {
  if (foreground.a >= 0.999) return foreground;
  const a = foreground.a;
  return {
    r: foreground.r * a + background.r * (1 - a),
    g: foreground.g * a + background.g * (1 - a),
    b: foreground.b * a + background.b * (1 - a),
    a: 1,
  };
}

/** WCAG relative luminance (alpha ignored / composited by the caller). */
export function relativeLuminance(color: RgbaColor): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
}

/** Contrast ratio between two colours. Result is in the range 1..21. */
export function contrastRatio(foreground: string, background: string): number {
  const fgRaw = parseHexColor(foreground);
  const bgRaw = parseHexColor(background);
  if (!fgRaw || !bgRaw) return 1;
  const bg = bgRaw.a >= 0.999 ? bgRaw : composite(bgRaw, { r: 0, g: 0, b: 0, a: 1 });
  const fg = fgRaw.a >= 0.999 ? fgRaw : composite(fgRaw, bg);
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function rgbToHsl(color: RgbaColor): { h: number; s: number; l: number } {
  const r = color.r / 255;
  const g = color.g / 255;
  const b = color.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const delta = max - min;
  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let h: number;
  if (max === r) h = (g - b) / delta + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / delta + 2;
  else h = (r - g) / delta + 4;
  return { h: h / 6, s, l };
}

function hslToRgb(h: number, s: number, l: number): RgbaColor {
  if (s === 0) {
    const value = Math.round(l * 255);
    return { r: value, g: value, b: value, a: 1 };
  }
  const hueToChannel = (p: number, q: number, t: number) => {
    let next = t;
    if (next < 0) next += 1;
    if (next > 1) next -= 1;
    if (next < 1 / 6) return p + (q - p) * 6 * next;
    if (next < 1 / 2) return q;
    if (next < 2 / 3) return p + (q - p) * (2 / 3 - next) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hueToChannel(p, q, h + 1 / 3) * 255),
    g: Math.round(hueToChannel(p, q, h) * 255),
    b: Math.round(hueToChannel(p, q, h - 1 / 3) * 255),
    a: 1,
  };
}

/**
 * Return a colour with at least `minRatio` contrast against `background`.
 * The hue and saturation of the original colour are preserved; lightness is
 * moved only as far as needed. Falls back to black/white when no tinted colour
 * can satisfy the target.
 */
export function ensureContrast(foreground: string, background: string, minRatio = 4.5): string {
  const fg = parseHexColor(foreground);
  const bg = parseHexColor(background);
  if (!fg || !bg) return foreground;
  if (contrastRatio(foreground, background) >= minRatio) return toHexColor(fg);

  const hsl = rgbToHsl(fg);
  const bgLuminance = relativeLuminance(bg);
  const prefersLight = bgLuminance < 0.35;
  const candidates: string[] = [];

  const attempt = (direction: 'light' | 'dark') => {
    for (let step = 1; step <= 50; step += 1) {
      const amount = step / 50;
      const lightness =
        direction === 'light'
          ? hsl.l + (1 - hsl.l) * amount
          : hsl.l * (1 - amount);
      const candidate = toHexColor(hslToRgb(hsl.h, hsl.s, lightness));
      if (contrastRatio(candidate, background) >= minRatio) return candidate;
    }
    return null;
  };

  const first = attempt(prefersLight ? 'light' : 'dark');
  if (first) return first;
  candidates.push(toHexColor(hslToRgb(hsl.h, hsl.s, prefersLight ? 1 : 0)));

  const second = attempt(prefersLight ? 'dark' : 'light');
  if (second) return second;

  const dark = '#0b0f17';
  const light = '#ffffff';
  return contrastRatio(light, background) >= contrastRatio(dark, background) ? light : dark;
}

/** Pick the most legible foreground for an accent/button background. */
export function bestForeground(background: string): string {
  const dark = '#0b0f17';
  const light = '#ffffff';
  return contrastRatio(light, background) >= contrastRatio(dark, background) ? light : dark;
}

/** Ratio formatted for display, e.g. `7.24:1`. */
export function formatContrastRatio(foreground: string, background: string): string {
  return `${contrastRatio(foreground, background).toFixed(2)}:1`;
}
