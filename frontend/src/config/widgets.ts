/**
 * Fixed widget registry shared by the App Hub, preset engine, and settings UI.
 *
 * Presets may reorder widgets and move them between columns, but can never add
 * arbitrary widget ids or executable content.
 */
export type LauncherWidgetId =
  | 'today'
  | 'calendar'
  | 'bookmarks'
  | 'shortcuts'
  | 'notes'
  | 'weather'
  | 'week'
  | 'year'
  | 'timer'
  | 'task-list'
  | 'kanban'
  | 'host'
  | 'summary'
  | 'docker'
  | 'proxmox'
  | 'storage'
  | 'integrations'
  | 'network'
  | 'alerts'
  | 'news';

export type WidgetColumn = 'left' | 'center' | 'right' | 'hidden';

export interface WidgetLayout {
  left: LauncherWidgetId[];
  center: LauncherWidgetId[];
  right: LauncherWidgetId[];
  hidden: LauncherWidgetId[];
}

export const ALL_WIDGET_IDS: readonly LauncherWidgetId[] = [
  'today',
  'calendar',
  'bookmarks',
  'shortcuts',
  'notes',
  'weather',
  'week',
  'year',
  'timer',
  'task-list',
  'kanban',
  'host',
  'summary',
  'docker',
  'proxmox',
  'storage',
  'integrations',
  'network',
  'alerts',
  'news',
] as const;

export const DEFAULT_WIDGET_LAYOUT: WidgetLayout = {
  left: ['bookmarks', 'year'],
  center: ['today', 'summary'],
  right: ['weather', 'week', 'host', 'news'],
  hidden: [
    'calendar',
    'shortcuts',
    'timer',
    'task-list',
    'kanban',
    'notes',
    'docker',
    'proxmox',
    'storage',
    'integrations',
    'network',
    'alerts',
  ],
};

export function isWidgetId(value: unknown): value is LauncherWidgetId {
  return typeof value === 'string' && (ALL_WIDGET_IDS as readonly string[]).includes(value);
}

export function cloneWidgetLayout(layout: WidgetLayout = DEFAULT_WIDGET_LAYOUT): WidgetLayout {
  return {
    left: [...layout.left],
    center: [...layout.center],
    right: [...layout.right],
    hidden: [...layout.hidden],
  };
}

/**
 * Normalise an untrusted widget layout. Unknown ids and duplicates are
 * discarded, then every widget missing from the document is hidden so the
 * result is always a complete partition of the fixed registry.
 */
export function sanitizeWidgetLayout(raw: unknown): WidgetLayout {
  if (!raw || typeof raw !== 'object') return cloneWidgetLayout();
  const obj = raw as Record<string, unknown>;
  const seen = new Set<LauncherWidgetId>();

  const pickList = (value: unknown): LauncherWidgetId[] => {
    if (!Array.isArray(value)) return [];
    const out: LauncherWidgetId[] = [];
    for (const item of value) {
      if (isWidgetId(item) && !seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
    return out;
  };

  const left = pickList(obj.left);
  const center = pickList(obj.center);
  const right = pickList(obj.right);
  const hidden = pickList(obj.hidden);

  if (!Array.isArray(obj.center)) {
    for (const id of DEFAULT_WIDGET_LAYOUT.center) {
      if (!seen.has(id)) {
        seen.add(id);
        center.push(id);
      }
    }
  }

  for (const id of ALL_WIDGET_IDS) {
    if (!seen.has(id)) hidden.push(id);
  }

  return { left, center, right, hidden };
}
