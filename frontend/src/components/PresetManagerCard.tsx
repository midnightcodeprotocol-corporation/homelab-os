import { useState, type ChangeEvent } from 'react';
import { Check, Download, FileCode2, FileUp, Layers, Trash2 } from 'lucide-react';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import {
  APP_HUB_PRESETS,
  CONSOLE_PRESETS,
  WALLBOARD_PRESETS,
  buildPresetTemplateJson,
  exportPresetJson,
  importPresetJson,
  saveLauncherPreferences,
  useLauncherPrefs,
  type PresetSelection,
} from '../stores/viewMode';
import type { ModeId } from '../config/modes.ts';
import { presetAppliesToMode } from '../presets/schema.ts';

function triggerJsonDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const MODE_SECTIONS: Array<{
  mode: ModeId;
  title: string;
  presets: Array<{ id: string; name: string; desc: string }>;
}> = [
  { mode: 'app-hub', title: 'App Hub', presets: APP_HUB_PRESETS },
  { mode: 'console', title: 'Operations Console', presets: CONSOLE_PRESETS },
  { mode: 'wallboard', title: 'Wallboard', presets: WALLBOARD_PRESETS },
];

export function PresetManagerCard({ csrfToken }: { csrfToken: string }) {
  const {
    mode,
    customPresets,
    presetSelection,
    activePreset,
    selectPreset: applyPreset,
    deleteCustomPreset: removeCustomPreset,
  } = useLauncherPrefs();
  const [exportMode, setExportMode] = useState<ModeId>('app-hub');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function persist() {
    if (!csrfToken) return;
    setBusy(true);
    try {
      await saveLauncherPreferences(csrfToken);
    } catch {
      // Keep the local preset selection even if offline.
    } finally {
      setBusy(false);
    }
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const text = await file.text();
      const imported = await importPresetJson(text, csrfToken || undefined);
      const warningSuffix =
        imported.warnings.length > 0 ? ` ${imported.warnings.length} value(s) were adjusted.` : '';
      setNotice(
        `${imported.replaced ? 'Replaced' : 'Imported'} and applied preset "${imported.preset.name}" (${imported.preset.scope}).${warningSuffix}`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to import preset JSON');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div className="status-banner-ok rounded-xl p-3.5 text-sm flex items-center gap-2" role="status" aria-live="polite">
          <Check className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="status-banner-error rounded-xl p-3.5 text-sm" role="alert" aria-live="polite">
          {error}
        </div>
      )}

      <Card
        title="Preset Gallery (Per-User)"
        subtitle="A preset changes the full mode: theme tokens, shell, layout, component variants, widgets, motion, and local assets"
      >
        <div className="space-y-6">
          <div className="rounded-xl border border-border bg-surface-elevated/60 p-3">
            <p className="text-[11px] font-mono uppercase tracking-wider text-muted">
              Active in {mode === 'app-hub' ? 'App Hub' : mode === 'console' ? 'Operations Console' : 'Wallboard'}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-text">{activePreset.name}</span>
              <Badge variant="accent">{activePreset.shell.variant}</Badge>
              <Badge variant="neutral">{activePreset.components.card} cards</Badge>
              <Badge variant="neutral">{activePreset.components.tile} tiles</Badge>
              <Badge variant="neutral">{activePreset.components.type} type</Badge>
              <Badge variant="neutral">{activePreset.motion.level} motion</Badge>
            </div>
            <p className="mt-1 text-xs text-muted">{activePreset.description}</p>
          </div>

          {MODE_SECTIONS.map((section) => {
            const selection = presetSelection[section.mode];
            const selectedValue = `${selection.source}:${selection.id}`;
            const applicableCustom = customPresets.filter((preset) =>
              presetAppliesToMode(preset.scope, section.mode),
            );
            const selectedCustom =
              selection.source === 'custom'
                ? customPresets.find((preset) => preset.id === selection.id) ?? null
                : null;
            return (
              <div key={section.mode} className="space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                  <label className="block min-w-0 space-y-1">
                    <span className="text-sm font-medium text-text">{section.title} Preset</span>
                    <select
                      value={selectedValue}
                      disabled={busy}
                      onChange={(event) => {
                        const value = event.target.value;
                        const separator = value.indexOf(':');
                        const source = value.slice(0, separator) as PresetSelection['source'];
                        const id = value.slice(separator + 1);
                        applyPreset(section.mode, { source, id });
                        const label =
                          source === 'custom'
                            ? customPresets.find((preset) => preset.id === id)?.name
                            : section.presets.find(
                                (preset) => `${section.mode}:${preset.id}` === id,
                              )?.name;
                        setNotice(`${section.title} preset changed to "${label ?? id}".`);
                        void persist();
                      }}
                      aria-label={`${section.title} preset`}
                      className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus-ring)]"
                    >
                      <optgroup label="Built-in">
                        {section.presets.map((preset) => (
                          <option key={preset.id} value={`builtin:${section.mode}:${preset.id}`}>
                            {preset.name} — {preset.desc}
                          </option>
                        ))}
                      </optgroup>
                      {applicableCustom.length > 0 && (
                        <optgroup label="Custom">
                          {applicableCustom.map((preset) => (
                            <option key={preset.id} value={`custom:${preset.id}`}>
                              {preset.name} ({preset.scope})
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={!selectedCustom || busy}
                    onClick={() => {
                      if (!selectedCustom) return;
                      if (
                        !window.confirm(
                          `Delete preset "${selectedCustom.name}"? It will be removed from every mode it applies to.`,
                        )
                      ) {
                        return;
                      }
                      void removeCustomPreset(selectedCustom.id, csrfToken || undefined);
                      setNotice(`Removed "${selectedCustom.name}".`);
                    }}
                    aria-label={`Delete selected ${section.title} preset`}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs font-medium text-text transition-colors hover:border-[color:var(--color-status-error-text)] hover:text-[color:var(--color-status-error-text)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus-ring)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete preset</span>
                  </button>
                </div>
                {selectedCustom ? (
                  <p className="text-[11px] text-muted">
                    Custom preset · {selectedCustom.description || 'No description'}
                  </p>
                ) : (
                  <p className="text-[11px] text-muted">Built-in preset · cannot be deleted</p>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <Card
        title="Custom Presets, Import &amp; Export"
        subtitle="Import a validated v1 preset, export the current mode with your overrides, or start from the template"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                triggerJsonDownload('homelab-os-preset-template.v1.json', buildPresetTemplateJson());
                setNotice('Downloaded compatible preset template JSON.');
              }}
            >
              <FileCode2 className="h-4 w-4" />
              <span>Download Template JSON</span>
            </Button>

            <label className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-surface-elevated px-4 py-2 text-sm font-medium text-text hover:border-accent/50 cursor-pointer focus-within:ring-2 focus-within:ring-[var(--color-focus-ring)]">
              <FileUp className="h-4 w-4 text-accent" />
              <span>Import Preset (.json)</span>
              <input
                type="file"
                accept="application/json,.json"
                disabled={busy}
                className="sr-only"
                onChange={(e) => void handleImportFile(e)}
              />
            </label>

            <div className="flex items-center gap-2 ml-auto">
              <select
                value={exportMode}
                aria-label="Export mode"
                onChange={(e) => setExportMode(e.target.value as ModeId)}
                className="rounded-xl border border-border bg-bg px-3 py-2 text-xs text-text"
              >
                <option value="app-hub">App Hub</option>
                <option value="console">Operations Console</option>
                <option value="wallboard">Wallboard</option>
              </select>
              <Button
                type="button"
                onClick={() => {
                  triggerJsonDownload(
                    `homelab-os-${exportMode}.v1.json`,
                    exportPresetJson(exportMode),
                  );
                  setNotice(`Exported the active ${exportMode} preset with your current overrides.`);
                }}
              >
                <Download className="h-4 w-4" />
                <span>Export</span>
              </Button>
            </div>
          </div>

          {customPresets.length > 0 ? (
            <div className="space-y-2 pt-3 border-t border-border/60">
              <p className="text-xs font-mono uppercase tracking-wider text-muted">
                Saved Custom Presets ({customPresets.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {customPresets.map((preset) => {
                  return (
                    <div
                      key={preset.id}
                      className="tactile-card rounded-xl p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Layers className="h-3.5 w-3.5 text-accent shrink-0" />
                          <span className="text-xs font-semibold text-text truncate">{preset.name}</span>
                          <Badge variant="neutral">{preset.scope}</Badge>
                        </div>
                        {preset.description && (
                          <p className="text-[11px] text-muted truncate mt-0.5">{preset.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`Delete preset ${preset.name}`}
                          onClick={() => {
                            if (
                              !window.confirm(
                                `Delete preset "${preset.name}"? It will be removed from every mode it applies to.`,
                              )
                            ) {
                              return;
                            }
                            void removeCustomPreset(preset.id, csrfToken || undefined);
                            setNotice(`Removed "${preset.name}".`);
                          }}
                          className="rounded-lg p-1.5 text-muted hover:text-[var(--color-status-error-text)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus-ring)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted pt-3 border-t border-border/60">
              No custom presets yet. Import a v1 JSON file or start from the template.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
