import { useEffect, useState, type FormEvent } from 'react';
import { Hexagon, KeyRound, Lock } from 'lucide-react';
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
    <div className="min-h-screen bg-bg text-text flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-xl bg-accent/15 text-accent border border-accent/30">
            <Hexagon className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">Homelab OS</h1>
            <p className="text-xs text-muted">Sign in to your control center</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Username</span>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm focus:outline-none focus:border-accent"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm focus:outline-none focus:border-accent"
            />
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-accent text-bg font-semibold py-2.5 text-sm hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            <Lock className="h-4 w-4" />
            <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
          </button>
        </form>

        {oidc.enabled && (
          <div className="mt-4 pt-4 border-t border-border">
            <a
              href="/api/v1/auth/oidc/login"
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-elevated py-2.5 text-sm font-medium hover:border-accent/50 transition-colors"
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
