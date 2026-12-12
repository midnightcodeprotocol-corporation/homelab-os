import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  FileUp,
  FilterX,
  Network,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { TopologyViewer } from '../components/TopologyViewer';
import {
  createNetworkDevice,
  deleteNetworkDevice,
  fetchNetworkTopology,
  importNetworkYaml,
  patchNetworkDevice,
  type NetworkDevice,
} from '../services/api';
import type { UserProfile } from '../types/system';
import { useLauncherPrefs } from '../stores/viewMode';

type DiscoveredHost = {
  ip_address: string;
  services: Array<{ name: string; url: string; status: string; planned: boolean }>;
};

type SortKey = 'name' | 'type' | 'ip' | 'mac' | 'status';
type SortDirection = 'asc' | 'desc';
type StatusFilter = 'all' | 'online' | 'offline' | 'unknown';

function deviceStatus(device: NetworkDevice): Exclude<StatusFilter, 'all'> {
  if (device.online === true) return 'online';
  if (device.online === false) return 'offline';
  return 'unknown';
}

function compareDevices(a: NetworkDevice, b: NetworkDevice, key: SortKey): number {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  switch (key) {
    case 'type':
      return collator.compare(a.device_type, b.device_type) || collator.compare(a.name, b.name);
    case 'ip':
      return collator.compare(a.ip_address || '', b.ip_address || '') || collator.compare(a.name, b.name);
    case 'mac':
      return collator.compare(a.mac_address || '', b.mac_address || '') || collator.compare(a.name, b.name);
    case 'status':
      return collator.compare(deviceStatus(a), deviceStatus(b)) || collator.compare(a.name, b.name);
    case 'name':
    default:
      return collator.compare(a.name, b.name);
  }
}

function SortHeader({
  label,
  column,
  activeColumn,
  direction,
  onToggle,
}: {
  label: string;
  column: SortKey;
  activeColumn: SortKey;
  direction: SortDirection;
  onToggle: (key: SortKey) => void;
}) {
  const active = activeColumn === column;
  return (
    <button
      type="button"
      onClick={() => onToggle(column)}
      className="inline-flex items-center gap-1 cursor-pointer hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <span>{label}</span>
      {active
        ? (direction === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)
        : <ArrowUpDown className="h-3 w-3 opacity-50" />}
    </button>
  );
}

function collectDescendants(rootSlug: string, devices: NetworkDevice[]): Set<string> {
  const children = new Map<string, string[]>();
  for (const device of devices) {
    if (!device.parent_slug) continue;
    const siblings = children.get(device.parent_slug) ?? [];
    siblings.push(device.slug);
    children.set(device.parent_slug, siblings);
  }
  const result = new Set<string>();
  const queue = [...(children.get(rootSlug) ?? [])];
  while (queue.length > 0) {
    const slug = queue.shift() as string;
    if (result.has(slug)) continue;
    result.add(slug);
    queue.push(...(children.get(slug) ?? []));
  }
  return result;
}

