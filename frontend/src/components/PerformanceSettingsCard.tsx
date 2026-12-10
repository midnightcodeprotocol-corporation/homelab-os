import { useState } from 'react';
import { Cpu, MonitorSmartphone, RotateCcw, Sparkles } from 'lucide-react';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { saveLauncherPreferences, useLauncherPrefs } from '../stores/viewMode';

export function PerformanceSettingsCard({ csrfToken }: { csrfToken: string }) {
  const {
    performancePrefs,
    devicePerformance,
    effectivePerformancePrefs,
    updatePerformancePrefs,
    setDevicePerformanceEnabled,
    resetDevicePerformance,
  } = useLauncherPrefs();
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  async function togglePatch(patch: Partial<typeof performancePrefs>) {
    updatePerformancePrefs(patch);
    if (devicePerformance.enabled) {
      setSavedMsg('Performance preference applied to this device only.');
      return;
    }
    if (!csrfToken) {
      setSavedMsg('Performance preference applied locally.');
      return;
    }
    try {
      await saveLauncherPreferences(csrfToken);
      setSavedMsg('Performance settings saved for your account.');
    } catch {
      setSavedMsg('Performance preference applied locally.');
    }
  }

  const masterOn = effectivePerformancePrefs.lowPerformance;

  return (
    <Card
      title="Performance &amp; Animations"
      subtitle="Choose a synced default for your account, or override effects for this device only"
      action={
        <Badge variant={masterOn ? 'warn' : 'ok'}>
          {masterOn ? 'Low-Spec Mode' : 'Full Effects'}
        </Badge>
      }
    >
      <div className="space-y-4">
        {savedMsg && (
          <p className="status-banner-ok rounded-xl px-3 py-2 text-xs" role="status" aria-live="polite">
            {savedMsg}
          </p>
        )}

        <label className="tactile-card flex items-center justify-between gap-3 rounded-2xl p-4 cursor-pointer">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-accent/15 p-2 text-accent">
              <MonitorSmartphone className="h-4 w-4" />
            </div>
            <div>
              <span className="text-sm font-semibold text-text block">
                This device only
              </span>
              <span className="text-xs text-muted">
                Keeps these performance choices in this browser. Your synced account
                default is not changed.
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={devicePerformance.enabled}
            aria-label="Use performance settings for this device only"
            onChange={(e) => {
              setDevicePerformanceEnabled(e.target.checked);
              setSavedMsg(
                e.target.checked
                  ? 'Device-only override enabled. Changes stay on this device.'
                  : 'Using your synced account performance settings.',
              );
            }}
            className="h-5 w-5 accent-[var(--color-accent)] shrink-0"
          />
        </label>

        <label className="tactile-card flex items-center justify-between gap-3 rounded-2xl p-4 cursor-pointer">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-accent/15 p-2 text-accent">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <span className="text-sm font-semibold text-text block">
                Low-Performance Mode (Disable All Animations)
              </span>
              <span className="text-xs text-muted">
                Turns off backdrop blur, decorative texture, card motion, transitions,
                and pulse effects.
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={masterOn}
            aria-label="Enable low-performance mode"
            onChange={(e) => void togglePatch({ lowPerformance: e.target.checked })}
            className="h-5 w-5 accent-[var(--color-accent)] shrink-0"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          {[
            {
              key: 'disableBlur' as const,
              title: 'Disable Background Blur',
              desc: 'Removes glass backdrop blur & ambient glow',
            },
            {
              key: 'disableTransitions' as const,
              title: 'Disable UI Transitions',
              desc: 'Instant hover, modal, and layout changes',
            },
            {
              key: 'disablePulse' as const,
              title: 'Disable Live Pulse',
              desc: 'Stops clock colon blink & pulse dots',
            },
          ].map((item) => (
            <label
              key={item.key}
              className={`rounded-xl border border-border bg-surface-elevated/60 p-3 flex items-start justify-between gap-2 cursor-pointer ${
                masterOn ? 'opacity-50' : ''
              }`}
            >
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-text">
                  <Sparkles className="h-3 w-3 text-accent shrink-0" />
                  <span>{item.title}</span>
                </div>
                <p className="text-[11px] text-muted mt-1">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                disabled={masterOn}
                aria-label={item.title}
                checked={masterOn || effectivePerformancePrefs[item.key]}
                onChange={(e) => void togglePatch({ [item.key]: e.target.checked })}
                className="h-4 w-4 accent-[var(--color-accent)] shrink-0 mt-0.5"
              />
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-[11px] text-muted">
            {devicePerformance.enabled
              ? 'Device-only override is active; effects follow this browser.'
              : 'These settings sync to your account across devices.'}
          </p>
          {devicePerformance.enabled && (
            <Button
              type="button"
              variant="secondary"
              className="px-3 py-1.5 text-xs"
              onClick={() => {
                resetDevicePerformance();
                setSavedMsg('Device override cleared. Using synced account settings.');
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Use synced settings</span>
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
