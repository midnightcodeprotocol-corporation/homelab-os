import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Power, PowerOff, RefreshCw, RotateCw, Trash2, Zap } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { RadialGauge } from '../components/ui/RadialGauge';
import {
  createPowerNode,
  deletePowerNode,
  executePowerAction,
  fetchIntegrations,
  fetchPowerNodes,
  wakePowerNode,
  type PowerLog,
  type PowerNode,
} from '../services/api';
import type { IntegrationConfig, UserProfile } from '../types/system';

export function PowerPage({ user }: { user: UserProfile }) {
  const [nodes, setNodes] = useState<PowerNode[]>([]);
  const [history, setHistory] = useState<PowerLog[]>([]);
  const [pveIntegrations, setPveIntegrations] = useState<IntegrationConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [ipAddress, setIpAddress] = useState('');
  const [macAddress, setMacAddress] = useState('');
  const [broadcastIp, setBroadcastIp] = useState('255.255.255.255');
  const [shutdownMethod, setShutdownMethod] = useState<'none' | 'proxmox'>('none');
  const [integrationId, setIntegrationId] = useState<number | null>(null);
  const [pveNode, setPveNode] = useState('pve');

  const canManage = user.role === 'owner' || user.role === 'admin';
  const canOperate = canManage || user.role === 'operator';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, ints] = await Promise.all([fetchPowerNodes(), fetchIntegrations()]);
      setNodes(res.nodes);
      setHistory(res.history);
      setPveIntegrations(ints.filter((i) => i.adapter_type === 'proxmox'));
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load power nodes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchPowerNodes(), fetchIntegrations()])
      .then(([res, ints]) => {
        if (!active) return;
        setNodes(res.nodes);
        setHistory(res.history);
        setPveIntegrations(ints.filter((i) => i.adapter_type === 'proxmox'));
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load power nodes');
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
      await createPowerNode(
        {
          name: name.trim(),
          ip_address: ipAddress.trim(),
          mac_address: macAddress.trim(),
          broadcast_ip: broadcastIp.trim() || '255.255.255.255',
          check_port: 8006,
          shutdown_method: shutdownMethod,
          integration_id: shutdownMethod === 'proxmox' ? integrationId : null,
          pve_node: pveNode.trim() || 'pve',
        },
        user.csrf_token,
      );
      setShowAdd(false);
      setName('');
      setIpAddress('');
      setMacAddress('');
      setNotice('Power node added.');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add power node');
    }
  }

  async function handleWake(node: PowerNode) {
    if (!canOperate) return;
    setError(null);
    setNotice(null);
    try {
      await wakePowerNode(node.id, user.csrf_token);
      setNotice(`Wake-on-LAN magic packet sent to ${node.name} (${node.mac_address}).`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Wake failed');
    }
  }

  async function handlePower(node: PowerNode, action: 'shutdown' | 'reboot') {
    if (!canManage) return;
    const typed = window.prompt(
      `To confirm ${action.toUpperCase()} on "${node.name}", type its exact name:`,
    );
    if (typed !== node.name) {
      if (typed !== null) setError('Confirmation name did not match.');
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await executePowerAction(node.id, action, typed, user.csrf_token);
      setNotice(`Issued ${action} on ${node.name}.`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Power action failed');
    }
  }

  async function handleDelete(node: PowerNode) {
    if (!canManage || !window.confirm(`Delete power node "${node.name}"?`)) return;
    try {
      await deletePowerNode(node.id, user.csrf_token);
      setNodes((prev) => prev.filter((n) => n.id !== node.id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  const onlineNodes = nodes.filter((n) => n.online).length;
  const onlinePct = nodes.length > 0 ? (onlineNodes / nodes.length) * 100 : null;

  return (
    <div className="space-y-6">
      <section className="tactile-card pro-grid-surface animate-bento-rise relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Badge variant="accent">Power</Badge>
              <span className="text-xs font-telemetry text-muted">
                {onlineNodes}/{nodes.length} nodes online
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-text">Power Management</h1>
            <p className="text-sm text-muted mt-1">
              Wake-on-LAN and authorized Proxmox node shutdown/reboot controls.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {nodes.length > 0 && <RadialGauge value={onlinePct} label="Online" size={64} />}
            <Button variant="secondary" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
            {canManage && (
              <Button onClick={() => setShowAdd((v) => !v)}>
                <Plus className="h-4 w-4" />
                <span>Add Node</span>
              </Button>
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

      {showAdd && canManage && (
        <Card title="Register Power Node">
          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Node Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Mini PC Proxmox"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">IP Address</span>
              <input
                type="text"
                required
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder="192.168.1.10"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">MAC Address (for WoL)</span>
              <input
                type="text"
                value={macAddress}
                onChange={(e) => setMacAddress(e.target.value)}
                placeholder="AA:BB:CC:DD:EE:FF"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Broadcast IP</span>
              <input
                type="text"
                value={broadcastIp}
                onChange={(e) => setBroadcastIp(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Shutdown Method</span>
              <select
                value={shutdownMethod}
                onChange={(e) => setShutdownMethod(e.target.value as 'none' | 'proxmox')}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              >
                <option value="none">WoL Only</option>
                <option value="proxmox">Proxmox API</option>
              </select>
            </label>
            {shutdownMethod === 'proxmox' && (
              <>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">Proxmox Integration</span>
                  <select
                    value={integrationId ?? ''}
                    onChange={(e) =>
                      setIntegrationId(e.target.value ? Number(e.target.value) : null)
                    }
                    className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                  >
                    <option value="">Select integration...</option>
                    {pveIntegrations.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">Proxmox Node Name</span>
                  <input
                    type="text"
                    value={pveNode}
                    onChange={(e) => setPveNode(e.target.value)}
                    className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                  />
                </label>
              </>
            )}
            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Node</Button>
            </div>
          </form>
        </Card>
      )}

      {!loading && nodes.length === 0 ? (
        <EmptyState
          icon={<Power className="h-8 w-8" />}
          title="No power-managed nodes"
          description="Add a host with its MAC address for Wake-on-LAN or link a Proxmox integration."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {nodes.map((n) => (
            <Card
              key={n.id}
              title={n.name}
              subtitle={`${n.ip_address} · MAC: ${n.mac_address || 'not set'}`}
              action={
                <div className="flex items-center gap-2">
                  <Badge variant={n.online ? 'ok' : 'neutral'}>
                    {n.online ? 'Online' : 'Offline'}
                  </Badge>
                  {canManage && (
                    <button
                      type="button"
                      aria-label={`Delete power node ${n.name}`}
                      onClick={() => void handleDelete(n)}
                      className="rounded-lg p-1.5 text-muted hover:text-[var(--color-status-error-text)] hover:bg-surface-elevated cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              }
            >
              <div className="flex flex-wrap gap-2 pt-2">
                {canOperate && (
                  <Button
                    variant="secondary"
                    disabled={!n.mac_address}
                    onClick={() => void handleWake(n)}
                    className="text-xs"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>Wake-on-LAN</span>
                  </Button>
                )}
                {canManage && n.shutdown_method === 'proxmox' && (
                  <>
                    <Button
                      variant="secondary"
                      onClick={() => void handlePower(n, 'reboot')}
                      className="text-xs"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                      <span>Reboot</span>
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => void handlePower(n, 'shutdown')}
                      className="text-xs"
                    >
                      <PowerOff className="h-3.5 w-3.5" />
                      <span>Shutdown</span>
                    </Button>
                  </>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {history.length > 0 && (
        <Card title="Power Operation History">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-muted border-b border-border">
                <tr>
                  <th className="py-2 pr-4">Node</th>
                  <th className="py-2 pr-4">Action</th>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 pr-4 font-medium">{h.node_name}</td>
                    <td className="py-2 pr-4 font-mono text-xs">{h.action}</td>
                    <td className="py-2 pr-4 text-muted">{h.actor}</td>
                    <td className="py-2 pr-4">
                      <Badge variant={h.status === 'success' ? 'ok' : 'error'}>{h.status}</Badge>
                    </td>
                    <td className="py-2 text-xs text-muted">{h.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
