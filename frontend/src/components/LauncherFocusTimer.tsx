import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';

const DEFAULT_SECONDS = 25 * 60;

export function LauncherFocusTimer() {
  const [secondsLeft, setSecondsLeft] = useState(DEFAULT_SECONDS);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const progress = ((DEFAULT_SECONDS - secondsLeft) / DEFAULT_SECONDS) * 100;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (progress / 100) * circumference;

  return (
    <div className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between text-xs font-semibold text-[color:var(--launcher-fg)]">
        <div className="flex items-center gap-2">
          <Timer className="h-3.5 w-3.5 text-accent" />
          <span>Focus Timer</span>
        </div>
        <span className="text-[10px] font-mono text-[color:var(--launcher-fg)]/60">25m</span>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="relative h-20 w-20 flex items-center justify-center shrink-0">
          <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
            <circle
              cx="40"
              cy="40"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="5"
            />
            <circle
              cx="40"
              cy="40"
              r={radius}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500"
            />
          </svg>
          <span className="absolute text-sm font-bold font-mono tabular-nums text-[color:var(--launcher-fg)]">
            {mins}:{secs}
          </span>
        </div>

        <div className="flex flex-col gap-1.5 flex-1">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-accent/20 border border-accent/40 px-3 py-1.5 text-xs font-medium text-text hover:bg-accent/30 cursor-pointer transition-colors"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{running ? 'Pause' : 'Start'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(DEFAULT_SECONDS);
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[color:var(--launcher-fg)]/5 border border-[color:var(--launcher-fg)]/10 px-3 py-1.5 text-xs text-[color:var(--launcher-fg)]/75 hover:text-[color:var(--launcher-fg)] hover:bg-[color:var(--launcher-fg)]/10 cursor-pointer transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
}
