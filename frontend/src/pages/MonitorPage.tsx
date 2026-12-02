import { useEffect, useState, type FormEvent } from 'react';
import { Activity, AlertTriangle, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import {
  collectMetricsNow,
  createMonitorHost,
  deleteMonitorHost,
  fetchHostHistory,
  fetchIntegrations,
  fetchMonitorHosts,
  type MetricSample,
  type MonitorHost,
} from '../services/api';
import type { IntegrationConfig, UserProfile } from '../types/system';

function Sparkline({
  values,
  color = 'var(--color-accent)',
  max = 100,
}: {
  values: Array<number | null>;
  color?: string;
  max?: number;
}) {
  const valid = values.filter((v): v is number => v !== null && !Number.isNaN(v));
  if (valid.length < 2) {
    return <div className="h-14 flex items-center text-xs text-muted">Collecting history...</div>;
  }
  const w = 240;
  const h = 56;
  const top = Math.max(max, ...valid, 1);
  const pts = valid
    .map((v, i) => {
      const x = (i / (valid.length - 1)) * w;
      const y = h - (v / top) * (h - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-14 overflow-visible">
      <polyline fill="none" stroke={color} strokeWidth="2" points={pts} />
    </svg>
  );
}

function fmtPct(v: number | null | undefined): string {
  return v === null || v === undefined ? '—' : `${v.toFixed(1)}%`;
}

function fmtUptime(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return '—';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  return d > 0 ? `${d}d ${h}h` : `${h}h ${Math.floor((sec % 3600) / 60)}m`;
}

export function MonitorPage({ user }: { user: UserProfile }) {
  const [hosts, setHosts] = useState<MonitorHost[]>([]);
  const [historyMap, setHistoryMap] = useState<Record<number, MetricSample[]>>({});
  const [integrations, setIntegrations] = useState<IntegrationConfig[]>([]);
  const [rangeSec, setRangeSec] = useState(3600);
  const [wsLive, setWsLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [sourceType, setSourceType] = useState<'local' | 'proxmox' | 'prometheus'>('local');
  const [hostAddress, setHostAddress] = useState('');
  const [integrationId, setIntegrationId] = useState<number | null>(null);
  const [nodeName, setNodeName] = useState('pve');
  const [promInstance, setPromInstance] = useState('');

  const canManage = user.role === 'owner' || user.role === 'admin';
  const canOperate = canManage || user.role === 'operator';

  async function loadAll() {
    setLoading(true);
    try {
      const [hList, ints] = await Promise.all([fetchMonitorHosts(), fetchIntegrations()]);
      setHosts(hList);
      setIntegrations(ints);
      const histEntries = await Promise.all(
        hList.map(async (h) => [h.id, await fetchHostHistory(h.id, rangeSec)] as const),
      );
      setHistoryMap(Object.fromEntries(histEntries));
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load monitoring data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [rangeSec]);

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/api/v1/ws/monitor`);
    ws.onopen = () => setWsLive(true);
    ws.onclose = () => setWsLive(false);
    ws.onerror = () => setWsLive(false);
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'snapshot' && Array.isArray(msg.hosts)) {
          setHosts(msg.hosts);
        }
      } catch {
        // Ignore malformed WS frames
      }
    };
    return () => ws.close();
  }, []);

  async function handleAddHost(e: FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setError(null);
    try {
      await createMonitorHost(
        {
          name: name.trim(),
          source_type: sourceType,
          host_address: hostAddress.trim(),
          integration_id: integrationId,
          node_name: nodeName.trim() || 'pve',
          prom_instance: promInstance.trim(),
          cpu_alert_pct: 90,
          mem_alert_pct: 90,
          disk_alert_pct: 90,
        },
        user.csrf_token,
      );
      setShowAdd(false);
      setName('');
      setHostAddress('');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add host');
    }
  }

  async function handleCollectNow() {
    if (!canOperate) return;
    try {
      await collectMetricsNow(user.csrf_token);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Collection failed');
    }
  }

  async function handleDelete(host: MonitorHost) {
    if (!canManage || !window.confirm(`Remove "${host.name}" from monitoring?`)) return;
    try {
      await deleteMonitorHost(host.id, user.csrf_token);
      setHosts((prev) => prev.filter((h) => h.id !== host.id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">Monitoring</h1>
            <Badge variant={wsLive ? 'ok' : 'neutral'}>{wsLive ? 'Live WS' : 'Polling'}</Badge>
          </div>
          <p className="text-sm text-muted mt-1">
            Real-time host CPU, memory, disk, temperature, and alert thresholds.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-surface p-0.5 text-xs">
            {[
              { label: '1h', sec: 3600 },
              { label: '6h', sec: 21600 },
              { label: '24h', sec: 86400 },
            ].map((r) => (
              <button
                key={r.sec}
                type="button"
                onClick={() => setRangeSec(r.sec)}
                className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                  rangeSec === r.sec ? 'bg-accent text-bg font-semibold' : 'text-muted'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          {canOperate && (
            <Button variant="secondary" onClick={() => void handleCollectNow()}>
              <RefreshCw className="h-4 w-4" />
              <span>Collect Now</span>
            </Button>
          )}
          {canManage && (
            <Button onClick={() => setShowAdd((v) => !v)}>
              <Plus className="h-4 w-4" />
              <span>Add Host</span>
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200">
          {error}
        </div>
      )}

      {showAdd && canManage && (
        <Card title="Add Monitored Host">
          <form onSubmit={handleAddHost} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Host Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Proxmox M710q"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Data Source</span>
              <select
                value={sourceType}
                onChange={(e) =>
                  setSourceType(e.target.value as 'local' | 'proxmox' | 'prometheus')
                }
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              >
                <option value="local">Local Host (/proc &amp; disk)</option>
                <option value="proxmox">Proxmox VE Integration</option>
                <option value="prometheus">Prometheus node_exporter</option>
              </select>
            </label>
            {sourceType !== 'local' && (
              <>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">Integration</span>
                  <select
                    value={integrationId ?? ''}
                    onChange={(e) =>
                      setIntegrationId(e.target.value ? Number(e.target.value) : null)
                    }
                    className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                  >
                    <option value="">Select integration...</option>
                    {integrations
                      .filter((i) => i.adapter_type === sourceType)
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name}
                        </option>
                      ))}
                  </select>
                </label>
                {sourceType === 'proxmox' ? (
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">Proxmox Node Name</span>
                    <input
                      type="text"
                      value={nodeName}
                      onChange={(e) => setNodeName(e.target.value)}
                      className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                    />
                  </label>
                ) : (
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">Prometheus Instance</span>
                    <input
                      type="text"
                      value={promInstance}
                      onChange={(e) => setPromInstance(e.target.value)}
                      placeholder="192.168.88.10:9100"
                      className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                    />
                  </label>
                )}
              </>
            )}
            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Host</Button>
            </div>
          </form>
        </Card>
      )}

      {!loading && hosts.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-8 w-8" />}
          title="No monitored hosts configured"
          description="Add the local host, a Proxmox node, or a Prometheus target to begin collecting metrics."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {hosts.map((host) => {
            const lat = host.latest;
            const hist = historyMap[host.id] ?? [];
            return (
              <Card
                key={host.id}
                title={host.name}
                subtitle={`${host.source_type}${host.host_address ? ` · ${host.host_address}` : ''}`}
                action={
                  <div className="flex items-center gap-2">
                    <Badge variant={lat?.online ? 'ok' : lat ? 'error' : 'neutral'}>
                      {lat?.online ? 'Online' : lat ? 'Offline' : 'Pending'}
                    </Badge>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(host)}
                        aria-label="Delete host"
                        className="p-1 text-muted hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                }
              >
                {host.alerts.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {host.alerts.map((a) => (
                      <Badge key={a} variant="warn">
                        <AlertTriangle className="h-3 w-3 mr-1" />
                        {a}
                      </Badge>
                    ))}
                  </div>
                )}

                {lat?.error ? (
                  <p className="text-xs text-rose-300">{lat.error}</p>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div className="rounded-xl bg-surface-elevated/60 p-2.5">
                        <div className="text-[10px] uppercase text-muted">CPU</div>
                        <div className="text-sm font-semibold">{fmtPct(lat?.cpu_pct)}</div>
                      </div>
                      <div className="rounded-xl bg-surface-elevated/60 p-2.5">
                        <div className="text-[10px] uppercase text-muted">RAM</div>
                        <div className="text-sm font-semibold">{fmtPct(lat?.mem_pct)}</div>
                      </div>
                      <div className="rounded-xl bg-surface-elevated/60 p-2.5">
                        <div className="text-[10px] uppercase text-muted">Disk</div>
                        <div className="text-sm font-semibold">{fmtPct(lat?.disk_pct)}</div>
                      </div>
                      <div className="rounded-xl bg-surface-elevated/60 p-2.5">
                        <div className="text-[10px] uppercase text-muted">Uptime</div>
                        <div className="text-sm font-semibold">{fmtUptime(lat?.uptime_seconds)}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-border/60 bg-bg/40 p-3">
                        <div className="text-[11px] text-muted mb-1">CPU History (%)</div>
                        <Sparkline values={hist.map((s) => s.cpu_pct)} />
                      </div>
                      <div className="rounded-xl border border-border/60 bg-bg/40 p-3">
                        <div className="text-[11px] text-muted mb-1">Memory History (%)</div>
                        <Sparkline values={hist.map((s) => s.mem_pct)} color="#38bdf8" />
                      </div>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
