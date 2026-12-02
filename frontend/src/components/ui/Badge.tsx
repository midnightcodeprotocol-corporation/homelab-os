import type { ReactNode } from 'react';

type BadgeVariant = 'neutral' | 'ok' | 'warn' | 'error' | 'accent';

const STYLES: Record<BadgeVariant, string> = {
  neutral: 'border-border bg-surface-elevated text-muted',
  ok: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
  warn: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
  error: 'border-rose-500/30 bg-rose-500/15 text-rose-300',
  accent: 'border-accent/30 bg-accent/15 text-accent',
};

export function Badge({
  children,
  variant = 'neutral',
}: {
  children: ReactNode;
  variant?: BadgeVariant;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${STYLES[variant]}`}
    >
      {children}
    </span>
  );
}
