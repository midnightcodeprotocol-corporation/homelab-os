import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Container, Play, RefreshCw, RotateCw, Square } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { RadialGauge } from '../components/ui/RadialGauge';
import { controlDockerContainer, fetchDockerOverview } from '../services/api';
import type { UserProfile } from '../types/system';

type DockerHost = {
  integration_id: number;
  name: string;
  status: string;
  error: string;
  endpoints: Array<{
    endpoint_id: number;
    name: string;
    containers: Array<Record<string, unknown>>;
  }>;
};

export function DockerPage({ user }: { user: UserProfile }) {
  const [hosts, setHosts] = useState<DockerHost[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canOperate = ['owner', 'admin', 'operator'].includes(user.role);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setHosts(await fetchDockerOverview());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load Docker containers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchDockerOverview()
      .then((data) => {
        if (!active) return;
        setHosts(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load Docker containers');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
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

  const allContainers = hosts.flatMap((h) => h.endpoints.flatMap((ep) => ep.containers));
  const runningContainers = allContainers.filter((c) => String(c.State || '') === 'running').length;
  const runningPct = allContainers.length > 0 ? (runningContainers / allContainers.length) * 100 : null;

  return (
    <div className="space-y-6">
      <section className="tactile-card pro-grid-surface animate-bento-rise relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Badge variant="accent">Containers</Badge>
              <span className="text-xs font-telemetry text-muted">
                {runningContainers}/{allContainers.length} running
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-text">Docker Containers</h1>
            <p className="text-sm text-muted mt-1">Manage containers via configured Portainer endpoints.</p>
          </div>
          <div className="flex items-center gap-4">
            {allContainers.length > 0 && <RadialGauge value={runningPct} label="Running" size={68} />}
            <Button variant="secondary" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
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
            subtitle={`${host.endpoints.length} endpoint${host.endpoints.length === 1 ? '' : 's'}`}
            action={<Badge variant={host.status === 'ok' ? 'ok' : 'error'}>{host.status}</Badge>}
          >
            {host.error ? (
              <p className="status-banner-error rounded-xl p-3 text-sm">{host.error}</p>
            ) : (
              <div className="space-y-4">
                {host.endpoints.map((ep) => (
                  <div key={ep.endpoint_id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-muted">
                        Endpoint: {ep.name}
                      </h3>
                      <span className="text-xs font-telemetry text-subtle">
                        {ep.containers.length} containers
                      </span>
                    </div>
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
                              <tr key={cid} className="hover:bg-surface-elevated/40 transition-colors">
                                <td className="py-2.5 pr-4 font-medium text-text">{cname}</td>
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
                                        aria-label={`Start container ${cname}`}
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
                                          aria-label={`Restart container ${cname}`}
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
                                          aria-label={`Stop container ${cname}`}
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
