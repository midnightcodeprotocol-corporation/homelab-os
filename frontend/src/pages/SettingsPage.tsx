import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, Cloud, Image, Layers, LayoutGrid, Network, Palette, Save, SlidersHorizontal, Link2 } from 'lucide-react';
import { ColorPickerPanel } from '../components/ColorPickerPanel';
import { LauncherBackgroundSettings } from '../components/LauncherBackgroundSettings';
import { LauncherLayoutSettings } from '../components/LauncherLayoutSettings';
import { LauncherWidgetOrganizer } from '../components/LauncherWidgetOrganizer';
import { LauncherShortcutManager } from '../components/LauncherShortcutManager';
import { PerformanceSettingsCard } from '../components/PerformanceSettingsCard';
import { PresetManagerCard } from '../components/PresetManagerCard';
import { TopologySettingsCard } from '../components/TopologySettingsCard';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { updateSettings } from '../services/api';
import type { AppSettings, UserProfile } from '../types/system';

interface SettingsPageProps {
  settings: AppSettings;
  user: UserProfile;
  onUpdated: (next: AppSettings) => void;
}

type SettingsTab = 'general' | 'presets' | 'topology' | 'launcher-bg' | 'launcher-layout' | 'launcher-widgets' | 'shortcuts' | 'weather';

const ACCENT_PRESETS = ['#c8f560', '#38bdf8', '#34d399', '#a78bfa', '#fbbf24', '#fb7185'];

const SETTINGS_TABS: Array<{ id: SettingsTab; label: string; icon: typeof Palette }> = [
  { id: 'general', label: 'General & Theme', icon: Palette },
  { id: 'presets', label: 'Presets & Templates', icon: Layers },
  { id: 'topology', label: 'Topology Viewer', icon: Network },
  { id: 'launcher-bg', label: 'App Hub Background', icon: Image },
  { id: 'launcher-layout', label: 'App Hub Screen & Grid', icon: SlidersHorizontal },
  { id: 'launcher-widgets', label: 'App Hub Widgets', icon: LayoutGrid },
  { id: 'shortcuts', label: 'Shortcuts', icon: Link2 },
  { id: 'weather', label: 'Weather & Operations Console', icon: Cloud },
];

