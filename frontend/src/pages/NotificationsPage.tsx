import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bell, Check, Plus, Power, Send, Trash2 } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import {
  createNotificationChannel,
  deleteNotificationChannel,
  dispatchNotification,
  fetchNotificationChannels,
  fetchNotificationEvents,
  markNotificationRead,
  toggleNotificationChannel,
  type NotificationChannel,
  type NotificationEvent,
} from '../services/api';
import type { UserProfile } from '../types/system';

export function NotificationsPage({ user }: { user: UserProfile }) {
  const [channels, setChannels] = useState<NotificationChannel[]>([]);
  const [events, setEvents] = useState<NotificationEvent[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [provider, setProvider] = useState<'web' | 'gotify' | 'telegram'>('web');
  const [gotifyUrl, setGotifyUrl] = useState('');
  const [gotifyToken, setGotifyToken] = useState('');
  const [tgChatId, setTgChatId] = useState('');
  const [tgBotToken, setTgBotToken] = useState('');

  const [testTitle, setTestTitle] = useState('Homelab OS Test Alert');
  const [testMessage, setTestMessage] = useState('Notification pipeline verification.');

  const canManage = user.role === 'owner' || user.role === 'admin';
  const canOperate = canManage || user.role === 'operator';

  const load = useCallback(async () => {
    try {
      const [ch, ev] = await Promise.all([
        fetchNotificationChannels(),
        fetchNotificationEvents(),
      ]);
      setChannels(ch);
      setEvents(ev);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications');
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchNotificationChannels(), fetchNotificationEvents()])
      .then(([ch, ev]) => {
        if (!active) return;
        setChannels(ch);
        setEvents(ev);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load notifications');
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCreateChannel(e: FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setError(null);
    const config: Record<string, unknown> = {};
    const secrets: Record<string, string> = {};
    if (provider === 'gotify') {
      config.url = gotifyUrl.trim();
      secrets.app_token = gotifyToken.trim();
    } else if (provider === 'telegram') {
      config.chat_id = tgChatId.trim();
      secrets.bot_token = tgBotToken.trim();
    }
    try {
      await createNotificationChannel(
        { name: name.trim(), provider, enabled: true, config, secrets },
        user.csrf_token,
      );
      setShowAdd(false);
      setName('');
      setGotifyUrl('');
      setGotifyToken('');
      setTgChatId('');
      setTgBotToken('');
      setNotice('Notification channel added.');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add channel');
    }
  }

  async function handleDispatch(e: FormEvent) {
    e.preventDefault();
    if (!canOperate) return;
    setError(null);
    try {
      const res = await dispatchNotification(
        { title: testTitle.trim(), message: testMessage.trim(), severity: 'info' },
        user.csrf_token,
      );
      setNotice(`Dispatched to ${res.dispatched} enabled channel(s).`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Dispatch failed');
    }
  }

  const unreadCount = events.filter((e) => !e.is_read).length;

  return (
    <div className="space-y-6">
      <section className="tactile-card pro-grid-surface animate-bento-rise relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <Badge variant="accent">Alerts</Badge>
              <span className="text-xs font-telemetry text-muted">
                {channels.length} channels · {unreadCount} unread
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-text">Notifications</h1>
            <p className="text-sm text-muted mt-1">
              Configure Gotify, Telegram, and Web notification channels and view alert history.
            </p>
          </div>
          {canManage && (
            <Button onClick={() => setShowAdd((v) => !v)}>
              <Plus className="h-4 w-4" />
              <span>Add Channel</span>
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
        <Card title="Add Notification Channel">
          <form onSubmit={handleCreateChannel} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Channel Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Provider</span>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as 'web' | 'gotify' | 'telegram')}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              >
                <option value="web">Web Notification Feed</option>
                <option value="gotify">Gotify</option>
                <option value="telegram">Telegram Bot</option>
              </select>
            </label>
            {provider === 'gotify' && (
              <>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">Gotify URL</span>
                  <input
                    type="url"
                    required
                    value={gotifyUrl}
                    onChange={(e) => setGotifyUrl(e.target.value)}
                    placeholder="http://192.168.1.21:8080"
                    className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">App Token</span>
                  <input
                    type="password"
                    required
                    value={gotifyToken}
                    onChange={(e) => setGotifyToken(e.target.value)}
                    className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                  />
                </label>
              </>
            )}
            {provider === 'telegram' && (
              <>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">Chat ID</span>
                  <input
                    type="text"
                    required
                    value={tgChatId}
                    onChange={(e) => setTgChatId(e.target.value)}
                    className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">Bot Token</span>
                  <input
                    type="password"
                    required
                    value={tgBotToken}
                    onChange={(e) => setTgBotToken(e.target.value)}
                    className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                  />
                </label>
              </>
            )}
            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Channel</Button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Configured Channels">
          {channels.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-6 w-6" />}
              title="No channels"
              description="Add a Web, Gotify, or Telegram channel."
            />
          ) : (
            <div className="space-y-3">
              {channels.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-elevated/60 p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm">{c.name}</span>
                      <Badge variant={c.enabled ? 'ok' : 'neutral'}>{c.provider}</Badge>
                    </div>
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="secondary"
                        aria-label={`${c.enabled ? 'Disable' : 'Enable'} channel ${c.name}`}
                        onClick={() =>
                          void toggleNotificationChannel(c.id, user.csrf_token).then(load)
                        }
                        className="px-2.5 py-1 text-xs"
                      >
                        <Power className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="danger"
                        aria-label={`Delete channel ${c.name}`}
                        onClick={() =>
                          void deleteNotificationChannel(c.id, user.csrf_token).then(load)
                        }
                        className="px-2.5 py-1 text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        {canOperate && (
          <Card title="Send Test Notification">
            <form onSubmit={handleDispatch} className="space-y-3">
              <input
                type="text"
                required
                value={testTitle}
                onChange={(e) => setTestTitle(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm"
              />
              <textarea
                rows={3}
                required
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg p-3 text-sm"
              />
              <Button type="submit">
                <Send className="h-4 w-4" />
                <span>Send to Enabled Channels</span>
              </Button>
            </form>
          </Card>
        )}
      </div>

      <Card title="Notification History">
        {events.length === 0 ? (
          <EmptyState title="No notifications yet" description="Events will appear here." />
        ) : (
          <div className="space-y-2">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-border bg-surface-elevated/50 p-3 text-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{ev.title}</span>
                    <Badge variant={ev.status === 'sent' ? 'ok' : 'error'}>{ev.channel_name}</Badge>
                    {!ev.is_read && <Badge variant="accent">New</Badge>}
                  </div>
                  <p className="text-xs text-muted mt-1">{ev.message}</p>
                </div>
                {!ev.is_read && (
                  <Button
                    variant="ghost"
                    aria-label={`Mark "${ev.title}" as read`}
                    onClick={() => void markNotificationRead(ev.id, user.csrf_token).then(load)}
                    className="px-2 py-1 text-xs"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
