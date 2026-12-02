import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Container, Play, RefreshCw, RotateCw, Square } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { controlDockerContainer, fetchDockerOverview } from '../services/api';
import type { UserProfile } from '../types/system';

export function DockerPage({ user }: { user: UserProfile }) {
  const [hosts, setHosts] = useState<
    Array<{
      integration_id: number;
      name: string;
      status: string;
      error: string;
      endpoints: Array<{
        endpoint_id: number;
        name: string;
        containers: Array<Record<string, unknown>>;
      }>;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canOperate = ['owner', 'admin', 'operator'].includes(user.role);

  async function load() {
    setLoading(true);
    try {
      setHosts(await fetchDockerOverview());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load Docker containers');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleAction(
    integrationId: number,
    endpointId: number,
    containerId: string,
    cname: string,
    action: 'start' | 'stop' | 'restart',
  ) {
    if (!canOperate) return;
    if (!window.confirm(`Confirm ${action.toUpperCase()} on container "${cname}"?`)) return;
    setError(null);
    setNotice(null);
    try {
      const res = await controlDockerContainer(
        integrationId,
        endpointId,
        containerId,
        action,
        user.csrf_token,
      );
      setNotice(`Executed ${res.action} on ${cname}.`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Container action failed');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Docker Containers</h1>
          <p className="text-sm text-muted mt-1">Manage containers via configured Portainer endpoints.</p>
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

      {!loading && hosts.length === 0 ? (
        <EmptyState
          icon={<Container className="h-8 w-8" />}
          title="No Portainer integration enabled"
          description="Add a Portainer integration to inspect and control Docker containers."
          action={
            <Link to="/integrations" className="text-sm text-accent hover:underline">
              Configure Integrations →
            </Link>
          }
        />
      ) : (
        hosts.map((host) => (
          <Card
            key={host.integration_id}
            title={host.name}
            action={<Badge variant={host.status === 'ok' ? 'ok' : 'error'}>{host.status}</Badge>}
          >
            {host.error ? (
              <p className="text-sm text-rose-300">{host.error}</p>
            ) : (
              <div className="space-y-4">
                {host.endpoints.map((ep) => (
                  <div key={ep.endpoint_id} className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Endpoint: {ep.name}
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="text-xs uppercase text-muted border-b border-border">
                          <tr>
                            <th className="py-2 pr-4">Name</th>
                            <th className="py-2 pr-4">Image</th>
                            <th className="py-2 pr-4">State</th>
                            {canOperate && <th className="py-2 text-right">Actions</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {ep.containers.map((c) => {
                            const cid = String(c.Id || '');
                            const names = Array.isArray(c.Names) ? c.Names : [];
                            const cname = String(names[0] || cid.slice(0, 12)).replace(/^\//, '');
                            const state = String(c.State || 'unknown');
                            return (
                              <tr key={cid}>
                                <td className="py-2.5 pr-4 font-medium">{cname}</td>
                                <td className="py-2.5 pr-4 font-mono text-xs text-muted">
                                  {String(c.Image || '')}
                                </td>
                                <td className="py-2.5 pr-4">
                                  <Badge variant={state === 'running' ? 'ok' : 'neutral'}>{state}</Badge>
                                </td>
                                {canOperate && (
                                  <td className="py-2.5 text-right space-x-1">
                                    {state !== 'running' ? (
                                      <Button
                                        variant="secondary"
                                        className="px-2.5 py-1 text-xs"
                                        onClick={() =>
                                          void handleAction(
                                            host.integration_id,
                                            ep.endpoint_id,
                                            cid,
                                            cname,
                                            'start',
                                          )
                                        }
                                      >
                                        <Play className="h-3 w-3" />
                                      </Button>
                                    ) : (
                                      <>
                                        <Button
                                          variant="secondary"
                                          className="px-2.5 py-1 text-xs"
                                          onClick={() =>
                                            void handleAction(
                                              host.integration_id,
                                              ep.endpoint_id,
                                              cid,
                                              cname,
                                              'restart',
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
                                              host.integration_id,
                                              ep.endpoint_id,
                                              cid,
                                              cname,
                                              'stop',
                                            )
                                          }
                                        >
                                          <Square className="h-3 w-3" />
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
                  </div>
                ))}
              </div>
            )}
          </Card>
        ))
      )}
    </div>
  );
}
