import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import {
  saveLauncherPreferences,
  useLauncherPrefs,
  type CustomFieldDef,
} from '../stores/viewMode';

const DEFAULT_BUILT_IN_FIELDS: CustomFieldDef[] = [
  { id: 'w-summary', key: 'summary', label: 'Overview KPI Cards', target: 'widget', visible: true, order: 0 },
  { id: 'w-hosts', key: 'hosts', label: 'Node Telemetry', target: 'widget', visible: true, order: 1 },
  { id: 'w-favorites', key: 'favorites', label: 'Favorite Services', target: 'widget', visible: true, order: 2 },
  { id: 'w-notes', key: 'notes', label: 'Quick Notes', target: 'widget', visible: true, order: 3 },
  { id: 'w-weather', key: 'weather', label: 'Weather Card', target: 'widget', visible: true, order: 4 },
  { id: 'w-shortcuts', key: 'shortcuts', label: 'Quick Shortcuts', target: 'widget', visible: true, order: 5 },
  { id: 's-ip', key: 'ip_address', label: 'IP Address', target: 'service', visible: true, order: 6 },
  { id: 's-group', key: 'group_name', label: 'Category Group', target: 'service', visible: true, order: 7 },
  { id: 's-latency', key: 'latency', label: 'Probe Latency', target: 'service', visible: true, order: 8 },
];

interface CustomFieldsDrawerProps {
  open: boolean;
  onClose: () => void;
  csrfToken: string;
  canManageDefinitions: boolean;
}

