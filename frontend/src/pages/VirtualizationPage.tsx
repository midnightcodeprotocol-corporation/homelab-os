import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Play, PowerOff, RefreshCw, RotateCw } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { controlProxmoxGuest, fetchVirtualizationOverview } from '../services/api';
import type { UserProfile } from '../types/system';

export function VirtualizationPage({ user }: { user: UserProfile }) {
  const [clusters, setClusters] = useState<
    Array<{
      integration_id: number;
      name: string;
      status: string;
      error: string;
      nodes: Array<Record<string, unknown>>;
      guests: Array<Record<string, unknown>>;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canOperate = ['owner', 'admin', 'operator'].includes(user.role);

  async function load() {
    setLoading(true);
    try {
      setClusters(await fetchVirtualizationOverview());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load Proxmox inventory');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleAction(
    integrationId: number,
    node: string,
    guestType: string,
    vmid: number,
    guestName: string,
    action: 'start' | 'shutdown' | 'reboot',
  ) {
    if (!canOperate) return;
    if (!window.confirm(`Confirm ${action.toUpperCase()} on ${guestType.toUpperCase()} ${vmid} (${guestName})?`)) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const res = await controlProxmoxGuest(
        integrationId,
        node,
        guestType,
        vmid,
        action,
        user.csrf_token,
      );
      setNotice(`Executed ${res.action} on ${res.target}.`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Virtualization</h1>
          <p className="text-sm text-muted mt-1">Proxmox VE nodes, VMs, and LXC containers.</p>
        </div>
        <Button variant="secondary" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </Button>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-sm text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200">
          {error}
        </div>
      )}

      {!loading && clusters.length === 0 ? (
        <EmptyState
          icon={<Box className="h-8 w-8" />}
          title="No Proxmox integration enabled"
          description="Add a Proxmox VE integration to view VMs, LXCs, and node status."
          action={
            <Link to="/integrations" className="text-sm text-accent hover:underline">
              Configure Integrations →
            </Link>
          }
        />
      ) : (
        clusters.map((cluster) => (
          <Card
            key={cluster.integration_id}
            title={cluster.name}
            action={
              <Badge variant={cluster.status === 'ok' ? 'ok' : 'error'}>{cluster.status}</Badge>
            }
          >
            {cluster.error ? (
              <p className="text-sm text-rose-300">{cluster.error}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-muted border-b border-border">
                    <tr>
                      <th className="py-2 pr-4">ID</th>
                      <th className="py-2 pr-4">Type</th>
                      <th className="py-2 pr-4">Name</th>
                      <th className="py-2 pr-4">Node</th>
                      <th className="py-2 pr-4">Status</th>
                      {canOperate && <th className="py-2 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {cluster.guests.map((g) => {
                      const vmid = Number(g.vmid);
                      const gtype = String(g.type);
                      const gname = String(g.name || vmid);
                      const node = String(g.node || 'pve');
                      const status = String(g.status || 'unknown');
                      return (
                        <tr key={`${gtype}-${vmid}`}>
                          <td className="py-2.5 pr-4 font-mono">{vmid}</td>
                          <td className="py-2.5 pr-4 uppercase text-xs">{gtype}</td>
                          <td className="py-2.5 pr-4 font-medium">{gname}</td>
                          <td className="py-2.5 pr-4 text-muted">{node}</td>
                          <td className="py-2.5 pr-4">
                            <Badge variant={status === 'running' ? 'ok' : 'neutral'}>{status}</Badge>
                          </td>
                          {canOperate && (
                            <td className="py-2.5 text-right space-x-1">
                              {status !== 'running' ? (
                                <Button
                                  variant="secondary"
                                  className="px-2.5 py-1 text-xs"
                                  onClick={() =>
                                    void handleAction(
                                      cluster.integration_id,
                                      node,
                                      gtype,
                                      vmid,
                                      gname,
                                      'start',
                                    )
                                  }
                                >
                                  <Play className="h-3 w-3" />
                                  <span>Start</span>
                                </Button>
                              ) : (
                                <>
                                  <Button
                                    variant="secondary"
                                    className="px-2.5 py-1 text-xs"
                                    onClick={() =>
                                      void handleAction(
                                        cluster.integration_id,
                                        node,
                                        gtype,
                                        vmid,
                                        gname,
                                        'reboot',
                                      )
                                    }
                                  >
                                    <RotateCw className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    variant="danger"
                                    className="px-2.5 py-1 text-xs"
                                    onClick={() =>
                                      void handleAction(
                                        cluster.integration_id,
                                        node,
                                        gtype,
                                        vmid,
                                        gname,
                                        'shutdown',
                                      )
                                    }
                                  >
                                    <PowerOff className="h-3 w-3" />
                                  </Button>
                                </>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        ))
      )}
    </div>
  );
}
