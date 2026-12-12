import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  CircuitBoard,
  Cpu,
  HardDrive,
  MemoryStick,
  Plus,
  RefreshCw,
  Thermometer,
  Trash2,
} from 'lucide-react';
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

interface HistoryPoint {
  t: number;
  cpu: number | null;
  mem: number | null;
  temp: number | null;
}

const LIVE_HISTORY_LIMIT = 120;

function toHistoryPoint(sample: MetricSample): HistoryPoint {
  const t = Date.parse(sample.timestamp);
  return {
    t: Number.isNaN(t) ? Date.now() : t,
    cpu: sample.cpu_pct,
    mem: sample.mem_pct,
    temp: sample.temp_c,
  };
}

function appendLiveHistory(
  previous: Record<number, HistoryPoint[]>,
  hosts: MonitorHost[],
): Record<number, HistoryPoint[]> {
  let changed = false;
  const next = { ...previous };
  for (const host of hosts) {
    if (!host.latest) continue;
    const point = toHistoryPoint(host.latest);
    const current = next[host.id] ?? [];
    const last = current[current.length - 1];
    if (last && last.t >= point.t) continue;
    next[host.id] = [...current, point].slice(-LIVE_HISTORY_LIMIT);
    changed = true;
  }
  return changed ? next : previous;
}

function seedLiveHistory(
  previous: Record<number, HistoryPoint[]>,
  history: Record<number, MetricSample[]>,
): Record<number, HistoryPoint[]> {
  const next = { ...previous };
  for (const [id, samples] of Object.entries(history)) {
    const hostId = Number(id);
    const seeded = samples.slice(-LIVE_HISTORY_LIMIT).map(toHistoryPoint);
    const live = previous[hostId] ?? [];
    const lastSeeded = seeded[seeded.length - 1]?.t ?? -Infinity;
    const newer = live.filter((point) => point.t > lastSeeded);
    next[hostId] = [...seeded, ...newer].slice(-LIVE_HISTORY_LIMIT);
  }
  return next;
}

/** Collapse raw samples into one representative point per minute. */
function minuteHistory(samples: MetricSample[]): HistoryPoint[] {
  const buckets = new Map<number, HistoryPoint>();
  for (const sample of samples) {
    const point = toHistoryPoint(sample);
    if (!Number.isFinite(point.t)) continue;
    const minute = Math.floor(point.t / 60_000) * 60_000;
    const bucket = buckets.get(minute) ?? { t: minute, cpu: null, mem: null, temp: null };
    if (point.cpu !== null && !Number.isNaN(point.cpu)) bucket.cpu = point.cpu;
    if (point.mem !== null && !Number.isNaN(point.mem)) bucket.mem = point.mem;
    if (point.temp !== null && !Number.isNaN(point.temp)) bucket.temp = point.temp;
    buckets.set(minute, bucket);
  }
  return [...buckets.values()].sort((a, b) => a.t - b.t);
}

function fmtMetric(value: number | null | undefined, unit: string): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const decimals = unit === '°C' ? 1 : 0;
  return `${value.toFixed(decimals)}${unit}`;
}

