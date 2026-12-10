import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  ListTodo,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
} from 'lucide-react';
import type { PlannerController } from '../hooks/usePlanner';
import type { PlannerTask, PlannerTaskStatus } from '../services/api';

const STATUS_LABELS: Record<PlannerTaskStatus, string> = {
  todo: 'To do',
  doing: 'In progress',
  done: 'Done',
};

const STATUS_ORDER: PlannerTaskStatus[] = ['todo', 'doing', 'done'];

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function toIsoDay(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseIsoDay(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

function formatDue(task: PlannerTask, todayIso: string): { label: string; tone: string } | null {
  if (!task.due_date) return null;
  if (task.due_date === todayIso) return { label: 'Today', tone: 'text-status-warning-ink' };
  if (task.due_date < todayIso) return { label: 'Overdue', tone: 'text-status-critical-ink' };
  return { label: task.due_date.slice(5).replace('-', '/'), tone: 'text-[color:var(--launcher-fg)]/60' };
}

function WidgetError({ controller }: { controller: PlannerController }) {
  if (!controller.error) return null;
  return (
    <p role="alert" className="text-[11px] text-[var(--color-status-error-text)]">
      {controller.error}
    </p>
  );
}

function QuickAdd({
  controller,
  dueDate,
  placeholder,
  status = 'todo',
}: {
  controller: PlannerController;
  dueDate?: string | null;
  placeholder: string;
  status?: PlannerTaskStatus;
}) {
  const [value, setValue] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    const title = value.trim();
    if (!title) return;
    const created = await controller.addTask({ title, due_date: dueDate ?? null, status });
    if (created) setValue('');
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-1.5">
      <input
        type="text"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        maxLength={200}
        aria-label={placeholder}
        className="min-w-0 flex-1 rounded-lg border border-[color:var(--launcher-fg)]/10 bg-[color:var(--launcher-fg)]/5 px-2 py-1.5 text-xs text-[color:var(--launcher-fg)] placeholder:text-[color:var(--launcher-fg)]/62 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
      />
      <button
        type="submit"
        disabled={controller.saving || !value.trim()}
        aria-label="Add task"
        className="rounded-lg border border-accent/40 bg-accent/20 p-1.5 text-[color:var(--launcher-fg)] disabled:opacity-40 cursor-pointer enabled:hover:bg-accent/30"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </form>
  );
}

function useToggledTasks(controller: PlannerController) {
  return {
    toggleDone: (task: PlannerTask) => {
      void controller.updateTask(task.id, { status: task.status === 'done' ? 'todo' : 'done' });
    },
  };
}

/* ----------------------------- Task list ----------------------------- */

export function PlannerTaskListWidget({ controller }: { controller: PlannerController }) {
  const { toggleDone } = useToggledTasks(controller);
  const [todayIso] = useState(() => toIsoDay(new Date()));
  const open = useMemo(
    () => controller.tasks.filter((task) => task.status !== 'done').slice(0, 6),
    [controller.tasks],
  );
  const doneCount = controller.tasks.filter((task) => task.status === 'done').length;

  return (
    <section className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5" aria-label="Task list">
      <div className="flex items-center justify-between text-xs font-semibold text-[color:var(--launcher-fg)]">
        <div className="flex items-center gap-2">
          <ListTodo className="h-3.5 w-3.5 text-accent" />
          <span>Task List</span>
        </div>
        <span className="text-[10px] font-mono text-[color:var(--launcher-fg)]/60">{open.length} open · {doneCount} done</span>
      </div>

      {controller.loading && open.length === 0 ? (
        <p className="text-xs text-[color:var(--launcher-fg)]/60">Loading tasks…</p>
      ) : open.length === 0 ? (
        <p className="text-xs text-[color:var(--launcher-fg)]/60">No open tasks. Add one below.</p>
      ) : (
        <ul className="space-y-1">
          {open.map((task) => {
            const due = formatDue(task, todayIso);
            return (
              <li key={task.id} className="group flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-[color:var(--launcher-fg)]/5">
                <button
                  type="button"
                  onClick={() => toggleDone(task)}
                  aria-label={`Mark ${task.title} as done`}
                  aria-pressed={false}
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[color:var(--launcher-fg)]/25 text-transparent hover:border-accent hover:text-accent cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <Check className="h-3 w-3" />
                </button>
                <span className="min-w-0 flex-1 truncate text-xs text-[color:var(--launcher-fg)]/90">{task.title}</span>
                {due && <span className={`shrink-0 text-[10px] font-medium ${due.tone}`}>{due.label}</span>}
                <button
                  type="button"
                  onClick={() => void controller.removeTask(task.id)}
                  aria-label={`Delete task ${task.title}`}
                  className="shrink-0 rounded p-0.5 text-[color:var(--launcher-fg)]/62 hover:text-[var(--color-status-error-text)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <QuickAdd controller={controller} placeholder="Add a task…" />
      <WidgetError controller={controller} />
    </section>
  );
}

/* ------------------------------ Kanban ------------------------------- */

export function PlannerKanbanWidget({ controller }: { controller: PlannerController }) {
  const columns = useMemo(
    () =>
      STATUS_ORDER.map((status) => ({
        status,
        tasks: controller.tasks.filter((task) => task.status === status),
      })),
    [controller.tasks],
  );

  function move(task: PlannerTask, direction: -1 | 1) {
    const index = STATUS_ORDER.indexOf(task.status);
    const next = STATUS_ORDER[index + direction];
    if (next) void controller.updateTask(task.id, { status: next });
  }

  return (
    <section className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5" aria-label="Kanban board">
      <div className="flex items-center justify-between text-xs font-semibold text-[color:var(--launcher-fg)]">
        <div className="flex items-center gap-2">
          <Columns3 className="h-3.5 w-3.5 text-accent" />
          <span>Kanban Board</span>
        </div>
        <span className="text-[10px] font-mono text-[color:var(--launcher-fg)]/60">{controller.tasks.length} tasks</span>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {columns.map(({ status, tasks }) => (
          <div key={status} className="min-w-0 rounded-xl bg-[color:var(--launcher-fg)]/5 p-1.5">
            <p className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-[color:var(--launcher-fg)]/60">
              <span className="truncate">{STATUS_LABELS[status]}</span>
              <span className="font-mono">{tasks.length}</span>
            </p>
            <ul className="space-y-1">
              {tasks.slice(0, 5).map((task) => (
                <li key={task.id} className="rounded-lg bg-black/20 px-1.5 py-1">
                  <p className="line-clamp-2 text-[11px] leading-snug text-[color:var(--launcher-fg)]/90">{task.title}</p>
                  <div className="mt-0.5 flex items-center justify-between gap-0.5">
                    <button
                      type="button"
                      onClick={() => move(task, -1)}
                      disabled={status === 'todo'}
                      aria-label={`Move ${task.title} to ${STATUS_LABELS[STATUS_ORDER[STATUS_ORDER.indexOf(status) - 1]] ?? ''}`}
                      className="rounded p-0.5 text-[color:var(--launcher-fg)]/60 enabled:hover:text-[color:var(--launcher-fg)] disabled:opacity-20 cursor-pointer disabled:cursor-default"
                    >
                      <ChevronLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void controller.removeTask(task.id)}
                      aria-label={`Delete task ${task.title}`}
                      className="rounded p-0.5 text-[color:var(--launcher-fg)]/62 hover:text-[var(--color-status-error-text)] cursor-pointer"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(task, 1)}
                      disabled={status === 'done'}
                      aria-label={`Move ${task.title} to ${STATUS_LABELS[STATUS_ORDER[STATUS_ORDER.indexOf(status) + 1]] ?? ''}`}
                      className="rounded p-0.5 text-[color:var(--launcher-fg)]/60 enabled:hover:text-[color:var(--launcher-fg)] disabled:opacity-20 cursor-pointer disabled:cursor-default"
                    >
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </div>
                </li>
              ))}
              {tasks.length === 0 && <li className="px-0.5 text-[10px] text-[color:var(--launcher-fg)]/62">Empty</li>}
            </ul>
          </div>
        ))}
      </div>

      <QuickAdd controller={controller} placeholder="Add a task…" />
      <WidgetError controller={controller} />
    </section>
  );
}

/* ----------------------------- Calendar ------------------------------ */

const WEEKDAYS = [
  { short: 'M', full: 'Monday' },
  { short: 'T', full: 'Tuesday' },
  { short: 'W', full: 'Wednesday' },
  { short: 'T', full: 'Thursday' },
  { short: 'F', full: 'Friday' },
  { short: 'S', full: 'Saturday' },
  { short: 'S', full: 'Sunday' },
];

export function PlannerCalendarWidget({ controller }: { controller: PlannerController }) {
  const [today] = useState(() => new Date());
  const [monthCursor, setMonthCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState(() => toIsoDay(today));

  const tasksByDay = useMemo(() => {
    const map = new Map<string, PlannerTask[]>();
    for (const task of controller.tasks) {
      if (!task.due_date) continue;
      const bucket = map.get(task.due_date) ?? [];
      bucket.push(task);
      map.set(task.due_date, bucket);
    }
    return map;
  }, [controller.tasks]);

  const cells = useMemo(() => {
    const first = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1);
    const lead = (first.getDay() + 6) % 7; // Monday-first grid
    const daysInMonth = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 0).getDate();
    const result: Array<{ iso: string; day: number; inMonth: boolean } | null> = [];
    for (let i = 0; i < lead; i += 1) result.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = toIsoDay(new Date(monthCursor.getFullYear(), monthCursor.getMonth(), day));
      result.push({ iso, day, inMonth: true });
    }
  return result;
  }, [monthCursor]);

  const selectedTasks = tasksByDay.get(selectedDay) ?? [];
  const todayIso = toIsoDay(today);
  const monthLabel = monthCursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const selectedLabel = parseIsoDay(selectedDay).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  return (
    <section className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5" aria-label="Planner calendar">
      <div className="flex items-center justify-between text-xs font-semibold text-[color:var(--launcher-fg)]">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-3.5 w-3.5 text-accent" />
          <span className="capitalize">{monthLabel}</span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1))}
            aria-label="Previous month"
            className="rounded p-0.5 text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setMonthCursor(new Date(today.getFullYear(), today.getMonth(), 1));
              setSelectedDay(todayIso);
            }}
            aria-label="Go to today"
            className="rounded px-1 text-[10px] text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1))}
            aria-label="Next month"
            className="rounded p-0.5 text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="sr-only">
        {WEEKDAYS.map(({ short, full }) => (
          <span key={full}>
            <span className="sr-only">{full}</span>
            <span aria-hidden="true">{short}</span>
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-[9px] uppercase text-[color:var(--launcher-fg)]/62" aria-hidden="true">
        {WEEKDAYS.map(({ short }) => (
          <span key={`short-${short}`}>{short}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((cell, index) =>
          cell ? (
            <button
              key={cell.iso}
              type="button"
              onClick={() => setSelectedDay(cell.iso)}
              aria-pressed={selectedDay === cell.iso}
              aria-label={`${cell.iso}${tasksByDay.has(cell.iso) ? `, ${tasksByDay.get(cell.iso)?.length} tasks` : ''}`}
              className={`relative flex h-6 items-center justify-center rounded text-[11px] tabular-nums cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 ${
                selectedDay === cell.iso
                  ? 'bg-accent/30 font-semibold text-[color:var(--launcher-fg)]'
                  : cell.iso === todayIso
                    ? 'border border-accent/50 text-[color:var(--launcher-fg)]'
                    : 'text-[color:var(--launcher-fg)]/75 hover:bg-[color:var(--launcher-fg)]/10'
              }`}
            >
              {cell.day}
              {tasksByDay.has(cell.iso) && (
                <span className="absolute bottom-0.5 h-0.5 w-0.5 rounded-full bg-accent" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span key={`blank-${index}`} aria-hidden="true" />
          ),
        )}
      </div>

      <div className="space-y-1 border-t border-[color:var(--launcher-fg)]/10 pt-2">
        <p className="text-[10px] font-medium text-[color:var(--launcher-fg)]/60">{selectedLabel}</p>
        {selectedTasks.length === 0 ? (
          <p className="text-[11px] text-[color:var(--launcher-fg)]/60">No tasks due.</p>
        ) : (
          <ul className="space-y-1">
            {selectedTasks.map((task) => (
              <li key={task.id} className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void controller.updateTask(task.id, { status: task.status === 'done' ? 'todo' : 'done' })}
                  aria-label={task.status === 'done' ? `Reopen ${task.title}` : `Complete ${task.title}`}
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border cursor-pointer ${
                    task.status === 'done'
                      ? 'border-[var(--color-status-ok-border)] bg-[var(--color-status-ok-bg)] text-[var(--color-status-ok-text)]'
                      : 'border-[color:var(--launcher-fg)]/25 text-transparent hover:border-accent'
                  }`}
                >
                  <Check className="h-3 w-3" />
                </button>
                <span className={`min-w-0 flex-1 truncate text-[11px] ${task.status === 'done' ? 'text-[color:var(--launcher-fg)]/62 line-through' : 'text-[color:var(--launcher-fg)]/85'}`}>
                  {task.title}
                </span>
              </li>
            ))}
          </ul>
        )}
        <QuickAdd controller={controller} dueDate={selectedDay} placeholder={`Add task on ${selectedDay}…`} />
      </div>
      <WidgetError controller={controller} />
    </section>
  );
}

/* ---------------------------- Focus timer ---------------------------- */

const DURATIONS = [
  { minutes: 5, label: '5m' },
  { minutes: 25, label: '25m' },
  { minutes: 50, label: '50m' },
];

export function PlannerFocusTimer({ controller }: { controller: PlannerController }) {
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(durationMinutes * 60);
  const [running, setRunning] = useState(false);
  const loggedRef = useRef(false);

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

  useEffect(() => {
    if (secondsLeft === 0 && !loggedRef.current) {
      loggedRef.current = true;
      void controller.logFocus(durationMinutes);
    }
  }, [secondsLeft, durationMinutes, controller]);

  function chooseDuration(minutes: number) {
    setRunning(false);
    setDurationMinutes(minutes);
    setSecondsLeft(minutes * 60);
    loggedRef.current = false;
  }

  function reset() {
    setRunning(false);
    setSecondsLeft(durationMinutes * 60);
    loggedRef.current = false;
  }

  const total = durationMinutes * 60;
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const progress = total > 0 ? ((total - secondsLeft) / total) * 100 : 0;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (progress / 100) * circumference;

  return (
    <section className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-3" aria-label="Focus timer">
      <div className="flex items-center justify-between text-xs font-semibold text-[color:var(--launcher-fg)]">
        <div className="flex items-center gap-2">
          <Timer className="h-3.5 w-3.5 text-accent" />
          <span>Focus Timer</span>
        </div>
        <span className="text-[10px] font-mono text-[color:var(--launcher-fg)]/60">
          {controller.focus.today_minutes}m today
        </span>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="relative h-20 w-20 shrink-0 flex items-center justify-center">
          <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
            <circle cx="40" cy="40" r={radius} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="5" />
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
          <span className="absolute text-sm font-bold font-mono tabular-nums text-[color:var(--launcher-fg)]" aria-live="off">
            {mins}:{secs}
          </span>
        </div>

        <div className="flex-1 flex flex-col gap-1.5">
          <div className="flex gap-1" role="group" aria-label="Timer duration">
            {DURATIONS.map((option) => (
              <button
                key={option.minutes}
                type="button"
                onClick={() => chooseDuration(option.minutes)}
                aria-pressed={durationMinutes === option.minutes}
                className={`flex-1 rounded-lg border px-1 py-0.5 text-[10px] cursor-pointer ${
                  durationMinutes === option.minutes
                    ? 'border-accent/50 bg-accent/20 text-[color:var(--launcher-fg)]'
                    : 'border-[color:var(--launcher-fg)]/10 bg-[color:var(--launcher-fg)]/5 text-[color:var(--launcher-fg)]/60 hover:text-[color:var(--launcher-fg)]'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setRunning((value) => !value)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-accent/40 bg-accent/20 px-3 py-1.5 text-xs font-medium text-text hover:bg-accent/30 cursor-pointer transition-colors"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{running ? 'Pause' : 'Start'}</span>
          </button>
          <button
            type="button"
            onClick={reset}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[color:var(--launcher-fg)]/10 bg-[color:var(--launcher-fg)]/5 px-3 py-1.5 text-xs text-[color:var(--launcher-fg)]/75 hover:text-[color:var(--launcher-fg)] hover:bg-[color:var(--launcher-fg)]/10 cursor-pointer transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <p className="text-[10px] text-[color:var(--launcher-fg)]/60" aria-live="polite">
        {controller.focus.today_sessions} session{controller.focus.today_sessions === 1 ? '' : 's'} completed today.
      </p>
    </section>
  );
}
