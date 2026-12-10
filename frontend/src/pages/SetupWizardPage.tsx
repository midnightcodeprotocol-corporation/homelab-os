import { useEffect, useState, type FormEvent } from 'react';
import { Archive, ArrowRight, FileUp, Hexagon, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { SegmentedBar } from '../components/ui/SegmentedBar';
import { fetchSetupBackups, submitSetup, uploadSetupBackup } from '../services/api';
import type { UserProfile } from '../types/system';

interface SetupWizardPageProps {
  defaultTimezone: string;
  onComplete: (user: UserProfile) => void;
}

export function SetupWizardPage({ defaultTimezone, onComplete }: SetupWizardPageProps) {
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [firstTime, setFirstTime] = useState(true);
  const [backupFiles, setBackupFiles] = useState<Array<{ filename: string; size_bytes: number }>>([]);
  const [restoreFilename, setRestoreFilename] = useState('');
  const [backupUploadBusy, setBackupUploadBusy] = useState(false);
  const [setupToken, setSetupToken] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [timezone, setTimezone] = useState(defaultTimezone || 'Asia/Jakarta');
  const [language, setLanguage] = useState('en');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!firstTime) void fetchSetupBackups().then(setBackupFiles).catch(() => setBackupFiles([]));
  }, [firstTime]);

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
          first_time_user: firstTime,
          restore_backup_filename: firstTime || !restoreFilename ? null : restoreFilename,
          tutorial_enabled: firstTime,
      });
      if (!firstTime) {
        try { window.localStorage.setItem('homelab_os_tutorial_dismissed_v1', 'true'); } catch { /* browser storage is optional */ }
      } else {
        try {
          window.localStorage.removeItem('homelab_os_tutorial_dismissed_v1');
          window.localStorage.setItem('homelab_os_tutorial_pending_v1', 'true');
          window.dispatchEvent(new Event('homelab-tutorial-show'));
        } catch { /* browser storage is optional */ }
      }
      onComplete(user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Setup failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg pro-grid-surface text-text flex items-center justify-center p-4 relative overflow-hidden">
      <div
        className="pointer-events-none absolute -top-32 left-1/4 h-72 w-72 rounded-full opacity-15 blur-3xl"
        style={{ background: 'var(--color-accent)' }}
        aria-hidden="true"
      />
      <div className="tactile-card animate-bento-rise relative w-full max-w-lg rounded-3xl p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-5">
          <div className="p-2.5 rounded-2xl bg-accent/15 text-accent border border-accent/30">
            <Hexagon className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-text">Homelab OS First Boot</h1>
              <Badge variant="accent">Setup</Badge>
            </div>
            <p className="text-xs text-muted mt-0.5">
              {step === 0 ? 'Choose how to begin' : `Step ${step} of 3`} · Initial Secure Setup
            </p>
          </div>
        </div>

        <div className="mb-6">
          <SegmentedBar value={(step / 3) * 100} segments={3} label="Setup progress" />
        </div>

        {error && (
          <div className="mb-4 status-banner-error rounded-xl px-4 py-3 text-sm" role="alert" aria-live="polite">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <p className="text-lg font-semibold text-text">Welcome to Homelab OS</p>
                <p className="text-sm text-muted mt-1">Apakah ini pertama kali menggunakan, atau sudah pernah dan ingin merestore dari backup?</p>
              </div>
              <button type="button" onClick={() => { setFirstTime(true); setRestoreFilename(''); setStep(1); }} className="tactile-card tactile-card-interactive w-full rounded-2xl border-accent/45 bg-accent/10 p-4 text-left cursor-pointer">
                <div className="flex items-center justify-between"><div><p className="font-semibold text-text">Pertama kali menggunakan</p><p className="text-xs text-muted mt-1">Mulai dari awal dengan tampilan bersih dan tutorial interaktif.</p></div><ArrowRight className="h-4 w-4 text-accent" /></div>
              </button>
              <button type="button" onClick={() => { setFirstTime(false); setStep(1); }} className="tactile-card tactile-card-interactive w-full rounded-2xl p-4 text-left cursor-pointer">
                <div className="flex items-center justify-between"><div><p className="font-semibold text-text">Sudah pernah dan ingin merestore</p><p className="text-xs text-muted mt-1">Restore konfigurasi dari file backup, atau skip ke tampilan kosong tanpa tutorial.</p></div><Archive className="h-4 w-4 text-accent" /></div>
              </button>
              <button type="button" onClick={() => { setFirstTime(false); setRestoreFilename(''); setStep(1); }} className="w-full rounded-2xl border border-border/70 bg-transparent p-3.5 text-left hover:border-accent/50 cursor-pointer transition-colors">
                <div className="flex items-center justify-between"><div><p className="text-sm font-semibold text-text">Skip restore &amp; lanjutkan ke tampilan awal kosong</p><p className="text-xs text-muted mt-1">Lewati restore backup dan mulai tanpa tutorial pop-up.</p></div><ArrowRight className="h-4 w-4 text-muted" /></div>
              </button>
            </div>
          )}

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
              {!firstTime && (
                <div className="space-y-1.5">
                  <span className="text-sm font-medium">Restore backup (optional)</span>
                  <select value={restoreFilename} onChange={(e) => setRestoreFilename(e.target.value)} className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm">
                    <option value="">Continue without restore</option>
                    {backupFiles.map((backup) => <option key={backup.filename} value={backup.filename}>{backup.filename}</option>)}
                  </select>
                  <span className="text-xs text-muted">Backup hanya berisi konfigurasi non-secret.</span>
                  <label className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs font-medium cursor-pointer hover:border-accent">
                    <FileUp className="h-3.5 w-3.5" />
                    <span>{backupUploadBusy ? 'Importing backup…' : 'Choose backup from this computer'}</span>
                    <input type="file" accept="application/json,.json" disabled={backupUploadBusy} className="sr-only" onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (!file) return;
                      setBackupUploadBusy(true);
                      uploadSetupBackup(file).then(async ({ filename }) => {
                        const backups = await fetchSetupBackups();
                        setBackupFiles(backups);
                        setRestoreFilename(filename);
                      }).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Backup import failed')).finally(() => setBackupUploadBusy(false));
                    }} />
                  </label>
                </div>
              )}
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
              <Button
                type="button"
                disabled={setupToken.trim().length < 6}
                onClick={() => {
                  setError(null);
                  setStep(2);
                }}
                className="w-full py-2.5"
              >
                Continue
              </Button>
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
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setStep(1)}
                  className="flex-1 py-2.5"
                >
                  Back
                </Button>
                <Button
                  type="button"
                  disabled={!username.trim() || password.length < 8 || password !== confirmPassword}
                  onClick={() => {
                    setError(null);
                    setStep(3);
                  }}
                  className="flex-1 py-2.5"
                >
                  Continue
                </Button>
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
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setStep(2)}
                  className="flex-1 py-2.5"
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5"
                >
                  {submitting ? 'Initializing...' : 'Complete Setup'}
                </Button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