export function SettingsPage({ settings, user, onUpdated }: SettingsPageProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const resolveTabFromLocation = (): SettingsTab => {
    const params = new URLSearchParams(location.search);
    const tab = params.get('tab');
    if (tab === 'presets' || location.hash === '#presets') return 'presets';
    if (tab === 'topology' || location.hash === '#topology') return 'topology';
    if (tab === 'widgets' || location.hash === '#launcher-widgets') return 'launcher-widgets';
    if (tab === 'background' || location.hash === '#launcher-bg') return 'launcher-bg';
    if (tab === 'layout' || location.hash === '#launcher-layout') return 'launcher-layout';
    if (tab === 'shortcuts' || location.hash === '#shortcuts') return 'shortcuts';
    if (tab === 'weather') return 'weather';
    return 'general';
  };

  const activeTab = resolveTabFromLocation();
  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function selectTab(id: SettingsTab) {
    const tabParamMap: Record<SettingsTab, string> = {
      general: '',
      presets: '?tab=presets',
      topology: '?tab=topology',
      'launcher-bg': '?tab=background',
      'launcher-layout': '?tab=layout',
      'launcher-widgets': '?tab=widgets',
      shortcuts: '?tab=shortcuts',
      weather: '?tab=weather',
    };
    navigate(`/settings${tabParamMap[id]}`, { replace: true });
    setMessage(null);
    setError(null);
  }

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
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted mt-1">
          Configure appearance, App Hub background &amp; widgets, regional preferences, and integrations by sub-feature.
        </p>
      </div>

      {/* Sub-feature Tabs */}
      <div
        role="tablist"
        aria-label="Settings sub-features"
        className="flex flex-wrap gap-2 border-b border-border pb-3"
      >
        {SETTINGS_TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium border cursor-pointer transition-colors ${
                active
                  ? 'glow-active-nav text-accent'
                  : 'border-border bg-surface text-muted hover:text-text hover:bg-surface-elevated'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {!canEdit && (activeTab === 'general' || activeTab === 'weather') && (
        <div className="status-banner-warn rounded-xl p-4 text-sm" role="status">
          Your role ({user.role}) has read-only access to server settings. App Hub background and widget layout can still be customized per browser.
        </div>
      )}

      {message && (
        <div className="status-banner-ok rounded-xl p-3.5 text-sm flex items-center gap-2" aria-live="polite">
          <Check className="h-4 w-4" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="status-banner-error rounded-xl p-3.5 text-sm" role="alert">
          {error}
        </div>
      )}

      {activeTab === 'general' && (
        <form onSubmit={handleSave} className="space-y-6">
          <Card title="Appearance" subtitle="Theme mode and global accent color">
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

          <Card title="Tutorial &amp; Onboarding" subtitle="Aktifkan, nonaktifkan, atau tampilkan ulang pop-up tutorial App Hub">
            <div className="space-y-4">
              <label className="flex items-center gap-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={form.tutorial_enabled}
                  onChange={(e) => {
                    setForm({ ...form, tutorial_enabled: e.target.checked });
                    if (e.target.checked) {
                      window.localStorage.setItem('homelab_os_tutorial_pending_v1', 'true');
                      window.localStorage.removeItem('homelab_os_tutorial_dismissed_v1');
                    } else {
                      window.localStorage.setItem('homelab_os_tutorial_dismissed_v1', 'true');
                      window.localStorage.setItem('homelab_os_tutorial_pending_v1', 'false');
                      window.dispatchEvent(new Event('homelab-tutorial-dismissed'));
                    }
                  }}
                  className="h-4 w-4 accent-[var(--color-accent)]"
                />
                <span>Aktifkan tutorial pop-up saat pertama kali menggunakan</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    window.localStorage.removeItem('homelab_os_tutorial_dismissed_v1');
                    window.localStorage.setItem('homelab_os_tutorial_pending_v1', 'true');
                    window.dispatchEvent(new Event('homelab-tutorial-show'));
                    setMessage('Tutorial pop-up ditampilkan.');
                  }}
                >
                  Tampilkan Tutorial Sekarang
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    window.localStorage.setItem('homelab_os_tutorial_dismissed_v1', 'true');
                    window.localStorage.setItem('homelab_os_tutorial_pending_v1', 'false');
                    window.dispatchEvent(new Event('homelab-tutorial-dismissed'));
                    setMessage('Tutorial pop-up ditutup.');
                  }}
                >
                  Tutup Tutorial
                </Button>
              </div>
            </div>
          </Card>

          {canEdit && (
            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                <span>{saving ? 'Saving...' : 'Save General Settings'}</span>
              </Button>
            </div>
          )}

          <ColorPickerPanel csrfToken={user.csrf_token} appTheme={settings.theme} />
          <PerformanceSettingsCard csrfToken={user.csrf_token} />
        </form>
      )}

      {activeTab === 'presets' && <PresetManagerCard csrfToken={user.csrf_token} />}

      {activeTab === 'topology' && <TopologySettingsCard csrfToken={user.csrf_token} />}

      {activeTab === 'launcher-bg' && <LauncherBackgroundSettings csrfToken={user.csrf_token} />}

      {activeTab === 'launcher-layout' && <LauncherLayoutSettings />}

      {activeTab === 'launcher-widgets' && <LauncherWidgetOrganizer />}

      {activeTab === 'shortcuts' && <LauncherShortcutManager user={user} />}

      {activeTab === 'weather' && (
        <form onSubmit={handleSave} className="space-y-6">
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

          <Card title="Operations Console Widgets" subtitle="Show or hide sections on Operations Console">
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
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={form.tutorial_enabled}
                  onChange={(e) => {
                    setForm({ ...form, tutorial_enabled: e.target.checked });
                    if (e.target.checked) {
                      window.localStorage.setItem('homelab_os_tutorial_pending_v1', 'true');
                      window.localStorage.removeItem('homelab_os_tutorial_dismissed_v1');
                      window.dispatchEvent(new Event('homelab-tutorial-show'));
                    } else {
                      window.dispatchEvent(new Event('homelab-tutorial-dismissed'));
                    }
                  }}
                  className="h-4 w-4"
                />
                <span>Show App Hub tutorial on next new browser</span>
              </label>
              <Button type="button" variant="secondary" onClick={() => {
                window.localStorage.removeItem('homelab_os_tutorial_dismissed_v1');
                window.localStorage.setItem('homelab_os_tutorial_pending_v1', 'true');
                window.dispatchEvent(new Event('homelab-tutorial-show'));
                setMessage('Tutorial opened.');
              }}>
                <span>Show tutorial now</span>
              </Button>
            </div>
          </Card>

          {canEdit && (
            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                <span>{saving ? 'Saving...' : 'Save Weather & Operations Console'}</span>
              </Button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
