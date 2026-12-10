import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Plus, Save, Star, Trash2, X } from 'lucide-react';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import {
  createLauncherShortcut,
  deleteLauncherShortcut,
  fetchLauncherShortcuts,
  reorderLauncherShortcuts,
  updateLauncherShortcut,
} from '../services/api';
import type {
  LauncherShortcut,
  LauncherShortcutPayload,
  UserProfile,
} from '../types/system';
import { resolveCatalogIcon } from '../utils/icon';

interface LauncherShortcutManagerProps {
  user: UserProfile;
}

interface ShortcutForm {
  title: string;
  url: string;
  ip_address: string;
  category: string;
  icon_type: 'lucide' | 'favicon' | 'upload' | 'letter';
  icon_value: string;
  is_favorite: boolean;
  open_in_new_tab: boolean;
}

const EMPTY_FORM: ShortcutForm = {
  title: '',
  url: 'http://',
  ip_address: '',
  category: 'Infrastructure',
  icon_type: 'favicon',
  icon_value: '',
  is_favorite: false,
  open_in_new_tab: true,
};

function formFromShortcut(item: LauncherShortcut): ShortcutForm {
  return {
    title: item.title,
    url: item.url,
    ip_address: item.ip_address,
    category: item.category,
    icon_type: item.icon_type,
    icon_value: item.icon_value,
    is_favorite: item.is_favorite,
    open_in_new_tab: item.open_in_new_tab,
  };
}

function iconUrl(item: LauncherShortcut): string | null {
  if (item.icon_type === 'letter' || !item.icon_value.trim()) return null;
  return resolveCatalogIcon(item.icon_value);
}