function fmtClock(value: number | undefined): string {
  if (!value || !Number.isFinite(value)) return '—';
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** History line with readable Y-axis ticks, time range and min/avg/max/now. */
function MetricChart({
  values,
  times,
  color,
  label,
  icon,
  unit,
  max,
  min,
}: {
  values: Array<number | null>;
  times?: number[];
  color: string;
  label: string;
  icon: ReactNode;
  unit: string;
  max?: number;
  min?: number;
}) {
  const gradientId = `history-fill-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const w = 280;
  const h = 80;
  const plotTop = 4;
  const plotBottom = h - 4;
  const valid = values.filter((v): v is number => v !== null && !Number.isNaN(v));
  const fixedDomain = max !== undefined;
  const rawMin = min ?? (valid.length > 0 ? Math.min(...valid) : 0);
  const rawMax = max ?? (valid.length > 0 ? Math.max(...valid) : unit === '%' ? 100 : 60);
  const domainBottom = fixedDomain ? (min ?? 0) : Math.floor(rawMin / 5) * 5;
  const domainTop = fixedDomain ? rawMax : Math.max(Math.ceil(rawMax / 5) * 5, domainBottom + 5);
  const top = Math.max(domainTop, domainBottom + 1);
  const bottom = domainBottom;
  const range = Math.max(top - bottom, 1);
  const mid = bottom + range / 2;

  const segments: string[][] = [];
  let current: string[] = [];
  values.forEach((value, index) => {
    if (value === null || Number.isNaN(value)) {
      if (current.length > 0) segments.push(current);
      current = [];
      return;
    }
    const x = values.length === 1 ? w / 2 : (index / (values.length - 1)) * w;
    const y = plotBottom - ((value - bottom) / range) * (plotBottom - plotTop);
    current.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  });
  if (current.length > 0) segments.push(current);

  const hasLine = segments.some((segment) => segment.length > 1);
  const areaPaths = segments
    .filter((segment) => segment.length > 1)
    .map((segment) => {
      const first = segment[0].split(',');
      const last = segment[segment.length - 1].split(',');
      return `M ${first[0]} ${plotBottom} L ${segment.join(' L ')} L ${last[0]} ${plotBottom} Z`;
    });
  const now = [...values].reverse().find((value): value is number => value !== null && !Number.isNaN(value));
  const average = valid.length > 0 ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
  const timesValid = (times ?? []).filter((value) => Number.isFinite(value));
  const startTime = timesValid[0];
  const endTime = timesValid[timesValid.length - 1];

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-muted">
          {icon}
          <span>{label}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] font-telemetry text-muted">
          <span>now <strong className="text-text">{fmtMetric(now, unit)}</strong></span>
          <span>min <strong className="text-text">{fmtMetric(valid.length ? Math.min(...valid) : null, unit)}</strong></span>
          <span>max <strong className="text-text">{fmtMetric(valid.length ? Math.max(...valid) : null, unit)}</strong></span>
          <span>avg <strong className="text-text">{fmtMetric(average, unit)}</strong></span>
        </div>
      </div>
      <div className="flex gap-2">
        <div className="flex h-20 w-11 shrink-0 flex-col justify-between text-right text-[9px] font-telemetry text-muted" aria-hidden="true">
          <span>{fmtMetric(top, unit)}</span>
          <span>{fmtMetric(mid, unit)}</span>
          <span>{fmtMetric(bottom, unit)}</span>
        </div>
        <div className="relative h-20 min-w-0 flex-1 overflow-hidden rounded-md border border-border/40 bg-bg/30">
          {hasLine ? (
            <svg
              viewBox={`0 0 ${w} ${h}`}
              preserveAspectRatio="none"
              className="h-full w-full"
              role="img"
              aria-label={`${label} history chart, now ${fmtMetric(now, unit)}, max ${fmtMetric(valid.length ? Math.max(...valid) : null, unit)}`}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity="0.26" />
                  <stop offset="100%" stopColor={color} stopOpacity="0" />
                </linearGradient>
              </defs>
              {[plotTop, (plotTop + plotBottom) / 2, plotBottom].map((y) => (
                <line
                  key={`grid-${y}`}
                  x1="0"
                  x2={w}
                  y1={y}
                  y2={y}
                  stroke="var(--color-border)"
                  strokeOpacity="0.55"
                  strokeDasharray="3 5"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {areaPaths.map((path, index) => (
                <path key={`area-${index}`} d={path} fill={`url(#${gradientId})`} />
              ))}
              {segments
                .filter((segment) => segment.length > 1)
                .map((segment, index) => (
                  <polyline
                    key={`line-${index}`}
                    points={segment.join(' ')}
                    fill="none"
                    stroke={color}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
            </svg>
          ) : (
            <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" aria-hidden="true" />
          )}
        </div>
      </div>
      <div className="flex justify-between pl-[52px] text-[9px] font-telemetry text-muted" aria-hidden="true">
        <span>{fmtClock(startTime)}</span>
        <span>{fmtClock(startTime && endTime ? startTime + (endTime - startTime) / 2 : undefined)}</span>
        <span>{fmtClock(endTime)}</span>
      </div>
    </div>
  );
}

const TEMP_GROUPS: Array<{ title: string; kinds: string[]; icon: ReactNode }> = [
  { title: 'CPU / Processor', kinds: ['cpu', 'core'], icon: <Cpu className="h-3.5 w-3.5" /> },
  { title: 'Board / SoC', kinds: ['soc', 'board'], icon: <CircuitBoard className="h-3.5 w-3.5" /> },
  { title: 'Storage', kinds: ['storage'], icon: <HardDrive className="h-3.5 w-3.5" /> },
  { title: 'Other sensors', kinds: ['sensor'], icon: <Thermometer className="h-3.5 w-3.5" /> },
];

