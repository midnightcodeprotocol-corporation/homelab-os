import { useEffect, useState, type FormEvent } from 'react';
import { Hexagon, KeyRound, Lock } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { submitLogin } from '../services/api';
import type { UserProfile } from '../types/system';

interface LoginPageProps {
  onLogin: (user: UserProfile) => void;
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [oidc, setOidc] = useState<{ enabled: boolean; provider_name: string }>({
    enabled: false,
    provider_name: 'Pocket ID',
  });

  useEffect(() => {
    fetch('/api/v1/auth/oidc/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.enabled === 'boolean') setOidc(d);
      })
      .catch(() => {});
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await submitLogin({ username: username.trim(), password });
      onLogin(user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg pro-grid-surface text-text flex items-center justify-center p-4 relative overflow-hidden">
      <div
        className="pointer-events-none absolute -top-32 right-1/4 h-72 w-72 rounded-full opacity-15 blur-3xl"
        style={{ background: 'var(--color-accent)' }}
        aria-hidden="true"
      />
      <div className="tactile-card animate-bento-rise relative w-full max-w-md rounded-3xl p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-2xl bg-accent/15 text-accent border border-accent/30">
            <Hexagon className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-text">Homelab OS</h1>
              <Badge variant="accent">v3.3.1</Badge>
            </div>
            <p className="text-xs text-muted mt-0.5">Sign in to your control center</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 status-banner-error rounded-xl px-4 py-3 text-sm" role="alert" aria-live="polite">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-text">Username</span>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm text-text focus:outline-none focus:border-accent"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-text">Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm text-text focus:outline-none focus:border-accent"
            />
          </label>
          <Button type="submit" disabled={submitting} className="w-full py-2.5">
            <Lock className="h-4 w-4" />
            <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
          </Button>
        </form>

        {oidc.enabled && (
          <div className="mt-4 pt-4 border-t border-border">
            <a
              href="/api/v1/auth/oidc/login"
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-elevated py-2.5 text-sm font-medium text-text hover:border-accent/50 transition-colors"
            >
              <KeyRound className="h-4 w-4 text-accent" />
              <span>Sign in with {oidc.provider_name}</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
