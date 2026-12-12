import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ExternalLink,
  FileUp,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Server,
  Star,
  Trash2,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { MachineBadge } from '../components/MachineBadge';
import { RadialGauge } from '../components/ui/RadialGauge';
import {
  isMachineKind,
  MACHINES,
  resolveMachine,
  withMachine,
  type MachineKind,
} from '../utils/machine';
import {
  createService,
  deleteService,
  fetchServices,
  importServicesYaml,
  patchService,
  probeServices,
  toggleServiceFavorite,
} from '../services/api';
import type { ServiceItem, ServicePayload, UserProfile } from '../types/system';

interface ServicesPageProps {
  user: UserProfile;
}

const EMPTY_FORM: ServicePayload = {
  name: '',
  description: '',
  url: 'http://',
  ip_address: '',
  group_name: 'General',
  tags: [],
  is_favorite: false,
  is_planned: false,
  probe_kind: 'http',
  probe_target: '',
  verify_ssl: true,
  icon: '',
  metadata: {},
};

export function ServicesPage({ user }: ServicesPageProps) {
  const [items, setItems] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [probing, setProbing] = useState(false);
  const [search, setSearch] = useState('');
  const [activeGroup, setActiveGroup] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [plannedOnly, setPlannedOnly] = useState(false);
  const [machineFilter, setMachineFilter] = useState<MachineKind | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'up' | 'down' | 'unknown'>('all');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ServicePayload>(EMPTY_FORM);
  const [tagsText, setTagsText] = useState('');

  const [showImport, setShowImport] = useState(false);
  const [yamlText, setYamlText] = useState('');

  const canManage = user.role === 'owner' || user.role === 'admin';
  const canOperate = canManage || user.role === 'operator';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchServices();
      setItems(data);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load services');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchServices()
      .then((data) => {
        if (!active) return;
        setItems(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load services');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const groups = Array.from(new Set(items.map((i) => i.group_name))).sort();

  const filtered = items.filter((item) => {
    if (activeGroup && item.group_name !== activeGroup) return false;
    if (favOnly && !item.is_favorite) return false;
    if (plannedOnly && !item.is_planned) return false;
    if (machineFilter !== 'all' && resolveMachine(item).value !== machineFilter) return false;
    if (statusFilter !== 'all' && item.last_status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const machine = resolveMachine(item);
      const match =
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.ip_address.toLowerCase().includes(q) ||
        machine.label.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q));
      if (!match) return false;
    }
    return true;
  });

  const machineCounts = items.reduce<Record<string, number>>((acc, item) => {
    const key = resolveMachine(item).value;
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  const grouped = filtered.reduce<Record<string, ServiceItem[]>>((acc, item) => {
    (acc[item.group_name] ??= []).push(item);
    return acc;
  }, {});

  function openNewForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setTagsText('');
    setShowForm(true);
    setShowImport(false);
  }

  function openEditForm(item: ServiceItem) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      description: item.description,
      url: item.url,
      ip_address: item.ip_address,
      group_name: item.group_name,
      tags: item.tags,
      is_favorite: item.is_favorite,
      is_planned: item.is_planned,
      probe_kind: (item.probe_kind as 'none' | 'http' | 'tcp') || 'http',
      probe_target: item.probe_target,
      verify_ssl: item.verify_ssl,
      icon: item.icon,
      metadata: item.metadata,
    });
    setTagsText(item.tags.join(', '));
    setShowForm(true);
    setShowImport(false);
  }

  async function handleSaveService(e: FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setError(null);
    setNotice(null);
    const machineValue = form.metadata?.machine;
    const payload: ServicePayload = {
      ...form,
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      metadata: withMachine(form.metadata, isMachineKind(machineValue) ? machineValue : 'unknown'),
    };
    try {
      if (editingId !== null) {
        await patchService(editingId, payload, user.csrf_token);
        setNotice(`Updated "${payload.name}".`);
      } else {
        await createService(payload, user.csrf_token);
        setNotice(`Added "${payload.name}".`);
      }
      setShowForm(false);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save service');
    }
  }

  async function handleDelete(item: ServiceItem) {
    if (!canManage || !window.confirm(`Delete service "${item.name}"?`)) return;
    try {
      await deleteService(item.id, user.csrf_token);
      setItems((prev) => prev.filter((x) => x.id !== item.id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete service');
    }
  }

  async function handleToggleFav(item: ServiceItem) {
    if (!canOperate) return;
    try {
      const updated = await toggleServiceFavorite(item.id, user.csrf_token);
      setItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update favorite');
    }
  }

  async function handleProbeAll() {
    if (!canOperate) return;
    setProbing(true);
    setError(null);
    try {
      const updated = await probeServices(user.csrf_token);
      const map = new Map(updated.map((u) => [u.id, u]));
      setItems((prev) => prev.map((x) => map.get(x.id) ?? x));
      setNotice(`Checked availability for ${updated.length} service(s).`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Probe failed');
    } finally {
      setProbing(false);
    }
  }

  async function handleImportYaml(e: FormEvent) {
    e.preventDefault();
    if (!canManage || !yamlText.trim()) return;
    setError(null);
    setNotice(null);
    try {
      const res = await importServicesYaml(yamlText, user.csrf_token);
      setNotice(`Imported ${res.imported} services (${res.skipped} skipped) across ${res.groups.length} groups.`);
      setShowImport(false);
      setYamlText('');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'YAML import failed');
    }
  }

  const activeServices = items.filter((i) => !i.is_planned);
  const upServices = activeServices.filter((i) => i.last_status === 'up').length;
  const upPct = activeServices.length > 0 ? (upServices / activeServices.length) * 100 : null;

  return (
    <div className="space-y-6">
      <section className="tactile-card pro-grid-surface animate-bento-rise relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Badge variant="accent">Catalog</Badge>
              <span className="text-xs font-telemetry text-muted">
                {upServices}/{activeServices.length} up · {items.length} total
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-text">Service Catalog</h1>
            <p className="text-sm text-muted mt-1">
              Centralized directory and availability status for your homelab services.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {activeServices.length > 0 && <RadialGauge value={upPct} label="Healthy" size={64} />}
            {canOperate && (
              <Button variant="secondary" onClick={handleProbeAll} disabled={probing || items.length === 0}>
                <RefreshCw className={`h-4 w-4 ${probing ? 'animate-spin' : ''}`} />
                <span>{probing ? 'Checking...' : 'Check Status'}</span>
              </Button>
            )}
            {canManage && (
              <>
                <Button variant="secondary" onClick={() => { setShowImport((v) => !v); setShowForm(false); }}>
                  <FileUp className="h-4 w-4" />
                  <span>Import YAML</span>
                </Button>
                <Button onClick={openNewForm}>
                  <Plus className="h-4 w-4" />
                  <span>Add Service</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </section>

      {notice && (
        <div className="status-banner-ok rounded-xl p-3.5 text-sm" role="status" aria-live="polite">
          {notice}
        </div>
      )}
      {error && (
        <div className="status-banner-error rounded-xl p-3.5 text-sm" role="alert" aria-live="polite">
          {error}
        </div>
      )}

      {showImport && canManage && (
        <Card title="Import Legacy services.yaml" subtitle="Paste Homepage or legacy Homelab OS services.yaml content">
          <form onSubmit={handleImportYaml} className="space-y-3">
            <textarea
              rows={8}
              required
              value={yamlText}
              onChange={(e) => setYamlText(e.target.value)}
              placeholder="- Infrastructure:&#10;  - Proxmox:&#10;      href: https://192.168.1.10:8006/&#10;      description: Hypervisor"
              className="w-full rounded-xl border border-border bg-bg p-3 text-xs font-mono focus:outline-none focus:border-accent"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowImport(false)}>
                Cancel
              </Button>
              <Button type="submit">Import Services</Button>
            </div>
          </form>
        </Card>
      )}

      {showForm && canManage && (
        <Card title={editingId !== null ? 'Edit Service' : 'Add Service'}>
          <form onSubmit={handleSaveService} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Name</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Group / Category</span>
              <input
                type="text"
                required
                value={form.group_name}
                onChange={(e) => setForm({ ...form, group_name: e.target.value })}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-muted">URL</span>
              <input
                type="url"
                required
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Icon</span>
              <input
                type="text"
                value={form.icon ?? ''}
                onChange={(e) => setForm({ ...form, icon: e.target.value })}
                placeholder="proxmox, jellyfin, or image URL"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Probe Target</span>
              <input
                type="text"
                value={form.probe_target ?? ''}
                onChange={(e) => setForm({ ...form, probe_target: e.target.value })}
                placeholder="Optional URL or host:port"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-muted">Description</span>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="What this service is for, e.g. 'DNS sinkhole &amp; ad blocker'"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Runs on machine</span>
              <select
                value={form.metadata?.machine ?? ''}
                onChange={(e) => setForm({ ...form, metadata: withMachine(form.metadata, e.target.value as MachineKind) })}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              >
                <option value="">Unassigned (auto-detect from IP)</option>
                {MACHINES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label} — {m.detail}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Tags (comma-separated)</span>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="dns, core"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Availability Probe</span>
              <select
                value={form.probe_kind}
                onChange={(e) =>
                  setForm({ ...form, probe_kind: e.target.value as 'none' | 'http' | 'tcp' })
                }
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              >
                <option value="http">HTTP(S)</option>
                <option value="tcp">TCP Port</option>
                <option value="none">Disabled</option>
              </select>
            </label>
            <div className="sm:col-span-2 flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.verify_ssl}
                  onChange={(e) => setForm({ ...form, verify_ssl: e.target.checked })}
                />
                <span>Verify TLS Certificate</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_planned}
                  onChange={(e) => setForm({ ...form, is_planned: e.target.checked })}
                />
                <span>Planned (exclude from probes)</span>
              </label>
            </div>
            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button type="submit">{editingId !== null ? 'Save Changes' : 'Create Service'}</Button>
            </div>
          </form>
        </Card>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter services by name, IP, URL, or tag..."
            className="w-full rounded-xl border border-border bg-surface pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-accent"
          />
        </div>
        <button
          type="button"
          onClick={() => setFavOnly((v) => !v)}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm cursor-pointer ${
            favOnly
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-border bg-surface text-muted'
          }`}
        >
          <Star className="h-4 w-4" />
          <span>Favorites</span>
        </button>
        <button
          type="button"
          onClick={() => setPlannedOnly((v) => !v)}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm cursor-pointer ${
            plannedOnly ? 'border-accent bg-accent/15 text-accent' : 'border-border bg-surface text-muted'
          }`}
        >
          <span className="h-2 w-2 rounded-full bg-slate-400" />
          <span>Planned</span>
        </button>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          aria-label="Filter service status"
          className="rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-muted"
        >
          <option value="all">All statuses</option>
          <option value="up">Online</option>
          <option value="down">Down</option>
          <option value="unknown">Unknown</option>
        </select>
        <select
          value={machineFilter}
          onChange={(e) => setMachineFilter(e.target.value as MachineKind | 'all')}
          aria-label="Filter by machine"
          className="rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-muted"
        >
          <option value="all">All machines ({items.length})</option>
          {MACHINES.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label} ({machineCounts[m.value] ?? 0})
            </option>
          ))}
          <option value="unknown">Unassigned ({machineCounts.unknown ?? 0})</option>
        </select>
      </div>

      {groups.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveGroup('')}
            className={`rounded-full px-3 py-1 text-xs border cursor-pointer ${
              activeGroup === ''
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-border bg-surface text-muted'
            }`}
          >
            All ({items.length})
          </button>
          {groups.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setActiveGroup(activeGroup === g ? '' : g)}
              className={`rounded-full px-3 py-1 text-xs border cursor-pointer ${
                activeGroup === g
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-border bg-surface text-muted'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="text-sm text-muted">Loading service catalog...</div>
      ) : Object.keys(grouped).length === 0 ? (
        <EmptyState
          icon={<Server className="h-8 w-8" />}
          title="No services found"
          description="Add a service manually or import your existing services.yaml configuration."
        />
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([groupName, groupItems]) => (
            <div key={groupName} className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
                {groupName}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {groupItems.map((svc) => (
                  <div
                    key={svc.id}
                    className="tactile-card tactile-card-interactive rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                                svc.is_planned
                                  ? 'bg-subtle'
                                  : svc.last_status === 'up'
                                    ? 'bg-[var(--color-status-online)]'
                                    : svc.last_status === 'down'
                                      ? 'bg-[var(--color-status-critical)]'
                                      : 'bg-[var(--color-status-warning)]'
                              }`}
                            />
                            <h3 className="font-semibold text-sm text-text truncate">{svc.name}</h3>
                          </div>
                          <p className="text-xs text-muted mt-0.5 line-clamp-2">
                            {svc.description || svc.url}
                          </p>
                        </div>

                        {canOperate && (
                          <button
                            type="button"
                            onClick={() => handleToggleFav(svc)}
                            aria-label="Toggle favorite"
                            className={`p-1 rounded-lg cursor-pointer ${
                              svc.is_favorite ? 'text-amber-400' : 'text-muted hover:text-text'
                            }`}
                          >
                            <Star
                              className="h-4 w-4"
                              fill={svc.is_favorite ? 'currentColor' : 'none'}
                            />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <MachineBadge metadata={svc.metadata} ipAddress={svc.ip_address} />
                        {svc.ip_address && (
                          <span className="text-[11px] font-mono text-muted bg-surface-elevated px-2 py-0.5 rounded">
                            {svc.ip_address}
                          </span>
                        )}
                        {svc.is_planned && <Badge variant="neutral">Planned</Badge>}
                        {svc.last_latency_ms !== null && svc.last_status === 'up' && (
                          <Badge variant="ok">{svc.last_latency_ms} ms</Badge>
                        )}
                        {svc.last_status === 'down' && <Badge variant="error">Down</Badge>}
                        {svc.tags.map((t) => (
                          <Badge key={t} variant="neutral">
                            {t}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-border/60">
                      <a
                        href={svc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                      >
                        <span>Open</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      {canManage && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditForm(svc)}
                            aria-label={`Edit ${svc.name}`}
                            className="p-1.5 rounded-lg text-muted hover:text-text hover:bg-surface-elevated cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(svc)}
                            aria-label={`Delete ${svc.name}`}
                            className="p-1.5 rounded-lg text-muted hover:text-[var(--color-status-error-text)] hover:bg-surface-elevated cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
