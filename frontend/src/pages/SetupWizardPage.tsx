import { useState, type FormEvent } from 'react';
import { Hexagon, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import { submitSetup } from '../services/api';
import type { UserProfile } from '../types/system';

interface SetupWizardPageProps {
  defaultTimezone: string;
  onComplete: (user: UserProfile) => void;
}

export function SetupWizardPage({ defaultTimezone, onComplete }: SetupWizardPageProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [setupToken, setSetupToken] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [timezone, setTimezone] = useState(defaultTimezone || 'Asia/Jakarta');
  const [language, setLanguage] = useState('en');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const user = await submitSetup({
        setup_token: setupToken.trim(),
        username: username.trim(),
        password,
        timezone: timezone.trim() || 'Asia/Jakarta',
        language,
      });
      onComplete(user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Setup failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg text-text flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-xl bg-accent/15 text-accent border border-accent/30">
            <Hexagon className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">Homelab OS First Boot</h1>
            <p className="text-xs text-muted">Step {step} of 3 · Initial Secure Setup</p>
          </div>
        </div>

        <div className="flex gap-2 mb-6">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`h-1.5 flex-1 rounded-full ${n <= step ? 'bg-accent' : 'bg-surface-elevated'}`}
            />
          ))}
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-border bg-surface-elevated p-4 text-xs text-muted leading-relaxed">
                <KeyRound className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                <span>
                  Enter the one-time setup token generated in your server data directory
                  (<code className="font-mono text-text">data/setup.token</code>) or configured via{' '}
                  <code className="font-mono text-text">HOMELAB_BOOTSTRAP_TOKEN</code>.
                </span>
              </div>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">One-Time Setup Token</span>
                <input
                  type="password"
                  required
                  value={setupToken}
                  onChange={(e) => setSetupToken(e.target.value)}
                  placeholder="Paste setup token..."
                  className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm focus:outline-none focus:border-accent"
                />
              </label>
              <button
                type="button"
                disabled={setupToken.trim().length < 6}
                onClick={() => {
                  setError(null);
                  setStep(2);
                }}
                className="w-full rounded-xl bg-accent text-bg font-semibold py-2.5 text-sm hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                Continue
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-accent">
                <UserPlus className="h-4 w-4" />
                <span>Create Owner Account</span>
              </div>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">Username</span>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  pattern="^[A-Za-z0-9_.-]+$"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm focus:outline-none focus:border-accent"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">Password (min 8 characters)</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm focus:outline-none focus:border-accent"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">Confirm Password</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm focus:outline-none focus:border-accent"
                />
              </label>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex-1 rounded-xl border border-border bg-surface-elevated py-2.5 text-sm font-medium cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={!username.trim() || password.length < 8 || password !== confirmPassword}
                  onClick={() => {
                    setError(null);
                    setStep(3);
                  }}
                  className="flex-1 rounded-xl bg-accent text-bg font-semibold py-2.5 text-sm hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  Continue
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-accent">
                <ShieldCheck className="h-4 w-4" />
                <span>Regional Preferences &amp; Finalize</span>
              </div>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">Timezone</span>
                <input
                  type="text"
                  required
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm focus:outline-none focus:border-accent"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">Language</span>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm focus:outline-none focus:border-accent"
                >
                  <option value="en">English</option>
                  <option value="id">Bahasa Indonesia</option>
                </select>
              </label>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="flex-1 rounded-xl border border-border bg-surface-elevated py-2.5 text-sm font-medium cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 rounded-xl bg-accent text-bg font-semibold py-2.5 text-sm hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  {submitting ? 'Initializing...' : 'Complete Setup'}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