export function CustomFieldsDrawer({ open, onClose, csrfToken, canManageDefinitions }: CustomFieldsDrawerProps) {
  const { customFields, setCustomFields } = useLauncherPrefs();
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newTarget, setNewTarget] = useState<'service' | 'device' | 'widget'>('service');
  const [formError, setFormError] = useState<string | null>(null);

  if (!open) return null;

  const fields = customFields.length > 0 ? customFields : DEFAULT_BUILT_IN_FIELDS;
  const q = search.trim().toLowerCase();
  const filtered = q
    ? fields.filter((f) => f.label.toLowerCase().includes(q) || f.key.toLowerCase().includes(q))
    : fields;

  const visibleFields = filtered.filter((f) => f.visible).sort((a, b) => a.order - b.order);
  const hiddenFields = filtered.filter((f) => !f.visible).sort((a, b) => a.order - b.order);

  function commit(next: CustomFieldDef[]) {
    setCustomFields(next);
    if (csrfToken) {
      void saveLauncherPreferences(csrfToken).catch(() => {});
    }
  }

  function toggleField(id: string) {
    commit(fields.map((f) => (f.id === id ? { ...f, visible: !f.visible } : f)));
  }

  function setAllVisible(visible: boolean) {
    commit(fields.map((f) => ({ ...f, visible })));
  }

  function moveField(id: string, dir: -1 | 1) {
    const sorted = [...fields].sort((a, b) => a.order - b.order);
    const idx = sorted.findIndex((f) => f.id === id);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
    [sorted[idx], sorted[swapIdx]] = [sorted[swapIdx], sorted[idx]];
    commit(sorted.map((f, i) => ({ ...f, order: i })));
  }

  function handleCreate(e: FormEvent) {
    e.preventDefault();
    const label = newLabel.trim();
    if (!label) return;
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'custom';
    if (fields.some((field) => field.key === key)) {
      setFormError('A field with this key already exists.');
      return;
    }
    const created: CustomFieldDef = {
      id: `custom-${Date.now().toString(36)}`,
      key,
      label,
      target: newTarget,
      visible: true,
      order: fields.length,
    };
    commit([...fields, created]);
    setNewLabel('');
    setShowCreate(false);
    setFormError(null);
  }

  function handleDelete(id: string) {
    commit(fields.filter((f) => f.id !== id));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Custom Fields"
      onClick={onClose}
    >
      <aside
        className="tactile-card animate-modal-pop flex h-full w-full max-w-sm flex-col border-l border-border bg-surface p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-accent" />
            <h2 className="text-base font-semibold text-text">Fields</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close fields drawer"
            className="rounded-lg p-1 text-muted hover:bg-surface-elevated hover:text-text cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative mt-3">
          <Search className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search fields..."
            aria-label="Search fields"
            className="w-full rounded-xl border border-border bg-bg pl-9 pr-3 py-2 text-xs text-text focus:outline-none focus:border-accent"
          />
        </div>

        <div className="mt-4 flex-1 overflow-y-auto space-y-5 pr-1">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono uppercase tracking-wider text-muted">
                Visible ({visibleFields.length})
              </span>
              <button
                type="button"
                onClick={() => setAllVisible(false)}
                className="text-accent hover:underline cursor-pointer"
              >
                Hide all
              </button>
            </div>
            <div className="space-y-1.5">
              {visibleFields.map((f, idx) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-elevated/60 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate font-medium text-text">{f.label}</span>
                    <Badge variant="neutral">{f.target}</Badge>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`Move ${f.label} up`}
                      onClick={() => moveField(f.id, -1)}
                      className="p-1 text-muted hover:text-text disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === visibleFields.length - 1}
                      aria-label={`Move ${f.label} down`}
                      onClick={() => moveField(f.id, 1)}
                      className="p-1 text-muted hover:text-text disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    {canManageDefinitions && f.id.startsWith('custom-') && (
                      <button
                        type="button"
                        aria-label={`Delete ${f.label}`}
                        onClick={() => handleDelete(f.id)}
                        className="p-1 text-muted hover:text-[var(--color-status-error-text)] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                    <input
                      type="checkbox"
                      aria-label={`Toggle ${f.label}`}
                      checked={f.visible}
                      onChange={() => toggleField(f.id)}
                      className="h-4 w-4 accent-[var(--color-accent)] cursor-pointer"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-border/60">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono uppercase tracking-wider text-muted">
                Hidden ({hiddenFields.length})
              </span>
              <button
                type="button"
                onClick={() => setAllVisible(true)}
                className="text-accent hover:underline cursor-pointer"
              >
                Unhide all
              </button>
            </div>
            <div className="space-y-1.5">
              {hiddenFields.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-bg/40 px-3 py-2 text-xs opacity-75"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate text-muted">{f.label}</span>
                    <Badge variant="neutral">{f.target}</Badge>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {canManageDefinitions && f.id.startsWith('custom-') && (
                      <button
                        type="button"
                        aria-label={`Delete ${f.label}`}
                        onClick={() => handleDelete(f.id)}
                        className="p-1 text-muted hover:text-[var(--color-status-error-text)] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                    <input
                      type="checkbox"
                      aria-label={`Toggle ${f.label}`}
                      checked={f.visible}
                      onChange={() => toggleField(f.id)}
                      className="h-4 w-4 accent-[var(--color-accent)] cursor-pointer"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-3 mt-3 border-t border-border">
          {showCreate && canManageDefinitions ? (
            <form onSubmit={handleCreate} className="space-y-2.5">
              <input
                type="text"
                required
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Field label (e.g. VLAN, Rack)"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-xs text-text"
              />
              {formError && (
                <p role="alert" className="text-xs text-[var(--color-status-error-text)]">{formError}</p>
              )}
              <div className="flex items-center gap-2">
                <select
                  value={newTarget}
                  onChange={(e) => setNewTarget(e.target.value as CustomFieldDef['target'])}
                  className="flex-1 rounded-xl border border-border bg-bg px-2.5 py-2 text-xs text-text"
                >
                  <option value="service">Service</option>
                  <option value="device">Device</option>
                  <option value="widget">Widget</option>
                </select>
                <Button type="button" variant="secondary" className="px-3 py-1.5 text-xs" onClick={() => { setShowCreate(false); setFormError(null); }}>
                  Cancel
                </Button>
                <Button type="submit" className="px-3 py-1.5 text-xs">
                  Add
                </Button>
              </div>
            </form>
          ) : canManageDefinitions ? (
            <>
              <p className="mb-2 text-xs text-muted">
                Field definitions are shared with every user. Visibility and order stay personal.
              </p>
              <Button type="button" className="w-full" onClick={() => { setShowCreate(true); setFormError(null); }}>
                <Plus className="h-4 w-4" />
                <span>Create Field</span>
              </Button>
            </>
          ) : (
            <p className="text-xs text-muted">Field definitions are managed by an owner or administrator. You can still change your personal field visibility.</p>
          )}
        </div>
      </aside>
    </div>
  );
}
