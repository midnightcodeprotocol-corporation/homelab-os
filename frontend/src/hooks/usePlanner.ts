import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createPlannerTask,
  deletePlannerTask,
  fetchPlannerFocus,
  fetchPlannerTasks,
  logPlannerFocus,
  patchPlannerTask,
  type PlannerFocusSummary,
  type PlannerTask,
  type PlannerTaskInput,
} from '../services/api';

function sortTasks(tasks: PlannerTask[]): PlannerTask[] {
  return [...tasks].sort((a, b) => {
    if (a.due_date !== b.due_date) {
      if (!a.due_date) return 1;
      if (!b.due_date) return -1;
      return a.due_date < b.due_date ? -1 : 1;
    }
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return a.id - b.id;
  });
}

const EMPTY_FOCUS: PlannerFocusSummary = { today_minutes: 0, today_sessions: 0, recent: [] };

export interface PlannerController {
  tasks: PlannerTask[];
  focus: PlannerFocusSummary;
  loading: boolean;
  saving: boolean;
  error: string | null;
  addTask: (input: PlannerTaskInput) => Promise<PlannerTask | null>;
  updateTask: (id: number, patch: Partial<PlannerTaskInput>) => Promise<PlannerTask | null>;
  removeTask: (id: number) => Promise<void>;
  logFocus: (minutes: number) => Promise<void>;
  refresh: () => Promise<void>;
  clearError: () => void;
}

/** Shared planner state for the App Hub calendar, task list, kanban, and timer widgets. */
export function usePlanner(csrfToken: string): PlannerController {
  const [tasks, setTasks] = useState<PlannerTask[]>([]);
  const [focus, setFocus] = useState<PlannerFocusSummary>(EMPTY_FOCUS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tokenRef = useRef(csrfToken);

  useEffect(() => {
    tokenRef.current = csrfToken;
  }, [csrfToken]);

  const refresh = useCallback(async () => {
    try {
      const [taskResult, focusResult] = await Promise.all([fetchPlannerTasks(), fetchPlannerFocus()]);
      setTasks(sortTasks(taskResult.tasks));
      setFocus(focusResult);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load planner data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchPlannerTasks(), fetchPlannerFocus()])
      .then(([taskResult, focusResult]) => {
        if (!active) return;
        setTasks(sortTasks(taskResult.tasks));
        setFocus(focusResult);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load planner data');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const addTask = useCallback(async (input: PlannerTaskInput) => {
    setSaving(true);
    try {
      const created = await createPlannerTask(input, tokenRef.current);
      setTasks((current) => sortTasks([...current, created]));
      setError(null);
      return created;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add task');
      return null;
    } finally {
      setSaving(false);
    }
  }, []);

  const updateTask = useCallback(async (id: number, patch: Partial<PlannerTaskInput>) => {
    setSaving(true);
    try {
      const updated = await patchPlannerTask(id, patch, tokenRef.current);
      setTasks((current) => sortTasks(current.map((task) => (task.id === id ? updated : task))));
      setError(null);
      return updated;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update task');
      return null;
    } finally {
      setSaving(false);
    }
  }, []);

  const removeTask = useCallback(async (id: number) => {
    setSaving(true);
    try {
      await deletePlannerTask(id, tokenRef.current);
      setTasks((current) => current.filter((task) => task.id !== id));
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete task');
    } finally {
      setSaving(false);
    }
  }, []);

  const logFocus = useCallback(async (minutes: number) => {
    try {
      await logPlannerFocus(minutes, tokenRef.current);
      const summary = await fetchPlannerFocus();
      setFocus(summary);
    } catch {
      // A missed focus log must not interrupt the timer UI.
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return useMemo(
    () => ({ tasks, focus, loading, saving, error, addTask, updateTask, removeTask, logFocus, refresh, clearError }),
    [tasks, focus, loading, saving, error, addTask, updateTask, removeTask, logFocus, refresh, clearError],
  );
}