function TemperatureDetails({ hostName, sensors }: { hostName: string; sensors: MetricSample['temp_sensors'] }) {
  if (!sensors || sensors.length === 0) {
    return (
      <p className="rounded-xl border border-border/70 bg-bg/40 p-3 text-xs text-muted">
        No temperature sensor is exposed by this source. For Proxmox, configure a Prometheus node-exporter
        integration to read package, per-core and NVMe temperatures.
      </p>
    );
  }
  return (
    <div className="space-y-2.5 rounded-xl border border-border/70 bg-bg/40 p-3" role="group" aria-label={`${hostName} temperature sensors`}>
      {TEMP_GROUPS.map((group) => {
        const readings = sensors.filter((sensor) => group.kinds.includes(sensor.kind));
        if (readings.length === 0) return null;
        return (
          <div key={group.title} className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-muted">
              {group.icon}
              <span>{group.title}</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {readings.map((sensor) => (
                <div
                  key={sensor.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-surface-elevated/40 px-2.5 py-1.5"
                >
                  <span className="truncate text-[11px] text-muted" title={sensor.label}>{sensor.label}</span>
                  <span className="shrink-0 font-telemetry text-xs font-semibold text-text">
                    {sensor.temp_c.toFixed(1)}°C
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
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
  const [liveHistory, setLiveHistory] = useState<Record<number, HistoryPoint[]>>({});
  const [historyMode, setHistoryMode] = useState<'realtime' | 'minute'>('realtime');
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
      setLiveHistory((prev) => appendLiveHistory(prev, hList));
      setIntegrations(ints);
      const histEntries = await Promise.all(
        hList.map(async (h) => [h.id, await fetchHostHistory(h.id, targetRangeSec)] as const),
      );
      const nextHistory = Object.fromEntries(histEntries);
      setHistoryMap(nextHistory);
      setLiveHistory((prev) => seedLiveHistory(prev, nextHistory));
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
        setLiveHistory((prev) => appendLiveHistory(prev, hList));
        setIntegrations(ints);
        const histEntries = await Promise.all(
          hList.map(async (h) => [h.id, await fetchHostHistory(h.id, rangeSec)] as const),
        );
        if (!active) return;
        const nextHistory = Object.fromEntries(histEntries);
        setHistoryMap(nextHistory);
        setLiveHistory((prev) => seedLiveHistory(prev, nextHistory));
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
          if (msg.type === 'snapshot' && Array.isArray(msg.hosts)) {
            setHosts(msg.hosts);
            setLiveHistory((prev) => appendLiveHistory(prev, msg.hosts));
          }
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
        .then((nextHosts) => {
          setHosts(nextHosts);
          setLiveHistory((prev) => appendLiveHistory(prev, nextHosts));
        })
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
            <div className="inline-flex rounded-xl border border-border bg-surface-elevated p-0.5 text-xs" role="group" aria-label="History data mode">
              {[
                { label: 'Realtime', value: 'realtime' as const },
                { label: 'Per minute', value: 'minute' as const },
              ].map((mode) => (
                <button
                  key={mode.value}
                  type="button"
                  aria-pressed={historyMode === mode.value}
                  onClick={() => setHistoryMode(mode.value)}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    historyMode === mode.value
                      ? 'bg-accent text-[color:var(--color-accent-text)] font-semibold'
                      : 'text-muted hover:text-text'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            {historyMode === 'minute' && (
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
            )}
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
            const live = liveHistory[host.id] ?? [];
            const points = historyMode === 'realtime' ? live : minuteHistory(hist);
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

                    <div className="grid grid-cols-1 gap-4 rounded-xl border border-border/60 bg-bg/40 p-3" role="group" aria-label={`${host.name} metric history`}>
                      <MetricChart
                        values={points.map((point) => point.cpu)}
                        times={points.map((point) => point.t)}
                        color="var(--color-status-info)"
                        label="CPU"
                        icon={<Cpu className="h-3.5 w-3.5" />}
                        unit="%"
                        min={0}
                        max={100}
                      />
                      <MetricChart
                        values={points.map((point) => point.mem)}
                        times={points.map((point) => point.t)}
                        color="var(--color-accent)"
                        label="Memory"
                        icon={<MemoryStick className="h-3.5 w-3.5" />}
                        unit="%"
                        min={0}
                        max={100}
                      />
                      <MetricChart
                        values={points.map((point) => point.temp)}
                        times={points.map((point) => point.t)}
                        color="var(--color-status-warning)"
                        label="Peak temperature"
                        icon={<Thermometer className="h-3.5 w-3.5" />}
                        unit="°C"
                      />
                    </div>

                    <TemperatureDetails hostName={host.name} sensors={lat?.temp_sensors} />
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
