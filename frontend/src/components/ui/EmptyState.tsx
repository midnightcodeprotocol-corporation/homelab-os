import type { ReactNode } from 'react';

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-8 px-4 rounded-xl border border-dashed border-border bg-bg/40" role="status">
      {icon && <div className="mb-2 text-muted">{icon}</div>}
      <p className="text-sm font-medium text-text">{title}</p>
      <p className="text-xs text-muted mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