export function NetworkPage({ user }: { user: UserProfile }) {
  const { topologyPrefs, effectivePerformancePrefs } = useLauncherPrefs();
  const [devices, setDevices] = useState<NetworkDevice[]>([]);
  const [discovered, setDiscovered] = useState<DiscoveredHost[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [yamlText, setYamlText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState('server');
  const [editIp, setEditIp] = useState('');
  const [editMac, setEditMac] = useState('');
  const [editParent, setEditParent] = useState('');
  const [editLinks, setEditLinks] = useState<string[]>([]);
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [ipAddress, setIpAddress] = useState('');
  const [macAddress, setMacAddress] = useState('');
  const [deviceType, setDeviceType] = useState('server');
  const [parentSlug, setParentSlug] = useState('');
  const [linksText, setLinksText] = useState('');
  const [probePort, setProbePort] = useState('');
  const [notes, setNotes] = useState('');

  const canManage = user.role === 'owner' || user.role === 'admin';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchNetworkTopology();
      setDevices(res.devices);
      setDiscovered(res.discovered_hosts);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load network topology');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchNetworkTopology()
      .then((res) => {
        if (!active) return;
        setDevices(res.devices);
        setDiscovered(res.discovered_hosts);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load network topology');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setError(null);
    try {
      await createNetworkDevice(
        {
          slug: slug.trim(),
          name: name.trim(),
          ip_address: ipAddress.trim(),
          mac_address: macAddress.trim(),
          device_type: deviceType,
          parent_slug: parentSlug.trim(),
          links: linksText.split(',').map((link) => link.trim()).filter(Boolean),
          probe_port: probePort ? Number(probePort) : null,
          is_gateway: deviceType === 'router',
          notes: notes.trim(),
        },
        user.csrf_token,
      );
      setShowAdd(false);
      setSlug('');
      setName('');
      setIpAddress('');
      setMacAddress('');
      setParentSlug('');
      setLinksText('');
      setNotes('');
      setNotice('Network device added.');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add device');
    }
  }

  async function handleImport(e: FormEvent) {
    e.preventDefault();
    if (!canManage || !yamlText.trim()) return;
    setError(null);
    try {
      const res = await importNetworkYaml(yamlText, user.csrf_token);
      setNotice(`Imported ${res.imported} network device(s).`);
      setShowImport(false);
      setYamlText('');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Import failed');
    }
  }

  async function handleDelete(dev: NetworkDevice) {
    if (!canManage || !window.confirm(`Delete device "${dev.name}"?`)) return;
    try {
      await deleteNetworkDevice(dev.id, user.csrf_token);
      setDevices((prev) => prev.filter((d) => d.id !== dev.id));
      if (editingId === dev.id) cancelEdit();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  function startEdit(dev: NetworkDevice) {
    setEditingId(dev.id);
    setEditName(dev.name);
    setEditType(dev.device_type);
    setEditIp(dev.ip_address);
    setEditMac(dev.mac_address);
    setEditParent(dev.parent_slug ?? '');
    setEditLinks(dev.links ?? []);
    setEditNotes(dev.notes ?? '');
    setShowAdd(false);
    setShowImport(false);
    setError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditName('');
    setEditIp('');
    setEditMac('');
    setEditParent('');
    setEditLinks([]);
    setEditNotes('');
  }

  async function saveEdit(dev: NetworkDevice) {
    if (!canManage || savingEdit) return;
    setSavingEdit(true);
    setError(null);
    try {
      const updated = await patchNetworkDevice(
        dev.id,
        {
          name: editName.trim(),
          device_type: editType,
          ip_address: editIp.trim(),
          mac_address: editMac.trim(),
          parent_slug: editParent,
          links: editLinks,
          notes: editNotes.trim(),
        },
        user.csrf_token,
      );
      setDevices((current) => current.map((item) => item.id === dev.id ? { ...item, ...updated } : item));
      setNotice(`Updated "${updated.name}".`);
      cancelEdit();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update device');
    } finally {
      setSavingEdit(false);
    }
  }

  const editingDevice = devices.find((d) => d.id === editingId) ?? null;
  const descendantSlugs = editingDevice ? collectDescendants(editingDevice.slug, devices) : new Set<string>();
  const parentOptions = devices.filter(
    (d) => d.slug !== editingDevice?.slug && !descendantSlugs.has(d.slug),
  );
  const linkOptions = devices.filter((d) => d.slug !== editingDevice?.slug);
  const parentNames = useMemo(() => new Map(devices.map((d) => [d.slug, d.name])), [devices]);
  const linkNames = useMemo(() => new Map(devices.map((d) => [d.slug, d.name])), [devices]);

  const childrenMap = devices.reduce<Record<string, NetworkDevice[]>>((acc, d) => {
    const key = d.parent_slug || '__root__';
    (acc[key] ??= []).push(d);
    return acc;
  }, {});

  const typeOptions = [...new Set(devices.map((device) => device.device_type))].sort();
  const filtersActive = search.trim() !== '' || typeFilter !== 'all' || statusFilter !== 'all';

  const filteredDevices = useMemo(() => {
    const query = search.trim().toLowerCase();
    const copy = devices.filter((device) => {
      if (typeFilter !== 'all' && device.device_type !== typeFilter) return false;
      if (statusFilter !== 'all' && deviceStatus(device) !== statusFilter) return false;
      if (!query) return true;
      const parentName = parentNames.get(device.parent_slug) ?? '';
      const linkNamesText = (device.links ?? []).map((slug) => linkNames.get(slug) ?? slug).join(' ');
      return [device.name, device.slug, device.ip_address, device.mac_address, device.device_type, parentName, linkNamesText, device.notes]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
    copy.sort((a, b) => (sortDirection === 'asc' ? 1 : -1) * compareDevices(a, b, sortKey));
    return copy;
  }, [devices, search, typeFilter, statusFilter, sortKey, sortDirection, parentNames, linkNames]);

  const filteredDiscovered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (typeFilter !== 'all' && typeFilter !== 'service') return [];
    if (statusFilter === 'online' || statusFilter === 'offline') return [];
    return discovered.filter((host) => {
      if (!query) return true;
      return [host.ip_address, ...host.services.map((service) => service.name)]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [discovered, search, typeFilter, statusFilter]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDirection((direction) => (direction === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
  }

  function renderTree(parentKey: string, depth = 0) {
    const nodes = childrenMap[parentKey] ?? [];
    if (nodes.length === 0) return null;
    return (
      <div className={depth > 0 ? 'ml-5 pl-4 border-l border-border space-y-2' : 'space-y-2'}>
        {nodes.map((n) => (
            <div key={n.slug} className="space-y-2">
            <div className="tactile-card rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                    n.online === true
                      ? 'bg-[var(--color-status-online)]'
                      : n.online === false
                        ? 'bg-[var(--color-status-critical)]'
                        : 'bg-subtle'
                  }`}
                />
                <span className="font-medium text-sm text-text truncate">{n.name}</span>
                <Badge variant="neutral">{n.device_type}</Badge>
                {n.ip_address && (
                  <span className="text-xs font-telemetry text-muted">{n.ip_address}</span>
                )}
              </div>
              {n.services.length > 0 && (
                <span className="text-xs font-telemetry text-muted">{n.services.length} service(s)</span>
              )}
              {canManage && (
                <button
                  type="button"
                  onClick={() => startEdit(n)}
                  aria-label={`Edit device ${n.name}`}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted hover:text-accent hover:bg-surface-elevated cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Edit</span>
                </button>
              )}
            </div>
            {renderTree(n.slug, depth + 1)}
          </div>
        ))}
      </div>
    );
  }

  const onlineCount = devices.filter((d) => d.online === true).length;

  return (
    <div className="space-y-6">
      <section className="tactile-card pro-grid-surface animate-bento-rise relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Badge variant="accent">Topology</Badge>
              <span className="text-xs font-telemetry text-muted">
                {onlineCount}/{devices.length} devices online
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-text">Network &amp; Topology</h1>
            <p className="text-sm text-muted mt-1">
              Device hierarchy, IP/MAC inventory, and discovered service endpoints.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
            {canManage && (
              <>
                <Button variant="secondary" onClick={() => { setShowImport((v) => !v); setShowAdd(false); }}>
                  <FileUp className="h-4 w-4" />
                  <span>Import YAML</span>
                </Button>
                <Button onClick={() => { setShowAdd((v) => !v); setShowImport(false); }}>
                  <Plus className="h-4 w-4" />
                  <span>Add Device</span>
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
        <Card title="Import Legacy network.yaml">
          <form onSubmit={handleImport} className="space-y-3">
            <textarea
              rows={7}
              required
              value={yamlText}
              onChange={(e) => setYamlText(e.target.value)}
              placeholder="- id: mikrotik&#10;  name: MikroTik RB750GL&#10;  ip: 192.168.1.1&#10;  type: router"
              className="w-full rounded-xl border border-border bg-bg p-3 text-xs font-mono"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowImport(false)}>
                Cancel
              </Button>
              <Button type="submit">Import</Button>
            </div>
          </form>
        </Card>
      )}

      {showAdd && canManage && (
        <Card title="Add Network Device">
          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Slug ID</span>
              <input
                type="text"
                required
                pattern="^[a-z0-9-]+$"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="mikrotik"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Display Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">IP Address</span>
              <input
                type="text"
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder="192.168.1.1"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">MAC Address</span>
              <input
                type="text"
                value={macAddress}
                onChange={(e) => setMacAddress(e.target.value)}
                placeholder="AA:BB:CC:DD:EE:FF"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Type</span>
              <select
                value={deviceType}
                onChange={(e) => setDeviceType(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              >
                <option value="router">Router / Gateway</option>
                <option value="switch">Switch</option>
                <option value="wifi">Access Point</option>
                <option value="server">Server / Hypervisor</option>
                <option value="vm">VM</option>
                <option value="ct">LXC Container</option>
                <option value="cloud">Internet / Cloud</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Parent Slug</span>
              <input
                type="text"
                value={parentSlug}
                onChange={(e) => setParentSlug(e.target.value)}
                placeholder="mikrotik"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Additional Links</span>
              <input
                type="text"
                value={linksText}
                onChange={(e) => setLinksText(e.target.value)}
                placeholder="switch-core, nas (comma-separated slugs)"
                aria-describedby="network-links-help"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
              <span id="network-links-help" className="block text-xs text-muted">Optional links to existing device slugs; parent remains the primary hierarchy.</span>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">TCP Probe Port (optional)</span>
              <input
                type="number"
                value={probePort}
                onChange={(e) => setProbePort(e.target.value)}
                placeholder="8006"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Notes</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Device</Button>
            </div>
          </form>
        </Card>
      )}

      {editingDevice && canManage && (
        <Card
          title={`Edit Device: ${editingDevice.name}`}
          subtitle="Update identity, inventory, and topology connections"
        >
          <form
            onSubmit={(e) => { e.preventDefault(); void saveEdit(editingDevice); }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Display Name</span>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Type</span>
              <select
                value={editType}
                onChange={(e) => setEditType(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              >
                <option value="router">Router / Gateway</option>
                <option value="switch">Switch</option>
                <option value="wifi">Access Point</option>
                <option value="server">Server / Hypervisor</option>
                <option value="vm">VM</option>
                <option value="ct">LXC Container</option>
                <option value="cloud">Internet / Cloud</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">IP Address</span>
              <input
                type="text"
                value={editIp}
                onChange={(e) => setEditIp(e.target.value)}
                placeholder="192.168.1.1"
                inputMode="decimal"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">MAC Address</span>
              <input
                type="text"
                value={editMac}
                onChange={(e) => setEditMac(e.target.value)}
                placeholder="AA:BB:CC:DD:EE:FF"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Parent Device (primary link)</span>
              <select
                value={editParent}
                onChange={(e) => setEditParent(e.target.value)}
                aria-describedby="edit-parent-help"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              >
                <option value="">— No parent (root) —</option>
                {parentOptions.map((option) => (
                  <option key={option.slug} value={option.slug}>
                    {option.name} ({option.slug})
                  </option>
                ))}
              </select>
              <span id="edit-parent-help" className="block text-xs text-muted">
                Child devices are excluded to prevent hierarchy cycles.
              </span>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Notes</span>
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <fieldset className="sm:col-span-2 space-y-2">
              <legend className="text-xs font-medium text-muted">Additional Links</legend>
              {linkOptions.length === 0 ? (
                <p className="text-xs text-muted">Add another device to create connections.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {linkOptions.map((option) => {
                    const checked = editLinks.includes(option.slug);
                    return (
                      <label
                        key={option.slug}
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'border-accent bg-accent/10 text-text'
                            : 'border-border bg-bg text-muted hover:text-text'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setEditLinks((current) => (
                            e.target.checked
                              ? [...current, option.slug]
                              : current.filter((slug) => slug !== option.slug)
                          ))}
                          className="h-3.5 w-3.5 accent-[var(--color-accent)]"
                        />
                        <span>{option.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
              <span className="block text-xs text-muted">
                Extra links draw secondary connectors; the parent stays the primary hierarchy.
              </span>
            </fieldset>
            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={cancelEdit}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingEdit}>
                {savingEdit ? 'Saving…' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {!loading && devices.length === 0 && discovered.length === 0 ? (
        <EmptyState
          icon={<Network className="h-8 w-8" />}
          title="No network devices configured"
          description="Add devices manually or import your network.yaml topology."
        />
      ) : (
        <>
          {devices.length > 0 && (
            <Card title="Topology Viewer" subtitle="Parent hierarchy with optional secondary links">
              <TopologyViewer
                devices={devices}
                prefs={topologyPrefs}
                motionEnabled={!effectivePerformancePrefs.lowPerformance && !effectivePerformancePrefs.disablePulse && !effectivePerformancePrefs.disableTransitions}
                onSelectDevice={canManage ? (slug) => {
                  const target = devices.find((device) => device.slug === slug);
                  if (target) startEdit(target);
                } : undefined}
              />
            <details className="mt-4">
              <summary className="cursor-pointer text-xs font-medium text-muted focus-visible:outline-2 focus-visible:outline-offset-2">Show accessible hierarchy list</summary>
              <div className="mt-3">{renderTree('__root__')}</div>
              {devices.some((device) => (device.links ?? []).length > 0) && (
                <div className="mt-4 space-y-2 border-t border-border pt-3">
                  <h3 className="text-xs font-semibold text-text">Additional configured links</h3>
                  {devices.flatMap((device) => (device.links ?? []).map((slug) => (
                    <p key={`${device.slug}-${slug}`} className="text-xs text-muted">
                      {device.name} ↔ {devices.find((candidate) => candidate.slug === slug)?.name ?? slug}
                    </p>
                  )))}
                </div>
              )}
            </details>
            </Card>
          )}

          <Card
            title="IP &amp; MAC Inventory"
            subtitle={`${filteredDevices.length} of ${devices.length} configured devices${filteredDiscovered.length > 0 ? ` · ${filteredDiscovered.length} discovered host(s)` : ''}`}
          >
            <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-center">
              <label className="relative block">
                <span className="sr-only">Search network inventory</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name, IP, MAC, notes…"
                  className="w-full rounded-xl border border-border bg-bg py-2 pl-9 pr-3 text-sm text-text"
                />
              </label>
              <label className="block">
                <span className="sr-only">Filter by device type</span>
                <select
                  value={typeFilter}
                  onChange={(event) => setTypeFilter(event.target.value)}
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text sm:w-auto"
                >
                  <option value="all">All types</option>
                  {typeOptions.map((type) => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                  {discovered.length > 0 && <option value="service">discovered service</option>}
                </select>
              </label>
              <label className="block">
                <span className="sr-only">Filter by reachability</span>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text sm:w-auto"
                >
                  <option value="all">All statuses</option>
                  <option value="online">Online</option>
                  <option value="offline">Offline</option>
                  <option value="unknown">Unknown</option>
                </select>
              </label>
              <Button
                variant="secondary"
                onClick={() => { setSearch(''); setTypeFilter('all'); setStatusFilter('all'); }}
                disabled={!filtersActive}
                className="px-3 py-2 text-xs"
              >
                <FilterX className="h-3.5 w-3.5" />
                <span>Clear</span>
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-muted border-b border-border">
                  <tr>
                    <th className="py-2 pr-4" aria-sort={sortKey === 'name' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <SortHeader label="Name" column="name" activeColumn={sortKey} direction={sortDirection} onToggle={toggleSort} />
                    </th>
                    <th className="py-2 pr-4" aria-sort={sortKey === 'type' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <SortHeader label="Type" column="type" activeColumn={sortKey} direction={sortDirection} onToggle={toggleSort} />
                    </th>
                    <th className="py-2 pr-4" aria-sort={sortKey === 'ip' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <SortHeader label="IP Address" column="ip" activeColumn={sortKey} direction={sortDirection} onToggle={toggleSort} />
                    </th>
                    <th className="py-2 pr-4" aria-sort={sortKey === 'mac' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <SortHeader label="MAC" column="mac" activeColumn={sortKey} direction={sortDirection} onToggle={toggleSort} />
                    </th>
                    <th className="py-2 pr-4">Topology</th>
                    <th className="py-2 pr-4" aria-sort={sortKey === 'status' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <SortHeader label="Status" column="status" activeColumn={sortKey} direction={sortDirection} onToggle={toggleSort} />
                    </th>
                    <th className="py-2 pr-4">Notes</th>
                    {canManage && <th className="py-2 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredDevices.map((d) => (
                    <tr key={d.id} className={editingId === d.id ? 'bg-surface-elevated/40' : undefined}>
                      <td className="py-2.5 pr-4 font-medium">{d.name}</td>
                      <td className="py-2.5 pr-4 text-xs uppercase text-muted">{d.device_type}</td>
                      <td className="py-2.5 pr-4 font-mono text-xs">{d.ip_address || '—'}</td>
                      <td className="py-2.5 pr-4 font-mono text-xs">{d.mac_address || '—'}</td>
                      <td className="py-2.5 pr-4 text-xs text-muted">
                        {d.parent_slug ? (
                          <span>Parent: {parentNames.get(d.parent_slug) ?? d.parent_slug}</span>
                        ) : (
                          <span>Root</span>
                        )}
                        {(d.links ?? []).length > 0 && (
                          <span className="block">
                            +{d.links.length} link{d.links.length === 1 ? '' : 's'}: {d.links.map((slug) => linkNames.get(slug) ?? slug).join(', ')}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant={d.online === true ? 'ok' : d.online === false ? 'error' : 'neutral'}>
                          {d.online === true ? 'Online' : d.online === false ? 'Offline' : 'Unknown'}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted">{d.notes}</td>
                      {canManage && (
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => (editingId === d.id ? cancelEdit() : startEdit(d))}
                              aria-label={`Edit device ${d.name}`}
                              aria-expanded={editingId === d.id}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-muted hover:text-accent hover:bg-surface-elevated cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                            >
                              {editingId === d.id ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                              <span className="hidden md:inline">{editingId === d.id ? 'Cancel' : 'Edit'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(d)}
                              aria-label={`Delete ${d.name}`}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-muted hover:text-[var(--color-status-error-text)] hover:bg-surface-elevated cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span className="hidden md:inline">Delete</span>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                  {filteredDiscovered.map((dh) => (
                    <tr key={dh.ip_address}>
                      <td className="py-2.5 pr-4 text-muted">Discovered Host</td>
                      <td className="py-2.5 pr-4 text-xs uppercase text-muted">service</td>
                      <td className="py-2.5 pr-4 font-mono text-xs">{dh.ip_address}</td>
                      <td className="py-2.5 pr-4 font-mono text-xs">—</td>
                      <td className="py-2.5 pr-4 text-xs text-muted">—</td>
                      <td className="py-2.5 pr-4"><Badge variant="neutral">Unknown</Badge></td>
                      <td className="py-2.5 pr-4 text-xs text-muted">
                        {dh.services.map((s) => s.name).join(', ')}
                      </td>
                      {canManage && <td />}
                    </tr>
                  ))}
                  {filteredDevices.length === 0 && filteredDiscovered.length === 0 && (
                    <tr>
                      <td colSpan={canManage ? 8 : 7} className="py-6 text-center text-sm text-muted">
                        No devices match the current filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
