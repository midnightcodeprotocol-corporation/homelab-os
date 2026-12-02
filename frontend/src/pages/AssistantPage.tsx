import { useState, type FormEvent } from 'react';
import { Bot, Send, ShieldAlert } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { askAssistant } from '../services/api';
import type { UserProfile } from '../types/system';

export function AssistantPage({ user }: { user: UserProfile }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<
    Array<{ q: string; a: string; sources: string[] }>
  >([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAsk(e: FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setBusy(true);
    setError(null);
    const q = question.trim();
    try {
      const res = await askAssistant(q, user.csrf_token);
      setHistory((prev) => [{ q, a: res.answer, sources: res.sources }, ...prev]);
      setQuestion('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Assistant request failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-2.5">
        <Bot className="h-6 w-6 text-accent" />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Infrastructure Assistant</h1>
          <p className="text-sm text-muted">
            Read-only status summarizer and runbook finder. Never executes privileged operations.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-surface-elevated/60 p-3.5 text-xs text-muted flex items-center gap-2.5">
        <ShieldAlert className="h-4 w-4 text-accent shrink-0" />
        <span>
          Read-only mode enforced: the assistant inspects live hosts, services, and runbooks but
          cannot modify infrastructure.
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200">
          {error}
        </div>
      )}

      <Card>
        <form onSubmit={handleAsk} className="flex gap-2">
          <input
            type="text"
            required
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about host health, down services, or backup runbooks..."
            className="flex-1 rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm focus:outline-none focus:border-accent"
          />
          <Button type="submit" disabled={busy || !question.trim()}>
            <Send className="h-4 w-4" />
            <span>{busy ? 'Thinking...' : 'Ask'}</span>
          </Button>
        </form>
      </Card>

      <div className="space-y-4">
        {history.map((item, idx) => (
          <Card
            key={idx}
            title={item.q}
            action={
              <div className="flex gap-1">
                {item.sources.map((s) => (
                  <Badge key={s} variant="neutral">
                    {s}
                  </Badge>
                ))}
              </div>
            }
          >
            <pre className="whitespace-pre-wrap font-sans text-sm text-text/90 leading-relaxed">
              {item.a}
            </pre>
          </Card>
        ))}
      </div>
    </div>
  );
}
