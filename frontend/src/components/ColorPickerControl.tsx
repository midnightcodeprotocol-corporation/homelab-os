import { useState } from 'react';
import { Plus, RotateCcw } from 'lucide-react';

type ColorFormat = 'hex' | 'rgb' | 'hsl';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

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
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const k = (n: number) => (n + hn / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(Math.round(255 * f(0)), Math.round(255 * f(8)), Math.round(255 * f(4)));
}

interface ColorPickerControlProps {
  label: string;
  description?: string;
  value: string;
  fallbackHex: string;
  allowClear?: boolean;
  savedColors: string[];
  onChange: (nextHex: string) => void;
  onSaveColor?: (hex: string) => void;
}

export function ColorPickerControl({
  label,
  description,
  value,
  fallbackHex,
  allowClear = false,
  savedColors,
  onChange,
  onSaveColor,
}: ColorPickerControlProps) {
  const [format, setFormat] = useState<ColorFormat>('hex');
  const activeHex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallbackHex;
  const rgb = hexToRgb(activeHex);
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);

  return (
    <div className="tactile-card rounded-2xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-text">{label}</p>
          {description && <p className="text-xs text-muted mt-0.5">{description}</p>}
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="color"
            aria-label={`${label} color picker`}
            value={activeHex}
            onChange={(e) => onChange(e.target.value)}
            className="h-8 w-10 cursor-pointer rounded-lg border border-border bg-transparent p-0.5"
          />
          {allowClear && value !== '' && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label={`Reset ${label}`}
              className="rounded-lg border border-border bg-surface-elevated p-1.5 text-muted hover:text-text cursor-pointer"
              title="Reset to theme default"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Format Switcher + Inputs */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={`${label} format`}
          value={format}
          onChange={(e) => setFormat(e.target.value as ColorFormat)}
          className="rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs font-mono text-text"
        >
          <option value="hex">Hex</option>
          <option value="rgb">RGB</option>
          <option value="hsl">HSL</option>
        </select>

        {format === 'hex' && (
          <input
            type="text"
            aria-label={`${label} hex value`}
            value={value || activeHex}
            onChange={(e) => {
              const v = e.target.value.trim();
              if (/^#[0-9a-fA-F]{6}$/.test(v)) onChange(v);
            }}
            placeholder={fallbackHex}
            className="flex-1 min-w-28 rounded-lg border border-border bg-bg px-3 py-1.5 text-xs font-mono text-text"
          />
        )}

        {format === 'rgb' && (
          <div className="flex flex-1 items-center gap-1.5">
            {(['r', 'g', 'b'] as const).map((ch) => (
              <input
                key={ch}
                type="number"
                min={0}
                max={255}
                aria-label={`${label} ${ch.toUpperCase()}`}
                value={rgb[ch]}
                onChange={(e) => {
                  const next = { ...rgb, [ch]: Number(e.target.value) };
                  onChange(rgbToHex(next.r, next.g, next.b));
                }}
                className="w-16 rounded-lg border border-border bg-bg px-2 py-1.5 text-xs font-telemetry text-text"
              />
            ))}
          </div>
        )}

        {format === 'hsl' && (
          <div className="flex flex-1 items-center gap-1.5">
            <input
              type="number"
              min={0}
              max={360}
              aria-label={`${label} Hue`}
              value={hsl.h}
              onChange={(e) => onChange(hslToHex(Number(e.target.value), hsl.s, hsl.l))}
              className="w-16 rounded-lg border border-border bg-bg px-2 py-1.5 text-xs font-telemetry text-text"
            />
            <input
              type="number"
              min={0}
              max={100}
              aria-label={`${label} Saturation`}
              value={hsl.s}
              onChange={(e) => onChange(hslToHex(hsl.h, Number(e.target.value), hsl.l))}
              className="w-16 rounded-lg border border-border bg-bg px-2 py-1.5 text-xs font-telemetry text-text"
            />
            <input
              type="number"
              min={0}
              max={100}
              aria-label={`${label} Lightness`}
              value={hsl.l}
              onChange={(e) => onChange(hslToHex(hsl.h, hsl.s, Number(e.target.value)))}
              className="w-16 rounded-lg border border-border bg-bg px-2 py-1.5 text-xs font-telemetry text-text"
            />
          </div>
        )}

        {onSaveColor && (
          <button
            type="button"
            onClick={() => onSaveColor(activeHex)}
            title="Save to palette"
            aria-label={`Save ${activeHex} to palette`}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-elevated px-2 py-1.5 text-[11px] text-muted hover:text-text cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>Save</span>
          </button>
        )}
      </div>

      {/* Hue Slider */}
      <div className="space-y-1">
        <input
          type="range"
          min={0}
          max={360}
          aria-label={`${label} hue slider`}
          value={hsl.h}
          onChange={(e) => onChange(hslToHex(Number(e.target.value), hsl.s, hsl.l))}
          className="h-2 w-full cursor-pointer appearance-none rounded-full"
          style={{
            background:
              'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
          }}
        />
      </div>

      {/* Saved Swatches */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {savedColors.map((hex) => (
          <button
            key={hex}
            type="button"
            aria-label={`Select saved color ${hex}`}
            onClick={() => onChange(hex)}
            style={{ backgroundColor: hex }}
            className={`h-6 w-6 rounded-full border-2 cursor-pointer transition-transform ${
              activeHex.toLowerCase() === hex.toLowerCase()
                ? 'border-text scale-110'
                : 'border-transparent opacity-85 hover:opacity-100'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
