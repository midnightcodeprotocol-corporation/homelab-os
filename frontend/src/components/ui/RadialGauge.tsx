interface RadialGaugeProps {
  value: number | null | undefined;
  label: string;
  size?: number;
}

export function RadialGauge({ value, label, size = 76 }: RadialGaugeProps) {
  const pct = value != null ? Math.max(0, Math.min(100, value)) : 0;
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  const strokeColor =
    pct >= 85
      ? 'var(--color-status-critical)'
      : pct >= 65
        ? 'var(--color-status-warning)'
        : 'var(--color-accent)';

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg className="-rotate-90" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--color-border)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-500 ease-out"
          />
        </svg>
        <span className="absolute text-xs font-bold font-telemetry tabular-nums text-text">
          {value != null ? `${Math.round(pct)}%` : '—'}
        </span>
      </div>
      <span className="text-[10px] font-mono uppercase tracking-wider text-muted">{label}</span>
    </div>
  );
}
