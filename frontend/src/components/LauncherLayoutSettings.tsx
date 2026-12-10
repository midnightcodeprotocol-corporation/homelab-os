import { useState } from 'react';
import { Check, Hexagon, LayoutGrid, List, Maximize2, Minimize2, RotateCcw, Save, Upload } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import {
  useLauncherPrefs,
  type GridColumnsPref,
  type LauncherDensity,
  type LauncherLayoutPrefs,
  type ServiceDisplayMode,
  type TilesPerPagePref,
} from '../stores/viewMode';

export function LauncherLayoutSettings() {
  const { layoutPrefs, updateLayoutPrefs } = useLauncherPrefs();
  const [draft, setDraft] = useState<LauncherLayoutPrefs>(layoutPrefs);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  function handleSave() {
    updateLayoutPrefs(draft);
    setSavedMsg('App Hub grid & screen layout saved and applied.');
  }

  return (
    <Card
      title="Screen Layout & Service Grid"
      subtitle="Control screen density (minimalist vs full bento), service display mode, columns, and pagination"
    >
      <div className="space-y-6">
        {savedMsg && (
          <div className="status-banner-ok rounded-xl p-3 text-xs flex items-center gap-2" role="status" aria-live="polite">
            <Check className="h-4 w-4 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}

        {/* Screen Density */}
        <div className="space-y-2">
          <span className="text-sm font-medium block">Screen Density Mode</span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                {
                  id: 'minimal',
                  title: 'Minimalist',
                  desc: 'Centered search & tiles, hides side widgets',
                  icon: Minimize2,
                },
                {
                  id: 'balanced',
                  title: 'Balanced (3-Col)',
                  desc: 'Dashwise layout with left/right widgets',
                  icon: LayoutGrid,
                },
                {
                  id: 'full',
                  title: 'Full Bento',
                  desc: 'Wide edge-to-edge canvas with wider panels',
                  icon: Maximize2,
                },
              ] as Array<{
                id: LauncherDensity;
                title: string;
                desc: string;
                icon: typeof Minimize2;
              }>
            ).map(({ id, title, desc, icon: Icon }) => {
              const active = draft.density === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setDraft((p) => ({ ...p, density: id }));
                    setSavedMsg(null);
                  }}
                  className={`rounded-xl border p-3.5 text-left cursor-pointer transition-colors ${
                    active
                      ? 'border-accent bg-accent/15 text-text'
                      : 'border-border bg-surface-elevated text-muted hover:text-text'
                  }`}
                >
                  <Icon className={`h-4 w-4 mb-1.5 ${active ? 'text-accent' : ''}`} />
                  <p className="text-xs font-semibold">{title}</p>
                  <p className="text-[11px] opacity-80 mt-0.5">{desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Service Display Mode */}
        <div className="space-y-2">
          <span className="text-sm font-medium block">Service Shortcut Style</span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                {
                  id: 'tile',
                  title: 'Tile (Icon Box)',
                  desc: 'Large centered icon & name',
                  icon: LayoutGrid,
                },
                {
                  id: 'row',
                  title: 'Row (List + IP)',
                  desc: 'Horizontal rows showing IP address & group',
                  icon: List,
                },
                {
                  id: 'compact',
                  title: 'Compact Grid',
                  desc: 'Dense mini-cards for many services',
                  icon: LayoutGrid,
                },
              ] as Array<{
                id: ServiceDisplayMode;
                title: string;
                desc: string;
                icon: typeof LayoutGrid;
              }>
            ).map(({ id, title, desc, icon: Icon }) => {
              const active = draft.serviceDisplay === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setDraft((p) => ({ ...p, serviceDisplay: id }));
                    setSavedMsg(null);
                  }}
                  className={`rounded-xl border p-3.5 text-left cursor-pointer transition-colors ${
                    active
                      ? 'border-accent bg-accent/15 text-text'
                      : 'border-border bg-surface-elevated text-muted hover:text-text'
                  }`}
                >
                  <Icon className={`h-4 w-4 mb-1.5 ${active ? 'text-accent' : ''}`} />
                  <p className="text-xs font-semibold">{title}</p>
                  <p className="text-[11px] opacity-80 mt-0.5">{desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Columns & Items per page */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border/60">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Service Grid Columns</span>
            <select
              value={String(draft.gridColumns)}
              onChange={(e) => {
                const raw = e.target.value;
                setDraft((p) => ({
                  ...p,
                  gridColumns: (raw === 'auto' ? 'auto' : Number(raw)) as GridColumnsPref,
                }));
              }}
              className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm"
            >
              <option value="auto">Auto (Responsive)</option>
              {[2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} Columns
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Services Per Page</span>
            <select
              value={String(draft.tilesPerPage)}
              onChange={(e) => {
                const raw = e.target.value;
                setDraft((p) => ({
                  ...p,
                  tilesPerPage: (raw === 'auto' ? 'auto' : Number(raw)) as TilesPerPagePref,
                }));
              }}
              className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm"
            >
              <option value="auto">Auto (Fit Screen)</option>
              {[6, 9, 12, 16, 20, 24].map((n) => (
                <option key={n} value={n}>
                  {n} Services
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Brand & Logo */}
        <div className="space-y-3 pt-3 border-t border-border/60">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-sm font-medium block">Brand Name &amp; Logo</span>
              <span className="text-xs text-muted">Customize the title and icon shown in the App Hub and sidebar.</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-elevated px-3 py-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-accent/15 overflow-hidden">
                {draft.brandLogoUrl ? (
                  <img src={draft.brandLogoUrl} alt="" className="h-4 w-4 object-contain" />
                ) : (
                  <Hexagon className="h-4 w-4 text-accent" />
                )}
              </span>
              <span className="text-xs font-semibold text-text">{draft.brandName || 'Homelab OS'}</span>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">Display Name</span>
              <input
                type="text"
                maxLength={40}
                value={draft.brandName}
                onChange={(e) => setDraft((p) => ({ ...p, brandName: e.target.value }))}
                placeholder="Homelab OS"
                className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm"
              />
            </label>
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted block">Logo Image URL or Upload</span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={draft.brandLogoUrl}
                  onChange={(e) => setDraft((p) => ({ ...p, brandLogoUrl: e.target.value }))}
                  placeholder="https://... or upload icon"
                  className="flex-1 min-w-0 rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                />
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs font-medium cursor-pointer hover:border-accent">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          setDraft((p) => ({ ...p, brandLogoUrl: reader.result as string }));
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                {draft.brandLogoUrl && (
                  <button
                    type="button"
                    aria-label="Reset logo"
                    onClick={() => setDraft((p) => ({ ...p, brandLogoUrl: '' }))}
                    className="rounded-xl border border-border bg-surface-elevated px-2.5 py-2 text-xs text-muted hover:text-text cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Header Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-border/60">
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showClock}
                onChange={(e) => setDraft((p) => ({ ...p, showClock: e.target.checked }))}
                className="h-4 w-4 accent-[var(--color-accent)]"
              />
              <span>Show Dot-Matrix Clock</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showWeatherHeader}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, showWeatherHeader: e.target.checked }))
                }
                className="h-4 w-4 accent-[var(--color-accent)]"
              />
              <span>Show Header Weather</span>
            </label>
          </div>

          <Button type="button" onClick={handleSave}>
            <Save className="h-4 w-4" />
            <span>Save &amp; Apply</span>
          </Button>
        </div>
      </div>
    </Card>
  );
}
