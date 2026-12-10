interface SegmentedBarProps {
  value: number | null | undefined;
  segments?: number;
  label?: string;
}

export function SegmentedBar({ value, segments = 10, label }: SegmentedBarProps) {
  const pct = value != null ? Math.max(0, Math.min(100, value)) : 0;
  const filledCount = value != null ? Math.round((pct / 100) * segments) : 0;

  const activeColor =
    pct >= 85
      ? 'bg-[var(--color-status-critical)] shadow-[0_0_8px_rgba(239,68,68,0.45)]'
      : pct >= 65
        ? 'bg-[var(--color-status-warning)]'
        : 'bg-accent shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent)_40%,transparent)]';

  return (
    <div
      className="flex items-center gap-1"
      role="progressbar"
      aria-label={label}
      aria-valuenow={value != null ? Math.round(pct) : undefined}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {Array.from({ length: segments }, (_, idx) => {
        const active = idx < filledCount;
        return (
          <span
            key={idx}
            className={`h-2 flex-1 rounded-full transition-colors duration-300 ${
              active ? activeColor : 'bg-surface-elevated border border-border/70'
            }`}
          />
        );
      })}
    </div>
  );
}
