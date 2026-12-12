import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';
import { Archive, Download, FileUp, Pencil, Plus, RotateCcw, Save, ShieldCheck, X } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import {
  createAdminUser,
  exportBackup,
  fetchAdminUsers,
  fetchAuditLogs,
  fetchBackups,
  fetchDiagnostics,
  downloadBackupUrl,
  restoreBackup,
  uploadBackup,
  updateAdminUser,
  type AdminUser,
  type AuditLogItem,
} from '../services/api';
import type { UserProfile } from '../types/system';

export function AdminPage({ user }: { user: UserProfile }) {
  const [tab, setTab] = useState<'users' | 'backups' | 'audit' | 'diag'>('users');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [backups, setBackups] = useState<Array<{ filename: string; size_bytes: number }>>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [diag, setDiag] = useState<{
    version: string;
    environment: string;
    database_backend: string;
    registered_adapters: string[];
    counts: Record<string, number>;
  } | null>(null);

  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('viewer');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [editRole, setEditRole] = useState('viewer');
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  const isAdmin = user.role === 'owner' || user.role === 'admin';

  const load = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [u, b, l, d] = await Promise.all([
        fetchAdminUsers(),
        fetchBackups(),
        fetchAuditLogs(),
        fetchDiagnostics(),
      ]);
      setUsers(u);
      setBackups(b);
      setLogs(l);
      setDiag(d);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data');
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    Promise.all([
      fetchAdminUsers(),
      fetchBackups(),
      fetchAuditLogs(),
      fetchDiagnostics(),
    ])
      .then(([u, b, l, d]) => {
        if (!active) return;
        setUsers(u);
        setBackups(b);
        setLogs(l);
        setDiag(d);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load admin data');
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <Card title="Admin Panel">
        <p className="status-banner-warn rounded-xl p-3.5 text-sm">
          Administrator or Owner role is required to access the Admin Panel.
        </p>
      </Card>
    );
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await createAdminUser(
        { username: newUsername.trim(), password: newPassword, role: newRole },
        user.csrf_token,
      );
      setNewUsername('');
      setNewPassword('');
      setNotice('User created.');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create user');
    }
  }

  function startEditUser(target: AdminUser) {
    setEditingUserId(target.id);
    setEditRole(target.role);
    setEditActive(target.is_active);
    setEditPassword('');
    setError(null);
  }

  function cancelEditUser() {
    setEditingUserId(null);
    setEditPassword('');
  }

  async function handleUpdateUser(e: FormEvent, target: AdminUser) {
    e.preventDefault();
    if (savingUser) return;
    setSavingUser(true);
    setError(null);
    try {
      await updateAdminUser(
        target.id,
        {
          role: editRole,
          is_active: editActive,
          ...(editPassword ? { password: editPassword } : {}),
        },
        user.csrf_token,
      );
      setNotice(`Account "${target.username}" updated.`);
      cancelEditUser();
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update user');
    } finally {
      setSavingUser(false);
    }
  }

  async function handleToggleUser(target: AdminUser) {
    setError(null);
    try {
      await updateAdminUser(target.id, { is_active: !target.is_active }, user.csrf_token);
      setNotice(`Account "${target.username}" ${target.is_active ? 'disabled' : 'enabled'}.`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update user');
    }
  }

  async function handleExport() {
    setError(null);
    try {
      const res = await exportBackup(user.csrf_token);
      setNotice(`Backup exported: ${res.filename}`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Export failed');
    }
  }

  async function handleRestore(filename: string) {
    if (!window.confirm(`Restore configuration from ${filename}? A pre-restore backup will be created.`)) {
      return;
    }
    setError(null);
    try {
      const res = await restoreBackup(filename, user.csrf_token);
      setNotice(`Restored from ${filename} (pre-restore backup: ${res.pre_restore_backup}).`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Restore failed');
    }
  }

  async function handleUpload(file: File) {
    setError(null);
    try {
      const result = await uploadBackup(file, user.csrf_token);
      setNotice(`Backup uploaded: ${result.filename}`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Backup upload failed');
    }
  }

  return (
    <div className="space-y-6">
      <section className="tactile-card pro-grid-surface animate-bento-rise relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="rounded-2xl border border-border bg-surface-elevated p-2.5 text-accent">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Badge variant="accent">{user.role}</Badge>
                <span className="text-xs font-telemetry text-muted">
                  {users.length} users · {backups.length} backups
                </span>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-text">Admin Panel</h1>
              <p className="text-sm text-muted mt-0.5">Users &amp; roles, backups, audit logs, and diagnostics.</p>
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Admin sections">
        {(
          [
            ['users', 'Users & Roles'],
            ['backups', 'Backup & Restore'],
            ['audit', 'Audit Logs'],
            ['diag', 'Diagnostics'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`rounded-xl px-4 py-2 text-sm cursor-pointer transition-colors ${
              tab === id
                ? 'glow-active-nav text-text font-medium'
                : 'tactile-card text-muted hover:text-text'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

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

      {tab === 'users' && (
        <div className="space-y-6">
          <Card title="Create User">
            <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                minLength={3}
                placeholder="Username"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                className="rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Password (min 8)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                className="rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              >
                <option value="viewer">Viewer</option>
                <option value="operator">Operator</option>
                <option value="admin">Administrator</option>
                {user.role === 'owner' && <option value="owner">Owner</option>}
              </select>
              <Button type="submit">
                <Plus className="h-4 w-4" />
                <span>Add User</span>
              </Button>
            </form>
          </Card>

          <Card title="Accounts">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-muted border-b border-border">
                  <tr>
                    <th className="py-2 pr-4">Username</th>
                    <th className="py-2 pr-4">Role</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {users.map((u) => {
                    const isEditing = editingUserId === u.id;
                    const canEdit = u.role !== 'owner' || user.role === 'owner';
                    const canToggle = canEdit && !(u.id === user.id && u.is_active);
                    return (
                      <Fragment key={u.id}>
                        <tr className={isEditing ? 'bg-surface-elevated/40' : undefined}>
                          <td className="py-2.5 pr-4 font-medium">{u.username}</td>
                          <td className="py-2.5 pr-4">
                            <Badge variant="accent">{u.role}</Badge>
                          </td>
                          <td className="py-2.5 pr-4">
                            <Badge variant={u.is_active ? 'ok' : 'error'}>
                              {u.is_active ? 'Active' : 'Disabled'}
                            </Badge>
                          </td>
                          <td className="py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                variant="secondary"
                                onClick={() => (isEditing ? cancelEditUser() : startEditUser(u))}
                                disabled={!canEdit}
                                aria-expanded={isEditing}
                                title={canEdit ? undefined : 'Only an owner can edit an owner account'}
                                className="px-2.5 py-1 text-xs"
                              >
                                {isEditing ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                                <span>{isEditing ? 'Cancel' : 'Edit'}</span>
                              </Button>
                              <Button
                                variant="secondary"
                                onClick={() => void handleToggleUser(u)}
                                disabled={!canToggle}
                                title={
                                  !canEdit
                                    ? 'Only an owner can modify an owner account'
                                    : u.id === user.id && u.is_active
                                      ? 'You cannot disable your own account'
                                      : undefined
                                }
                                className="px-2.5 py-1 text-xs"
                              >
                                {u.is_active ? 'Disable' : 'Enable'}
                              </Button>
                            </div>
                          </td>
                        </tr>
                        {isEditing && (
                          <tr>
                            <td colSpan={4} className="pb-4 pt-1">
                              <form
                                onSubmit={(e) => void handleUpdateUser(e, u)}
                                className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-bg/50 p-3.5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_auto]"
                                aria-label={`Edit account ${u.username}`}
                              >
                                <label className="text-xs font-medium text-muted">
                                  Role
                                  <select
                                    value={editRole}
                                    onChange={(e) => setEditRole(e.target.value)}
                                    className="mt-1 w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text"
                                  >
                                    <option value="viewer">Viewer</option>
                                    <option value="operator">Operator</option>
                                    <option value="admin">Administrator</option>
                                    {user.role === 'owner' && <option value="owner">Owner</option>}
                                  </select>
                                </label>
                                <label className="text-xs font-medium text-muted">
                                  Status
                                  <select
                                    value={editActive ? 'active' : 'disabled'}
                                    onChange={(e) => setEditActive(e.target.value === 'active')}
                                    className="mt-1 w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text"
                                  >
                                    <option value="active">Active</option>
                                    <option value="disabled" disabled={u.id === user.id}>
                                      Disabled
                                    </option>
                                  </select>
                                </label>
                                <label className="text-xs font-medium text-muted">
                                  New password
                                  <input
                                    type="password"
                                    value={editPassword}
                                    onChange={(e) => setEditPassword(e.target.value)}
                                    minLength={8}
                                    maxLength={128}
                                    autoComplete="new-password"
                                    placeholder="Leave blank to keep current"
                                    className="mt-1 w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-text"
                                  />
                                </label>
                                <div className="flex items-end gap-2">
                                  <Button type="submit" disabled={savingUser} className="px-3 py-2 text-xs">
                                    <Save className="h-3.5 w-3.5" />
                                    <span>{savingUser ? 'Saving…' : 'Save'}</span>
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={cancelEditUser}
                                    className="px-3 py-2 text-xs"
                                  >
                                    Cancel
                                  </Button>
                                </div>
                                <p className="text-[11px] text-muted sm:col-span-2 lg:col-span-4">
                                  Password must be at least 8 characters. Resetting another account's password ends its
                                  active sessions.
                                </p>
                              </form>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'backups' && (
        <Card
          title="Configuration Backups"
          subtitle="Non-secret snapshots stored in data/backups/"
           action={
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm font-medium cursor-pointer hover:border-accent">
                <FileUp className="h-4 w-4" />
                <span>Import Backup</span>
                <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) void handleUpload(file); e.target.value = ''; }} />
              </label>
              <Button onClick={() => void handleExport()}>
                <Download className="h-4 w-4" />
                <span>Export Backup</span>
              </Button>
            </div>
          }
        >
          <div className="space-y-2">
            {backups.map((b) => (
              <div
                key={b.filename}
                className="flex items-center justify-between rounded-xl border border-border bg-surface-elevated/60 px-3.5 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2.5 font-mono text-xs">
                  <Archive className="h-4 w-4 text-accent" />
                  <span>{b.filename}</span>
                  <span className="text-muted">({b.size_bytes} B)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <a href={downloadBackupUrl(b.filename)} download={b.filename} className="inline-flex items-center gap-1 rounded-xl border border-border px-2.5 py-1 text-xs text-muted hover:text-text">
                    <Download className="h-3.5 w-3.5" /> Download
                  </a>
                  <Button variant="secondary" onClick={() => void handleRestore(b.filename)} className="px-2.5 py-1 text-xs">
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restore</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'audit' && (
        <Card title="Audit Log">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-muted border-b border-border">
                <tr>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2 pr-4">Action</th>
                  <th className="py-2 pr-4">Target</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-4 font-medium">{l.actor}</td>
                    <td className="py-2 pr-4 font-mono text-xs">{l.action}</td>
                    <td className="py-2 pr-4 text-xs text-muted">{l.target}</td>
                    <td className="py-2">
                      <Badge variant={l.status === 'success' ? 'ok' : 'error'}>{l.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'diag' && diag && (
        <Card title="System Diagnostics" subtitle="Secret-free runtime summary">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl bg-surface-elevated/60 p-3">
              <div className="text-xs text-muted">Version</div>
              <div className="font-mono font-semibold mt-1">{diag.version}</div>
            </div>
            <div className="rounded-xl bg-surface-elevated/60 p-3">
              <div className="text-xs text-muted">Database</div>
              <div className="font-mono font-semibold uppercase mt-1">{diag.database_backend}</div>
            </div>
            <div className="rounded-xl bg-surface-elevated/60 p-3">
              <div className="text-xs text-muted">Adapters</div>
              <div className="font-mono font-semibold mt-1">{diag.registered_adapters.length}</div>
            </div>
            {Object.entries(diag.counts).map(([k, v]) => (
              <div key={k} className="rounded-xl bg-surface-elevated/60 p-3">
                <div className="text-xs text-muted capitalize">{k.replace('_', ' ')}</div>
                <div className="font-mono font-semibold mt-1">{v}</div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
