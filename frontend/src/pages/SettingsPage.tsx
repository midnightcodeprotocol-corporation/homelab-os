import { useState, type FormEvent } from 'react';
import { Check, Save } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { updateSettings } from '../services/api';
import type { AppSettings, UserProfile } from '../types/system';

interface SettingsPageProps {
  settings: AppSettings;
  user: UserProfile;
  onUpdated: (next: AppSettings) => void;
}

const ACCENT_PRESETS = ['#c8f560', '#38bdf8', '#34d399', '#a78bfa', '#fbbf24', '#fb7185'];

export function SettingsPage({ settings, user, onUpdated }: SettingsPageProps) {
  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canEdit = user.role === 'owner' || user.role === 'admin';

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const updated = await updateSettings(form, user.csrf_token);
      onUpdated(updated);
      setForm(updated);
      setMessage('Settings saved.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted mt-1">
          Configure appearance, regional preferences, weather provider, and dashboard widgets.
        </p>
      </div>

      {!canEdit && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          Your role ({user.role}) has read-only access to system settings.
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-sm text-emerald-200 flex items-center gap-2">
          <Check className="h-4 w-4" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <Card title="Appearance" subtitle="Theme mode and accent color">
          <div className="space-y-4">
            <div className="flex gap-3">
              {(['dark', 'light'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setForm({ ...form, theme: mode })}
                  className={`flex-1 rounded-xl border px-4 py-2.5 text-sm font-medium capitalize cursor-pointer ${
                    form.theme === mode
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-border bg-surface-elevated text-muted'
                  }`}
                >
                  {mode} mode
                </button>
              ))}
            </div>

            <div>
              <span className="block text-sm font-medium mb-2">Accent Color</span>
              <div className="flex flex-wrap items-center gap-2.5">
                {ACCENT_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setForm({ ...form, accent_color: hex })}
                    style={{ backgroundColor: hex }}
                    aria-label={`Select accent ${hex}`}
                    className={`h-8 w-8 rounded-full border-2 cursor-pointer ${
                      form.accent_color.toLowerCase() === hex
                        ? 'border-white scale-110'
                        : 'border-transparent opacity-80'
                    }`}
                  />
                ))}
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.accent_color}
                  onChange={(e) => setForm({ ...form, accent_color: e.target.value })}
                  pattern="^#[0-9a-fA-F]{6}$"
                  className="w-28 rounded-xl border border-border bg-bg px-3 py-1.5 text-xs font-mono"
                />
              </div>
            </div>
          </div>
        </Card>

        <Card title="Regional" subtitle="Timezone and display language">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Timezone</span>
              <input
                type="text"
                disabled={!canEdit}
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Language</span>
              <select
                disabled={!canEdit}
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm"
              >
                <option value="en">English</option>
                <option value="id">Bahasa Indonesia</option>
              </select>
            </label>
          </div>
        </Card>

        <Card title="Weather Provider" subtitle="Optional Open-Meteo integration">
          <div className="space-y-4">
            <label className="flex items-center gap-3 text-sm cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={form.weather_enabled}
                onChange={(e) => setForm({ ...form, weather_enabled: e.target.checked })}
                className="h-4 w-4 accent-[var(--color-accent)]"
              />
              <span>Enable weather widget (Open-Meteo)</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">Location Label</span>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.weather_location}
                  onChange={(e) => setForm({ ...form, weather_location: e.target.value })}
                  placeholder="e.g. Surabaya"
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">Latitude</span>
                <input
                  type="number"
                  step="any"
                  disabled={!canEdit}
                  value={form.weather_lat ?? ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      weather_lat: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  placeholder="-7.2575"
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">Longitude</span>
                <input
                  type="number"
                  step="any"
                  disabled={!canEdit}
                  value={form.weather_lon ?? ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      weather_lon: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  placeholder="112.7521"
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                />
              </label>
            </div>
          </div>
        </Card>

        <Card title="Dashboard Widgets" subtitle="Show or hide sections on Home Dashboard">
          <div className="space-y-2.5 text-sm">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={form.show_weather_widget}
                onChange={(e) => setForm({ ...form, show_weather_widget: e.target.checked })}
                className="h-4 w-4"
              />
              <span>Show Weather Card</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={form.show_shortcuts_widget}
                onChange={(e) => setForm({ ...form, show_shortcuts_widget: e.target.checked })}
                className="h-4 w-4"
              />
              <span>Show Quick Access Shortcuts</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={form.show_notes_widget}
                onChange={(e) => setForm({ ...form, show_notes_widget: e.target.checked })}
                className="h-4 w-4"
              />
              <span>Show Quick Notes</span>
            </label>
          </div>
        </Card>

        {canEdit && (
          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
