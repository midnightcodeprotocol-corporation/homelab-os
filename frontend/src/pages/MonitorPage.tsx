import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Activity, AlertTriangle, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { RadialGauge } from '../components/ui/RadialGauge';
import { SegmentedBar } from '../components/ui/SegmentedBar';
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

type MonitorConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'polling';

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
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-14 overflow-visible" aria-hidden="true">
      <polyline fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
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
  const [connectionState, setConnectionState] = useState<MonitorConnectionState>('connecting');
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

  const loadAll = useCallback(async (targetRangeSec: number) => {
    setLoading(true);
    try {
      const [hList, ints] = await Promise.all([fetchMonitorHosts(), fetchIntegrations()]);
      setHosts(hList);
      setIntegrations(ints);
      const histEntries = await Promise.all(
        hList.map(async (h) => [h.id, await fetchHostHistory(h.id, targetRangeSec)] as const),
      );
      setHistoryMap(Object.fromEntries(histEntries));
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load monitoring data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchMonitorHosts(), fetchIntegrations()])
      .then(async ([hList, ints]) => {
        if (!active) return;
        setHosts(hList);
        setIntegrations(ints);
        const histEntries = await Promise.all(
          hList.map(async (h) => [h.id, await fetchHostHistory(h.id, rangeSec)] as const),
        );
        if (!active) return;
        setHistoryMap(Object.fromEntries(histEntries));
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load monitoring data');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [rangeSec]);

  useEffect(() => {
    let active = true;
    let socket: WebSocket | null = null;
    let retry = 0;
    let reconnectTimer: number | undefined;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const connect = () => {
      if (!active) return;
      socket = new WebSocket(`${proto}//${window.location.host}/api/v1/ws/monitor`);
      socket.onopen = () => {
        retry = 0;
        if (active) setConnectionState('connected');
      };
      socket.onclose = () => {
        if (!active) return;
        setConnectionState('reconnecting');
        reconnectTimer = window.setTimeout(() => {
          if (active) {
            setConnectionState('reconnecting');
            connect();
          }
        }, Math.min(30_000, 1_000 * 2 ** Math.min(retry++, 5)));
      };
      socket.onerror = () => {
        if (active) setConnectionState('reconnecting');
      };
      socket.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'snapshot' && Array.isArray(msg.hosts)) setHosts(msg.hosts);
        } catch {
          // Ignore malformed WS frames.
        }
      };
    };
    connect();
    return () => {
      active = false;
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, []);

  // Keep the page useful when WebSocket upgrade is unavailable (reverse proxy,
  // browser policy, or an expired session). The interval stops as soon as the
  // authenticated stream is live.
  useEffect(() => {
    if (connectionState === 'connected') return undefined;
    const poll = window.setInterval(() => {
      setConnectionState((state) => (state === 'connecting' ? state : 'polling'));
      void fetchMonitorHosts()
        .then(setHosts)
        .catch(() => setConnectionState('polling'));
    }, 15000);
    return () => window.clearInterval(poll);
  }, [connectionState]);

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
          integration_id: sourceType === 'local' ? null : integrationId,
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
      await loadAll(rangeSec);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add host');
    }
  }

  async function handleCollectNow() {
    if (!canOperate) return;
    try {
      await collectMetricsNow(user.csrf_token);
      await loadAll(rangeSec);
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

  const onlineHosts = hosts.filter((h) => h.latest?.online).length;

  return (
    <div className="space-y-6">
      <section className="tactile-card pro-grid-surface animate-bento-rise relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <Badge variant={connectionState === 'connected' ? 'ok' : connectionState === 'polling' ? 'warn' : 'neutral'}>
                {connectionState === 'connected' ? 'Live WS' : connectionState === 'polling' ? 'Polling fallback' : 'Connecting'}
              </Badge>
              <span className="text-xs font-telemetry text-muted">
                {onlineHosts}/{hosts.length} hosts online
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-text">Node Monitoring</h1>
            <p className="text-sm text-muted mt-1">
              Real-time host CPU, memory, disk, temperature, and alert thresholds.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-border bg-surface-elevated p-0.5 text-xs" role="group" aria-label="History time range">
              {[
                { label: '1h', sec: 3600 },
                { label: '6h', sec: 21600 },
                { label: '24h', sec: 86400 },
              ].map((r) => (
                <button
                  key={r.sec}
                  type="button"
                  aria-pressed={rangeSec === r.sec}
                  onClick={() => setRangeSec(r.sec)}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    rangeSec === r.sec ? 'bg-accent text-[color:var(--color-accent-text)] font-semibold' : 'text-muted hover:text-text'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            {canOperate && (
              <Button variant="secondary" onClick={() => void handleCollectNow()} disabled={loading}>
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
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
      </section>

      {error && (
        <div className="status-banner-error rounded-xl p-3.5 text-sm" role="alert" aria-live="polite">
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
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Data Source</span>
              <select
                value={sourceType}
                onChange={(e) => {
                  const next = e.target.value as 'local' | 'proxmox' | 'prometheus';
                  setSourceType(next);
                  setIntegrationId(null);
                  if (next === 'local') {
                    setHostAddress('');
                    setPromInstance('');
                  } else if (next === 'proxmox') {
                    setPromInstance('');
                  } else {
                    setNodeName('pve');
                  }
                }}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text"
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
                    className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text"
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
                      className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text"
                    />
                  </label>
                ) : (
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">Prometheus Instance</span>
                    <input
                      type="text"
                      value={promInstance}
                      onChange={(e) => setPromInstance(e.target.value)}
                      placeholder="192.168.1.10:9100"
                      className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text"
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
                        aria-label={`Delete host ${host.name}`}
                        className="rounded-lg p-1.5 text-muted hover:text-[var(--color-status-error-text)] hover:bg-surface-elevated cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                }
              >
                {host.alerts.length > 0 && (
                  <div className="mb-4 flex flex-wrap gap-2">
                    {host.alerts.map((a) => (
                      <Badge key={a} variant="warn">
                        <AlertTriangle className="h-3 w-3 mr-1" />
                        {a}
                      </Badge>
                    ))}
                  </div>
                )}

                {lat?.error ? (
                  <p className="status-banner-error rounded-xl p-3 text-xs">{lat.error}</p>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-center">
                      <div className="flex justify-center rounded-xl bg-surface-elevated/50 p-2.5">
                        <RadialGauge value={lat?.cpu_pct} label="CPU" size={68} />
                      </div>
                      <div className="flex justify-center rounded-xl bg-surface-elevated/50 p-2.5">
                        <RadialGauge value={lat?.mem_pct} label="RAM" size={68} />
                      </div>
                      <div className="flex justify-center rounded-xl bg-surface-elevated/50 p-2.5">
                        <RadialGauge value={lat?.disk_pct} label="Disk" size={68} />
                      </div>
                      <div className="flex flex-col items-center justify-center rounded-xl bg-surface-elevated/50 p-3 h-full">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-muted">Uptime</span>
                        <span className="text-sm font-bold font-telemetry text-text mt-1">
                          {fmtUptime(lat?.uptime_seconds)}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 rounded-xl border border-border/70 bg-bg/40 p-3">
                      <div className="flex items-center justify-between text-[11px] font-mono text-muted">
                        <span>DISK CAPACITY</span>
                        <span className="font-telemetry text-text">
                          {lat?.disk_pct != null ? `${lat.disk_pct.toFixed(1)}%` : '—'}
                        </span>
                      </div>
                      <SegmentedBar value={lat?.disk_pct} segments={12} label={`${host.name} disk usage`} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-border/60 bg-bg/40 p-3">
                        <div className="text-[11px] font-mono text-muted mb-1">CPU History (%)</div>
                        <Sparkline values={hist.map((s) => s.cpu_pct)} />
                      </div>
                      <div className="rounded-xl border border-border/60 bg-bg/40 p-3">
                        <div className="text-[11px] font-mono text-muted mb-1">Memory History (%)</div>
                        <Sparkline values={hist.map((s) => s.mem_pct)} color="var(--color-status-info)" />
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
