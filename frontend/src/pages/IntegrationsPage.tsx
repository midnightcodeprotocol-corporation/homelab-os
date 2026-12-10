import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Activity, Edit3, Plug, Plus, Power, Trash2 } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { RadialGauge } from '../components/ui/RadialGauge';
import { IntegrationEditor } from '../components/IntegrationEditor';
import {
  createIntegration,
  deleteIntegration,
  fetchAdapterTypes,
  fetchIntegrations,
  testIntegration,
  toggleIntegration,
} from '../services/api';
import type {
  AdapterDescriptor,
  IntegrationConfig,
  UserProfile,
} from '../types/system';

interface IntegrationsPageProps {
  user: UserProfile;
}

export function IntegrationsPage({ user }: IntegrationsPageProps) {
  const [adapters, setAdapters] = useState<AdapterDescriptor[]>([]);
  const [items, setItems] = useState<IntegrationConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<IntegrationConfig | null>(null);

  const [name, setName] = useState('');
  const [adapterType, setAdapterType] = useState('customapi');
  const [baseUrl, setBaseUrl] = useState('http://');
  const [verifySsl, setVerifySsl] = useState(true);
  const [configValues, setConfigValues] = useState<Record<string, string>>({});
  const [secretValues, setSecretValues] = useState<Record<string, string>>({});

  const canManage = user.role === 'owner' || user.role === 'admin';
  const canOperate = canManage || user.role === 'operator';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [types, list] = await Promise.all([fetchAdapterTypes(), fetchIntegrations()]);
      setAdapters(types);
      setItems(list);
      if (types.length > 0) {
        setAdapterType((prev) => (types.some((t) => t.adapter_type === prev) ? prev : types[0].adapter_type));
      }
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load integrations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAdapterTypes(), fetchIntegrations()])
      .then(([types, list]) => {
        if (!active) return;
        setAdapters(types);
        setItems(list);
        if (types.length > 0) {
          setAdapterType((prev) => (types.some((t) => t.adapter_type === prev) ? prev : types[0].adapter_type));
        }
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load integrations');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedAdapter = adapters.find((a) => a.adapter_type === adapterType);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setError(null);
    setNotice(null);
    try {
      await createIntegration(
        {
          name: name.trim(),
          adapter_type: adapterType,
          enabled: true,
          base_url: baseUrl.trim(),
          verify_ssl: verifySsl,
          timeout_seconds: 5,
          cache_ttl_seconds: 20,
          config: configValues,
          secrets: secretValues,
        },
        user.csrf_token,
      );
      setShowAdd(false);
      setName('');
      setBaseUrl('http://');
      setConfigValues({});
      setSecretValues({});
      setNotice('Integration added with encrypted credentials.');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create integration');
    }
  }

  async function handleTest(item: IntegrationConfig) {
    if (!canOperate) return;
    setError(null);
    try {
      const res = await testIntegration(item.id, user.csrf_token);
      setNotice(`${res.name}: ${res.status} (${res.message})`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Health check failed');
    }
  }

  async function handleToggle(item: IntegrationConfig) {
    if (!canManage) return;
    try {
      const updated = await toggleIntegration(item.id, user.csrf_token);
      setItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Toggle failed');
    }
  }

  async function handleDelete(item: IntegrationConfig) {
    if (!canManage || !window.confirm(`Delete integration "${item.name}"?`)) return;
    try {
      await deleteIntegration(item.id, user.csrf_token);
      setItems((prev) => prev.filter((x) => x.id !== item.id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  const enabledCount = items.filter((i) => i.enabled).length;
  const healthyCount = items.filter((i) => i.enabled && i.last_health_status === 'healthy').length;
  const healthyPct = enabledCount > 0 ? (healthyCount / enabledCount) * 100 : null;

  return (
    <div className="space-y-6">
      <section className="tactile-card pro-grid-surface animate-bento-rise relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Badge variant="accent">Adapters</Badge>
              <span className="text-xs font-telemetry text-muted">
                {enabledCount}/{items.length} enabled
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-text">Integrations</h1>
            <p className="text-sm text-muted mt-1">
              Optional external adapters with encrypted credentials and isolated health checks.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {enabledCount > 0 && <RadialGauge value={healthyPct} label="Healthy" size={64} />}
            {canManage && (
              <Button onClick={() => setShowAdd((v) => !v)}>
                <Plus className="h-4 w-4" />
                <span>Add Integration</span>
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

      {editing && canManage && (
        <IntegrationEditor
          key={editing.id}
          item={editing}
          adapter={adapters.find((adapter) => adapter.adapter_type === editing.adapter_type)}
          user={user}
          onClose={() => setEditing(null)}
          onSaved={(updated) => {
            setItems((current) => current.map((candidate) => candidate.id === updated.id ? updated : candidate));
            setEditing(updated);
          }}
          onNotice={setNotice}
          onError={setError}
        />
      )}

      {showAdd && canManage && (
        <Card title="Configure Integration" subtitle="Credentials are encrypted at rest and never returned to the browser">
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Display Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Primary Proxmox"
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Adapter Type</span>
              <select
                value={adapterType}
                onChange={(e) => {
                  setAdapterType(e.target.value);
                  setConfigValues({});
                  setSecretValues({});
                }}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              >
                {adapters.map((a) => (
                  <option key={a.adapter_type} value={a.adapter_type}>
                    {a.display_name} ({a.category})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-muted">Base URL</span>
              <input
                type="url"
                required
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>

            {selectedAdapter?.config_fields
              .filter((f) => f !== 'mappings')
              .map((field) => (
                <label key={field} className="block space-y-1">
                  <span className="text-xs font-medium text-muted">{field}</span>
                  <input
                    type="text"
                    value={configValues[field] ?? ''}
                    onChange={(e) =>
                      setConfigValues((prev) => ({ ...prev, [field]: e.target.value }))
                    }
                    className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                  />
                </label>
              ))}

            {selectedAdapter?.secret_fields.map((field) => (
              <label key={field} className="block space-y-1">
                <span className="text-xs font-medium text-muted">{field} (secret)</span>
                <input
                  type="password"
                  value={secretValues[field] ?? ''}
                  onChange={(e) =>
                    setSecretValues((prev) => ({ ...prev, [field]: e.target.value }))
                  }
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                />
              </label>
            ))}

            <label className="sm:col-span-2 flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={verifySsl}
                onChange={(e) => setVerifySsl(e.target.checked)}
              />
              <span>Verify TLS Certificate</span>
            </label>

            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Integration</Button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <p className="text-sm text-muted">Loading integrations...</p>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Plug className="h-8 w-8" />}
          title="No integrations configured"
          description="Enable only the homelab integrations you actually use."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item) => (
            <Card
              key={item.id}
              title={item.name}
              subtitle={`${item.adapter_type} · ${item.base_url}`}
              action={
                <Badge
                  variant={
                    !item.enabled
                      ? 'neutral'
                      : item.last_health_status === 'healthy'
                        ? 'ok'
                        : item.last_health_status === 'unhealthy'
                          ? 'error'
                          : 'warn'
                  }
                >
                  {!item.enabled ? 'Disabled' : item.last_health_status}
                </Badge>
              }
            >
              <div className="space-y-3 text-xs text-muted">
                <div className="flex flex-wrap gap-1.5">
                  <span>Secrets stored:</span>
                  {item.secret_keys_set.length > 0 ? (
                    item.secret_keys_set.map((k) => (
                      <Badge key={k} variant="accent">
                        {k}
                      </Badge>
                    ))
                  ) : (
                    <span>none</span>
                  )}
                </div>
                {item.last_health_message && (
                  <p className="text-text/80">{item.last_health_message}</p>
                )}
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
                  {canOperate && (
                    <Button variant="secondary" onClick={() => handleTest(item)} className="px-3 py-1.5 text-xs">
                      <Activity className="h-3.5 w-3.5" />
                      <span>Test</span>
                    </Button>
                  )}
                  {canManage && (
                    <>
                      <Button variant="secondary" onClick={() => handleToggle(item)} className="px-3 py-1.5 text-xs">
                        <Power className="h-3.5 w-3.5" />
                        <span>{item.enabled ? 'Disable' : 'Enable'}</span>
                      </Button>
                      <Button variant="secondary" onClick={() => setEditing(item)} className="px-3 py-1.5 text-xs">
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        variant="danger"
                        aria-label={`Delete integration ${item.name}`}
                        onClick={() => handleDelete(item)}
                        className="px-3 py-1.5 text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
