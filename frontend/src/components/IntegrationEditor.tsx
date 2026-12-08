import { useState, type FormEvent } from 'react';
import { Activity, Eye, EyeOff, Save, X } from 'lucide-react';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { patchIntegration, testIntegration } from '../services/api';
import type { AdapterDescriptor, IntegrationConfig, IntegrationPatch, UserProfile } from '../types/system';

interface IntegrationEditorProps {
  item: IntegrationConfig;
  adapter?: AdapterDescriptor;
  user: UserProfile;
  onClose: () => void;
  onSaved: (item: IntegrationConfig) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

export function IntegrationEditor({ item, adapter, user, onClose, onSaved, onNotice, onError }: IntegrationEditorProps) {
  const [name, setName] = useState(item.name);
  const [baseUrl, setBaseUrl] = useState(item.base_url);
  const [verifySsl, setVerifySsl] = useState(item.verify_ssl);
  const [pollInterval, setPollInterval] = useState(item.poll_interval_sec);
  const [timeoutSeconds, setTimeoutSeconds] = useState(item.timeout_seconds);
  const [cacheTtl, setCacheTtl] = useState(item.cache_ttl_seconds);
  const [config, setConfig] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(item.config).map(([key, value]) => [key, String(value ?? '')])),
  );
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  function payload(): IntegrationPatch {
    const suppliedSecrets = Object.fromEntries(
      Object.entries(secrets).filter(([, value]) => value.trim().length > 0),
    );
    return {
      name: name.trim(),
      base_url: baseUrl.trim(),
      verify_ssl: verifySsl,
      poll_interval_sec: pollInterval,
      timeout_seconds: timeoutSeconds,
      cache_ttl_seconds: cacheTtl,
      config,
      ...(Object.keys(suppliedSecrets).length > 0 ? { secrets: suppliedSecrets } : {}),
    };
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const updated = await patchIntegration(item.id, payload(), user.csrf_token);
      onSaved(updated);
      onNotice(`${updated.name} saved. Existing secrets were preserved when fields were left blank.`);
      onClose();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to update integration');
    } finally {
      setSaving(false);
    }
  }

  async function handleDraftTest() {
    setTesting(true);
    try {
      const result = await testIntegration(item.id, user.csrf_token, payload());
      onNotice(`${result.name}: ${result.status} (${result.message})`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Draft connection test failed');
    } finally {
      setTesting(false);
    }
  }

  return (
    <Card title={`Edit ${item.name}`} subtitle={`${item.adapter_type} · draft changes are not saved by Test`} action={<button type="button" onClick={onClose} aria-label="Close integration editor" className="text-muted hover:text-text cursor-pointer"><X className="h-4 w-4" /></button>}>
      <form onSubmit={(event) => void handleSave(event)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="space-y-1 text-xs"><span className="text-muted">Display name</span><input required value={name} onChange={(event) => setName(event.target.value)} className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm" /></label>
        <label className="space-y-1 text-xs"><span className="text-muted">Base URL</span><input required type="url" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm font-mono" /></label>
        <div className="grid grid-cols-3 gap-3 sm:col-span-2">
          <label className="space-y-1 text-xs"><span className="text-muted">Poll seconds</span><input type="number" min="4" max="3600" value={pollInterval} onChange={(event) => setPollInterval(Number(event.target.value))} className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm" /></label>
          <label className="space-y-1 text-xs"><span className="text-muted">Timeout</span><input type="number" min="1" max="30" step="0.5" value={timeoutSeconds} onChange={(event) => setTimeoutSeconds(Number(event.target.value))} className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm" /></label>
          <label className="space-y-1 text-xs"><span className="text-muted">Cache seconds</span><input type="number" min="5" max="3600" value={cacheTtl} onChange={(event) => setCacheTtl(Number(event.target.value))} className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm" /></label>
        </div>
        <label className="sm:col-span-2 inline-flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={verifySsl} onChange={(event) => setVerifySsl(event.target.checked)} className="accent-[var(--color-accent)]" /> Verify TLS certificate</label>

        {adapter?.config_fields.filter((field) => field !== 'mappings').map((field) => (
          <label key={field} className="space-y-1 text-xs"><span className="text-muted">{field}</span><input value={config[field] ?? ''} onChange={(event) => setConfig({ ...config, [field]: event.target.value })} className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm" /></label>
        ))}
        {adapter?.secret_fields.map((field) => {
          const visible = showSecrets[field] ?? false;
          const isSet = item.secret_keys_set.includes(field);
          return <label key={field} className="space-y-1 text-xs"><span className="text-muted">{field} {isSet ? '(stored; blank preserves it)' : '(optional)'}</span><span className="flex items-center gap-2"><input type={visible ? 'text' : 'password'} value={secrets[field] ?? ''} onChange={(event) => setSecrets({ ...secrets, [field]: event.target.value })} placeholder={isSet ? '••••••••' : ''} className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm" /><button type="button" onClick={() => setShowSecrets({ ...showSecrets, [field]: !visible })} aria-label={visible ? `Hide ${field}` : `Show ${field}`} className="rounded-lg p-2 text-muted hover:text-text cursor-pointer">{visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></span></label>;
        })}

        <div className="sm:col-span-2 flex flex-wrap justify-end gap-2 border-t border-border/60 pt-4"><Button type="button" variant="secondary" onClick={() => void handleDraftTest()} disabled={testing}><Activity className="h-4 w-4" /> {testing ? 'Testing...' : 'Test Draft'}</Button><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={saving}><Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Changes'}</Button></div>
      </form>
    </Card>
  );
}
