import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Play, Plus, Power, Trash2, Workflow } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import {
  createAutomationRule,
  deleteAutomationRule,
  fetchAutomationExecutions,
  fetchAutomationRules,
  runAutomationRule,
  toggleAutomationRule,
  type AutomationExecution,
  type AutomationRule,
} from '../services/api';
import type { UserProfile } from '../types/system';

export function AutomationPage({ user }: { user: UserProfile }) {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [executions, setExecutions] = useState<AutomationExecution[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [triggerType, setTriggerType] = useState<'manual' | 'schedule' | 'webhook'>('manual');
  const [intervalMinutes, setIntervalMinutes] = useState(60);
  const [actionType, setActionType] = useState<
    'probe_services' | 'collect_metrics' | 'send_notification' | 'wake_node'
  >('probe_services');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [notificationTitle, setNotificationTitle] = useState('Automation alert');
  const [notificationMessage, setNotificationMessage] = useState('An automation rule was triggered.');
  const [notificationSeverity, setNotificationSeverity] = useState<'info' | 'warning' | 'critical'>('info');
  const [wakeNodeName, setWakeNodeName] = useState('');

  const canManage = user.role === 'owner' || user.role === 'admin';
  const canOperate = canManage || user.role === 'operator';

  const load = useCallback(async () => {
    try {
      const [r, ex] = await Promise.all([fetchAutomationRules(), fetchAutomationExecutions()]);
      setRules(r);
      setExecutions(ex);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load automation');
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAutomationRules(), fetchAutomationExecutions()])
      .then(([r, ex]) => {
        if (!active) return;
        setRules(r);
        setExecutions(ex);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load automation');
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setError(null);
    try {
      await createAutomationRule(
        {
          name: name.trim(),
          enabled: true,
          trigger_type: triggerType,
          interval_minutes: intervalMinutes,
          action_type: actionType,
           action_config:
             actionType === 'send_notification'
               ? {
                   title: notificationTitle.trim(),
                   message: notificationMessage.trim(),
                   severity: notificationSeverity,
                 }
               : actionType === 'wake_node'
                 ? { node_name: wakeNodeName.trim() }
                 : {},
          runbook_slug: '',
           webhook_secret: triggerType === 'webhook' ? webhookSecret.trim() : '',
        },
        user.csrf_token,
      );
      setShowAdd(false);
      setName('');
      setWebhookSecret('');
      setWakeNodeName('');
      setNotice('Automation rule created.');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create rule');
    }
  }

  async function handleRun(rule: AutomationRule) {
    if (!canOperate) return;
    setError(null);
    try {
      const res = await runAutomationRule(rule.id, user.csrf_token);
      setNotice(`Rule "${rule.name}" executed: ${res.status} (${res.detail}).`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Execution failed');
    }
  }

  const enabledRules = rules.filter((r) => r.enabled).length;

  return (
    <div className="space-y-6">
      <section className="tactile-card pro-grid-surface animate-bento-rise relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Badge variant="accent">Workflows</Badge>
              <span className="text-xs font-telemetry text-muted">
                {enabledRules}/{rules.length} active rules
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-text">Automation</h1>
            <p className="text-sm text-muted mt-1">
              Allowlisted scheduled, manual, and webhook workflows with execution history.
            </p>
          </div>
          {canManage && (
            <Button onClick={() => setShowAdd((v) => !v)}>
              <Plus className="h-4 w-4" />
              <span>New Rule</span>
            </Button>
          )}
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
        <Card title="Create Automation Rule">
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Rule Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Trigger Type</span>
              <select
                value={triggerType}
                onChange={(e) =>
                  setTriggerType(e.target.value as 'manual' | 'schedule' | 'webhook')
                }
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              >
                <option value="manual">Manual</option>
                <option value="schedule">Scheduled Interval</option>
                <option value="webhook">Webhook</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Allowlisted Action</span>
              <select
                value={actionType}
                onChange={(e) =>
                  setActionType(
                    e.target.value as
                      | 'probe_services'
                      | 'collect_metrics'
                      | 'send_notification'
                      | 'wake_node',
                  )
                }
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              >
                <option value="probe_services">Probe All Services</option>
                <option value="collect_metrics">Collect Host Metrics</option>
                <option value="send_notification">Send Notification</option>
                <option value="wake_node">Wake Node (WoL)</option>
              </select>
            </label>
            {triggerType === 'schedule' && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">Interval (minutes)</span>
                <input
                  type="number"
                  min={1}
                  max={10080}
                  value={intervalMinutes}
                  onChange={(e) => setIntervalMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                />
              </label>
            )}
            {triggerType === 'webhook' && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">Webhook Secret</span>
                <input
                  type="password"
                  required
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                />
              </label>
            )}
            {actionType === 'send_notification' && (
              <>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">Notification Title</span>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={notificationTitle}
                    onChange={(e) => setNotificationTitle(e.target.value)}
                    className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">Severity</span>
                  <select
                    value={notificationSeverity}
                    onChange={(e) => setNotificationSeverity(e.target.value as typeof notificationSeverity)}
                    className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                  >
                    <option value="info">Info</option>
                    <option value="warning">Warning</option>
                    <option value="critical">Critical</option>
                  </select>
                </label>
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-medium text-muted">Notification Message</span>
                  <textarea
                    required
                    maxLength={2000}
                    rows={3}
                    value={notificationMessage}
                    onChange={(e) => setNotificationMessage(e.target.value)}
                    className="w-full rounded-xl border border-border bg-bg p-3 text-sm"
                  />
                </label>
              </>
            )}
            {actionType === 'wake_node' && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">Power Node Name</span>
                <input
                  type="text"
                  required
                  maxLength={128}
                  value={wakeNodeName}
                  onChange={(e) => setWakeNodeName(e.target.value)}
                  placeholder="Exact configured power node name"
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                />
              </label>
            )}
            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
              <Button type="submit">Create Rule</Button>
            </div>
          </form>
        </Card>
      )}

      {rules.length === 0 ? (
        <EmptyState
          icon={<Workflow className="h-8 w-8" />}
          title="No automation rules"
          description="Create safe allowlisted workflows for probing, metrics collection, or alerts."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {rules.map((r) => (
            <Card
              key={r.id}
              title={r.name}
              subtitle={`${r.trigger_type} → ${r.action_type}`}
              action={<Badge variant={r.enabled ? 'ok' : 'neutral'}>{r.enabled ? 'Enabled' : 'Disabled'}</Badge>}
            >
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-mono text-muted">/{r.slug}</span>
                <div className="flex items-center gap-1.5">
                  {canOperate && (
                    <Button
                      variant="secondary"
                      disabled={!r.enabled}
                      onClick={() => void handleRun(r)}
                      className="px-2.5 py-1 text-xs"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Run</span>
                    </Button>
                  )}
                  {canManage && (
                    <>
                      <Button
                        variant="secondary"
                        aria-label={`${r.enabled ? 'Disable' : 'Enable'} rule ${r.name}`}
                        onClick={() => void toggleAutomationRule(r.id, user.csrf_token).then(load)}
                        className="px-2.5 py-1 text-xs"
                      >
                        <Power className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="danger"
                        aria-label={`Delete rule ${r.name}`}
                        onClick={() => void deleteAutomationRule(r.id, user.csrf_token).then(load)}
                        className="px-2.5 py-1 text-xs"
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

      {executions.length > 0 && (
        <Card title="Execution History">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-muted border-b border-border">
                <tr>
                  <th className="py-2 pr-4">Rule</th>
                  <th className="py-2 pr-4">Trigger</th>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {executions.map((ex) => (
                  <tr key={ex.id}>
                    <td className="py-2 pr-4 font-medium">{ex.rule_name}</td>
                    <td className="py-2 pr-4 font-mono text-xs">{ex.trigger_source}</td>
                    <td className="py-2 pr-4 text-muted">{ex.actor}</td>
                    <td className="py-2 pr-4">
                      <Badge variant={ex.status === 'success' ? 'ok' : 'error'}>{ex.status}</Badge>
                    </td>
                    <td className="py-2 text-xs text-muted">{ex.detail}</td>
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
