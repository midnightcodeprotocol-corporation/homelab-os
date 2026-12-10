import type { ReactNode } from 'react';

type BadgeVariant = 'neutral' | 'ok' | 'warn' | 'error' | 'accent';

const STYLES: Record<BadgeVariant, string> = {
  neutral: 'border-border bg-surface-elevated text-muted',
  ok: 'status-banner-ok',
  warn: 'status-banner-warn',
  error: 'status-banner-error',
  accent: 'border-accent/35 bg-accent/15 text-accent',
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
      className={`ui-badge ui-badge-${variant} inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${STYLES[variant]}`}
    >
      {children}
    </span>
  );
}
