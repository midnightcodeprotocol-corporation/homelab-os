import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BookOpen, History, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import {
  createRunbook,
  deleteRunbook,
  fetchRunbookRevisions,
  fetchRunbooks,
  updateRunbook,
  type RunbookItem,
} from '../services/api';
import type { UserProfile } from '../types/system';

export function RunbooksPage({ user }: { user: UserProfile }) {
  const [items, setItems] = useState<RunbookItem[]>([]);
  const [selected, setSelected] = useState<RunbookItem | null>(null);
  const [revisions, setRevisions] = useState<
    Array<{ id: number; edited_by: string; content: string; created_at: string }>
  >([]);
  const [showRevs, setShowRevs] = useState(false);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Operations');
  const [tagsText, setTagsText] = useState('');
  const [content, setContent] = useState('');

  const canWrite = ['owner', 'admin', 'operator'].includes(user.role);
  const canDelete = ['owner', 'admin'].includes(user.role);

  const load = useCallback(async (q = search) => {
    try {
      const list = await fetchRunbooks(q);
      setItems(list);
      setSelected((prev) => (prev ? list.find((x) => x.slug === prev.slug) ?? null : null));
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load runbooks');
    }
  }, [search]);

  useEffect(() => {
    let active = true;
    fetchRunbooks('')
      .then((list) => {
        if (!active) return;
        setItems(list);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load runbooks');
      });
    return () => {
      active = false;
    };
  }, []);

  function startCreate() {
    setCreating(true);
    setEditing(false);
    setShowRevs(false);
    setTitle('');
    setCategory('Operations');
    setTagsText('');
    setContent('# Runbook Title\n\n## Steps\n- [ ] Step 1\n- [ ] Step 2\n');
  }

  function startEdit(rb: RunbookItem) {
    setCreating(false);
    setEditing(true);
    setShowRevs(false);
    setTitle(rb.title);
    setCategory(rb.category);
    setTagsText(rb.tags.join(', '));
    setContent(rb.content);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!canWrite) return;
    setError(null);
    const payload = {
      title: title.trim(),
      category: category.trim() || 'General',
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      content,
    };
    try {
      let saved: RunbookItem;
      if (creating) {
        saved = await createRunbook(payload, user.csrf_token);
      } else if (selected) {
        saved = await updateRunbook(selected.slug, payload, user.csrf_token);
      } else {
        return;
      }
      setCreating(false);
      setEditing(false);
      setSelected(saved);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  }

  async function handleDelete(rb: RunbookItem) {
    if (!canDelete || !window.confirm(`Delete runbook "${rb.title}"?`)) return;
    try {
      await deleteRunbook(rb.slug, user.csrf_token);
      setSelected(null);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  async function handleToggleRevisions(rb: RunbookItem) {
    if (showRevs) {
      setShowRevs(false);
      return;
    }
    try {
      setRevisions(await fetchRunbookRevisions(rb.slug));
      setShowRevs(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load revisions');
    }
  }

  return (
    <div className="space-y-6">
      <section className="tactile-card pro-grid-surface animate-bento-rise relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Badge variant="accent">Docs</Badge>
              <span className="text-xs font-telemetry text-muted">{items.length} runbooks</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-text">Runbooks</h1>
            <p className="text-sm text-muted mt-1">
              Operational procedures, checklists, and revision history.
            </p>
          </div>
          {canWrite && (
            <Button onClick={startCreate}>
              <Plus className="h-4 w-4" />
              <span>New Runbook</span>
            </Button>
          )}
        </div>
      </section>

      {error && (
        <div className="status-banner-error rounded-xl p-3.5 text-sm" role="alert" aria-live="polite">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-3">
          <div className="relative">
            <Search className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                void load(e.target.value);
              }}
              placeholder="Search runbooks..."
              className="w-full rounded-xl border border-border bg-surface pl-9 pr-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-2">
            {items.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-6 w-6" />}
                title="No runbooks"
                description="Create your first operational runbook."
              />
            ) : (
              items.map((rb) => (
                <button
                  key={rb.slug}
                  type="button"
                  onClick={() => {
                    setSelected(rb);
                    setCreating(false);
                    setEditing(false);
                    setShowRevs(false);
                  }}
                  className={`w-full text-left rounded-xl p-3.5 transition-colors cursor-pointer ${
                    selected?.slug === rb.slug
                      ? 'glow-active-nav'
                      : 'tactile-card tactile-card-interactive'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-sm truncate">{rb.title}</span>
                    {rb.tasks_total > 0 && (
                      <Badge variant="neutral">
                        {rb.tasks_done}/{rb.tasks_total}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-muted">
                    <span>{rb.category}</span>
                    {rb.tags.slice(0, 2).map((t) => (
                      <Badge key={t} variant="neutral">
                        {t}
                      </Badge>
                    ))}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-2">
          {creating || editing ? (
            <Card title={creating ? 'New Runbook' : 'Edit Runbook'}>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">Title</span>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">Category</span>
                    <input
                      type="text"
                      required
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">Tags (comma-separated)</span>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">Markdown Content</span>
                  <textarea
                    rows={12}
                    required
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    className="w-full rounded-xl border border-border bg-bg p-3 text-xs font-mono"
                  />
                </label>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setCreating(false);
                      setEditing(false);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit">Save Runbook</Button>
                </div>
              </form>
            </Card>
          ) : selected ? (
            <Card
              title={selected.title}
              subtitle={`${selected.category} · Updated by ${selected.author}`}
              action={
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    onClick={() => void handleToggleRevisions(selected)}
                    className="px-2.5 py-1.5 text-xs"
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>History</span>
                  </Button>
                  {canWrite && (
                    <Button
                      variant="secondary"
                      onClick={() => startEdit(selected)}
                      className="px-2.5 py-1.5 text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                  )}
                  {canDelete && (
                    <Button
                      variant="danger"
                      onClick={() => void handleDelete(selected)}
                      className="px-2.5 py-1.5 text-xs"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              }
            >
              {showRevs ? (
                <div className="space-y-3">
                  <h3 className="text-xs uppercase tracking-wider text-muted">Revision History</h3>
                  {revisions.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-border bg-surface-elevated/50 p-3 text-xs"
                    >
                      <div className="flex justify-between text-muted mb-1">
                        <span>Edited by {r.edited_by}</span>
                        <span>{new Date(r.created_at).toLocaleString()}</span>
                      </div>
                      <pre className="whitespace-pre-wrap font-mono text-[11px] text-text/80 max-h-32 overflow-y-auto">
                        {r.content}
                      </pre>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  className="max-w-none text-sm text-text leading-relaxed space-y-2 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-semibold [&_pre]:bg-bg [&_pre]:p-3 [&_pre]:rounded-xl [&_pre]:border [&_pre]:border-border [&_code]:font-mono [&_code]:bg-surface-elevated [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_a]:text-accent [&_a]:underline [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                  dangerouslySetInnerHTML={{ __html: selected.html }}
                />
              )}
            </Card>
          ) : (
            <EmptyState
              icon={<BookOpen className="h-8 w-8" />}
              title="Select a runbook"
              description="Choose a runbook from the left or create a new one."
            />
          )}
        </div>
      </div>
    </div>
  );
}
