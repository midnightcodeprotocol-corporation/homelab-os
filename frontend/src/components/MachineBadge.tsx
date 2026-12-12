import { Cloud, Server, Tv, HelpCircle } from 'lucide-react';
import { resolveMachine, type MachineKind } from '../utils/machine';

interface MachineBadgeProps {
  metadata?: Record<string, string> | null;
  ipAddress?: string | null;
  /** `full` shows the label, `compact` shows the short label. */
  variant?: 'full' | 'compact';
}

function MachineIcon({ kind, className }: { kind: MachineKind; className?: string }) {
  switch (kind) {
    case 'stb':
      return <Tv className={className} aria-hidden="true" />;
    case 'pve-node-1':
    case 'pve-node-2':
      return <Server className={className} aria-hidden="true" />;
    case 'external':
      return <Cloud className={className} aria-hidden="true" />;
    default:
      return <HelpCircle className={className} aria-hidden="true" />;
  }
}

/** Small badge that tells the operator which machine hosts this service. */
export function MachineBadge({ metadata, ipAddress, variant = 'full' }: MachineBadgeProps) {
  const machine = resolveMachine({ metadata, ip_address: ipAddress });
  const text = variant === 'compact' ? machine.short : machine.label;

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-2 py-0.5 text-[11px] font-medium text-muted"
      title={machine.detail}
      aria-label={`Runs on ${machine.label} (${machine.detail})`}
    >
      <MachineIcon kind={machine.value} className="h-3 w-3 shrink-0" />
      <span>{text}</span>
    </span>
  );
}
