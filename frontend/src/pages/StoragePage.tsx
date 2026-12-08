import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HardDrive, RefreshCw } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { SegmentedBar } from '../components/ui/SegmentedBar';
import { fetchStorageOverview } from '../services/api';

function fmtBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(1)} ${units[i]}`;
}

type StorageOverview = {
  truenas: Array<{
    integration_id: number;
    name: string;
    status: string;
    error: string;
    pools: Array<Record<string, unknown>>;
  }>;
  pbs: Array<{
    integration_id: number;
    name: string;
    status: string;
    error: string;
    datastores: Array<Record<string, unknown>>;
  }>;
};

export function StoragePage() {
  const [data, setData] = useState<StorageOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchStorageOverview());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load storage overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchStorageOverview()
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load storage overview');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const empty = !loading && data && data.truenas.length === 0 && data.pbs.length === 0;
  const poolCount = (data?.truenas.reduce((acc, t) => acc + t.pools.length, 0) ?? 0) +
    (data?.pbs.reduce((acc, p) => acc + p.datastores.length, 0) ?? 0);

  return (
    <div className="space-y-6">
      <section className="tactile-card pro-grid-surface animate-bento-rise relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Badge variant="accent">Storage</Badge>
              <span className="text-xs font-telemetry text-muted">{poolCount} pools &amp; datastores</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-text">Storage &amp; Backups</h1>
            <p className="text-sm text-muted mt-1">Read-only visibility for TrueNAS pools and PBS datastores.</p>
          </div>
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </section>

      {error && (
        <div className="status-banner-error rounded-xl p-3.5 text-sm" role="alert" aria-live="polite">
          {error}
        </div>
      )}

      {empty ? (
        <EmptyState
          icon={<HardDrive className="h-8 w-8" />}
          title="No storage integrations configured"
          description="Add TrueNAS or Proxmox Backup Server in Integrations to monitor pools and datastores."
          action={
            <Link to="/integrations" className="text-sm text-accent hover:underline">
              Configure Integrations →
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {data?.truenas.map((tn) => (
            <Card
              key={tn.integration_id}
              title={`TrueNAS · ${tn.name}`}
              action={<Badge variant={tn.status === 'ok' ? 'ok' : 'error'}>{tn.status}</Badge>}
            >
              {tn.error ? (
                <p className="status-banner-error rounded-xl p-3 text-sm">{tn.error}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {tn.pools.map((p, idx) => (
                    <div key={idx} className="tactile-card rounded-xl p-4 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-text">{String(p.name || 'pool')}</span>
                        <Badge variant={p.healthy ? 'ok' : 'error'}>
                          {String(p.status || (p.healthy ? 'ONLINE' : 'DEGRADED'))}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}

          {data?.pbs.map((pb) => (
            <Card
              key={pb.integration_id}
              title={`Proxmox Backup Server · ${pb.name}`}
              action={<Badge variant={pb.status === 'ok' ? 'ok' : 'error'}>{pb.status}</Badge>}
            >
              {pb.error ? (
                <p className="status-banner-error rounded-xl p-3 text-sm">{pb.error}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {pb.datastores.map((ds, idx) => {
                    const used = Number(ds.used || 0);
                    const total = Number(ds.total || 0);
                    const pct = total ? Math.round((used / total) * 100) : 0;
                    const storeName = String(ds.store || 'datastore');
                    return (
                      <div key={idx} className="tactile-card rounded-xl p-4 space-y-2.5">
                        <div className="flex items-center justify-between text-sm font-semibold">
                          <span className="text-text">{storeName}</span>
                          <span className="font-telemetry text-xs text-muted">{pct}%</span>
                        </div>
                        <SegmentedBar value={pct} segments={10} label={`${storeName} capacity`} />
                        <p className="text-xs font-telemetry text-muted">
                          {fmtBytes(used)} / {fmtBytes(total)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
