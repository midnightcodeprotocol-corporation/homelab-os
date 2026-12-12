/**
 * Which physical machine a catalog service runs on.
 *
 * The value is stored in the free-form `metadata` bag (key `machine`) so the
 * catalog stays compatible with older rows and no schema migration is needed.
 */
export type MachineKind = 'stb' | 'pve-node-1' | 'pve-node-2' | 'external' | 'unknown';

export interface MachineDefinition {
  value: MachineKind;
  /** Full label shown in the selector and badge. */
  label: string;
  /** Compact label for dense cards. */
  short: string;
  /** Hardware / address hint shown in the selector. */
  detail: string;
}

export const MACHINES: MachineDefinition[] = [
  {
    value: 'stb',
    label: 'STB',
    short: 'STB',
    detail: 'Amlogic S905X · 192.168.1.3',
  },
  {
    value: 'pve-node-1',
    label: 'PVE Node 1',
    short: 'Node 1',
    detail: 'Proxmox VE · 192.168.1.10',
  },
  {
    value: 'pve-node-2',
    label: 'PVE Node 2',
    short: 'Node 2',
    detail: 'Proxmox VE · cluster node (planned)',
  },
  {
    value: 'external',
    label: 'External',
    short: 'External',
    detail: 'Off-site or non-lab hardware',
  },
];

const UNKNOWN: MachineDefinition = {
  value: 'unknown',
  label: 'Unassigned',
  short: '—',
  detail: 'Choose the machine in Edit Service',
};

export function isMachineKind(value: string | undefined | null): value is MachineKind {
  return !!value && MACHINES.some((m) => m.value === value);
}

/** Resolve the machine for a service, falling back to its IP address. */
export function resolveMachine(item: {
  metadata?: Record<string, string> | null;
  ip_address?: string | null;
}): MachineDefinition {
  const stored = item.metadata?.machine;
  if (isMachineKind(stored)) {
    return MACHINES.find((m) => m.value === stored) as MachineDefinition;
  }

  // Legacy rows without an explicit choice: derive a sensible default.
  const ip = (item.ip_address ?? '').trim();
  if (ip === '192.168.1.3') return MACHINES[0];
  if (ip.startsWith('192.168.1.')) return MACHINES[1];

  return UNKNOWN;
}

/** Merge a machine choice into an existing metadata bag. */
export function withMachine(
  metadata: Record<string, string> | undefined,
  machine: MachineKind,
): Record<string, string> {
  const next = { ...(metadata ?? {}) };
  if (machine === 'unknown') {
    delete next.machine;
  } else {
    next.machine = machine;
  }
  return next;
}