export function LauncherShortcutManager({ user }: LauncherShortcutManagerProps) {
  const [items, setItems] = useState<LauncherShortcut[]>([]);
  const [form, setForm] = useState<ShortcutForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canManage = user.role === 'owner' || user.role === 'admin' || user.role === 'operator';
  const categories = useMemo(
    () => Array.from(new Set(items.map((item) => item.category).filter(Boolean))),
    [items],
  );

  async function load() {
    setLoading(true);
    try {
      setItems(await fetchLauncherShortcuts());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load App Hub shortcuts');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchLauncherShortcuts()
      .then((data) => {
        if (!active) return;
        setItems(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load App Hub shortcuts');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function openCreate() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setShowForm(true);
    setMessage(null);
    setError(null);
  }

  function openEdit(item: LauncherShortcut) {
    setEditingId(item.id);
    setForm(formFromShortcut(item));
    setShowForm(true);
    setMessage(null);
    setError(null);
  }

  function payload(): LauncherShortcutPayload {
    return {
      title: form.title.trim(),
      url: form.url.trim(),
      ip_address: form.ip_address.trim(),
      category: form.category.trim() || 'Other',
      icon_type: form.icon_type,
      icon_value: form.icon_value.trim(),
      is_favorite: form.is_favorite,
      open_in_new_tab: form.open_in_new_tab,
    };
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canManage) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const next = editingId === null
        ? await createLauncherShortcut(payload(), user.csrf_token)
        : await updateLauncherShortcut(editingId, payload(), user.csrf_token);
      setItems((current) => editingId === null
        ? [...current, next].sort((a, b) => a.sort_order - b.sort_order)
        : current.map((item) => (item.id === next.id ? next : item)));
      setShowForm(false);
      setMessage(editingId === null ? 'Shortcut created.' : 'Shortcut updated.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save shortcut');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: LauncherShortcut) {
    if (!canManage || !window.confirm(`Delete shortcut "${item.title}"?`)) return;
    try {
      await deleteLauncherShortcut(item.id, user.csrf_token);
      setItems((current) => current.filter((candidate) => candidate.id !== item.id));
      setMessage('Shortcut deleted.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete shortcut');
    }
  }

  async function move(item: LauncherShortcut, direction: -1 | 1) {
    if (!canManage) return;
    const index = items.findIndex((candidate) => candidate.id === item.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    setItems(next);
    try {
      await reorderLauncherShortcuts(next.map((candidate) => candidate.id), user.csrf_token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reorder shortcuts');
      await load();
    }
  }

  async function toggleFavorite(item: LauncherShortcut) {
    if (!canManage) return;
    try {
      const updated = await updateLauncherShortcut(item.id, { is_favorite: !item.is_favorite }, user.csrf_token);
      setItems((current) => current.map((candidate) => candidate.id === updated.id ? updated : candidate));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update favorite');
    }
  }

  return (
    <Card
      title="App Hub Shortcuts"
      subtitle="Personal links for dashboards, hypervisors, storage, and network tools"
      action={canManage ? <Button onClick={openCreate}><Plus className="h-4 w-4" /> Add Shortcut</Button> : undefined}
    >
      <div className="space-y-4">
        {message && <p className="status-banner-ok rounded-xl p-3 text-xs" role="status" aria-live="polite">{message}</p>}
        {error && <p className="status-banner-error rounded-xl p-3 text-xs" role="alert" aria-live="polite">{error}</p>}

        {showForm && canManage && (
          <form onSubmit={(event) => void handleSubmit(event)} className="rounded-2xl border border-accent/30 bg-accent/5 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">{editingId === null ? 'New shortcut' : 'Edit shortcut'}</h3>
                <p className="text-xs text-muted mt-0.5">URLs are validated by the backend before they are stored.</p>
              </div>
              <button type="button" onClick={() => setShowForm(false)} aria-label="Close shortcut editor" className="text-muted hover:text-text cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs"><span className="text-muted">Title</span><input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm" /></label>
              <label className="space-y-1 text-xs"><span className="text-muted">Category</span><input list="shortcut-categories" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm" /><datalist id="shortcut-categories">{categories.map((category) => <option key={category} value={category} />)}</datalist></label>
              <label className="space-y-1 text-xs sm:col-span-2"><span className="text-muted">URL</span><input required type="url" value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm font-mono" /></label>
              <label className="space-y-1 text-xs"><span className="text-muted">IP or host label</span><input value={form.ip_address} onChange={(event) => setForm({ ...form, ip_address: event.target.value })} placeholder="192.168.1.20" className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm font-mono" /></label>
              <label className="space-y-1 text-xs"><span className="text-muted">Icon style</span><select value={form.icon_type} onChange={(event) => setForm({ ...form, icon_type: event.target.value as ShortcutForm['icon_type'] })} className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"><option value="favicon">Dashboard icon</option><option value="lucide">Named icon</option><option value="letter">First letter</option><option value="upload">Image URL</option></select></label>
              {form.icon_type !== 'letter' && <label className="space-y-1 text-xs sm:col-span-2"><span className="text-muted">Icon name or URL</span><input value={form.icon_value} onChange={(event) => setForm({ ...form, icon_value: event.target.value })} placeholder="proxmox or https://.../icon.png" className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm" /></label>}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={form.is_favorite} onChange={(event) => setForm({ ...form, is_favorite: event.target.checked })} className="accent-[var(--color-accent)]" /> Favorite</label>
              <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={form.open_in_new_tab} onChange={(event) => setForm({ ...form, open_in_new_tab: event.target.checked })} className="accent-[var(--color-accent)]" /> Open in new tab</label>
              <div className="ml-auto flex gap-2"><Button type="button" variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button><Button type="submit" disabled={saving}><Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Shortcut'}</Button></div>
            </div>
          </form>
        )}

        {loading ? <p className="text-sm text-muted">Loading shortcuts...</p> : items.length === 0 ? <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted">No personal shortcuts yet. Add the first tool you use every day.</div> : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {items.map((item, index) => {
              const image = iconUrl(item);
              return <div key={item.id} className="group flex items-center gap-3 rounded-2xl border border-border/70 bg-bg/40 p-3 hover:border-accent/40 transition-colors">
                <div className="h-10 w-10 shrink-0 rounded-xl bg-white/10 flex items-center justify-center overflow-hidden">{image ? <img src={image} alt="" className="h-6 w-6 object-contain" /> : <span className="font-semibold text-accent">{item.title.charAt(0).toUpperCase()}</span>}</div>
                <a href={item.url} target={item.open_in_new_tab ? '_blank' : undefined} rel={item.open_in_new_tab ? 'noopener noreferrer' : undefined} className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{item.title}</p><p className="truncate text-[11px] text-muted">{item.category}{item.ip_address ? ` · ${item.ip_address}` : ''}</p></a>
                {canManage && <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100"><button type="button" onClick={() => void toggleFavorite(item)} aria-label={`Favorite ${item.title}`} className={`rounded-lg p-1.5 cursor-pointer ${item.is_favorite ? 'text-[var(--color-status-warn-text)]' : 'text-muted hover:text-text'}`}><Star className="h-3.5 w-3.5" fill={item.is_favorite ? 'currentColor' : 'none'} /></button><button type="button" disabled={index === 0} onClick={() => void move(item, -1)} aria-label="Move shortcut up" className="rounded-lg p-1.5 text-muted hover:text-text disabled:opacity-30 cursor-pointer"><ArrowUp className="h-3.5 w-3.5" /></button><button type="button" disabled={index === items.length - 1} onClick={() => void move(item, 1)} aria-label="Move shortcut down" className="rounded-lg p-1.5 text-muted hover:text-text disabled:opacity-30 cursor-pointer"><ArrowDown className="h-3.5 w-3.5" /></button><button type="button" onClick={() => openEdit(item)} className="rounded-lg px-2 py-1 text-[11px] text-muted hover:text-text cursor-pointer">Edit</button><button type="button" onClick={() => void handleDelete(item)} aria-label={`Delete ${item.title}`} className="rounded-lg p-1.5 text-muted hover:text-[var(--color-status-error-text)] cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button></div>}
                {!canManage && <ExternalLink className="h-3.5 w-3.5 text-muted" />}
              </div>;
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
