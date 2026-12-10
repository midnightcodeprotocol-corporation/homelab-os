import { Calendar } from 'lucide-react';

export function LauncherMonthCalendar({ now }: { now: Date }) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const todayDate = now.getDate();

  const monthLabel = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: Array<number | null> = [];
  for (let i = 0; i < firstDay; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-semibold text-[color:var(--launcher-fg)]/75">
        <div className="flex items-center gap-2">
          <Calendar className="h-3.5 w-3.5 text-accent" />
          <span>{monthLabel}</span>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-[color:var(--launcher-fg)]/62">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px]">
        {cells.map((day, idx) =>
          day === null ? (
            <span key={idx} />
          ) : (
            <span
              key={idx}
              className={`h-6 w-6 mx-auto rounded-full flex items-center justify-center tabular-nums ${
                day === todayDate
                  ? 'bg-accent text-bg font-bold shadow-sm'
                  : 'text-[color:var(--launcher-fg)]/80 hover:bg-[color:var(--launcher-fg)]/10'
              }`}
            >
              {day}
            </span>
          ),
        )}
      </div>
    </div>
  );
}
