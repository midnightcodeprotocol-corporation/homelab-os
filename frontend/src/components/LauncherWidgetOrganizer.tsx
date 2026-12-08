import { useState, type DragEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  EyeOff,
  GripVertical,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { Card } from './ui/Card';
import {
  LAUNCHER_WIDGET_META,
  useLauncherPrefs,
  type LauncherWidgetId,
  type WidgetColumn,
} from '../stores/viewMode';

const COLUMNS: Array<{ id: WidgetColumn; title: string; subtitle: string }> = [
  { id: 'left', title: 'Left Panel', subtitle: 'Shown on the left of App Hub' },
  { id: 'center', title: 'Center Panel', subtitle: 'Shown above the service grid' },
  { id: 'right', title: 'Right Panel', subtitle: 'Shown on the right of App Hub' },
  { id: 'hidden', title: 'Not Displayed', subtitle: 'Available but not shown in App Hub' },
];

const CATEGORIES = ['All', 'Core', 'Infrastructure', 'Activity', 'News & Focus'] as const;

export function LauncherWidgetOrganizer() {
  const { widgetLayout, moveWidget, resetWidgetLayout } = useLauncherPrefs();
  const [draggingId, setDraggingId] = useState<LauncherWidgetId | null>(null);
  const [dragOverCol, setDragOverCol] = useState<WidgetColumn | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogCategory, setCatalogCategory] = useState<(typeof CATEGORIES)[number]>('All');

  function handleDragStart(e: DragEvent, id: LauncherWidgetId) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
    setDraggingId(id);
  }

  function handleDragEnd() {
    setDraggingId(null);
    setDragOverCol(null);
  }

  function handleColumnDragOver(e: DragEvent, col: WidgetColumn) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverCol !== col) setDragOverCol(col);
  }

  function handleColumnDrop(e: DragEvent, targetCol: WidgetColumn, targetIndex?: number) {
    e.preventDefault();
    e.stopPropagation();
    const rawId = e.dataTransfer.getData('text/plain') || draggingId;
    if (rawId && rawId in LAUNCHER_WIDGET_META) {
      moveWidget(rawId as LauncherWidgetId, targetCol, targetIndex);
    }
    setDraggingId(null);
    setDragOverCol(null);
  }

  const q = catalogSearch.trim().toLowerCase();

  return (
    <div id="launcher-widgets">
      <Card
        title="App Hub Widgets (Drag & Drop)"
         subtitle="Drag widgets between Left Panel, Center Panel, Right Panel, or Not Displayed"
        action={
          <button
            type="button"
            onClick={resetWidgetLayout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-elevated px-3 py-1.5 text-xs font-medium text-muted hover:text-text cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Default</span>
          </button>
        }
      >
        {/* Search & Category Filter for Hidden/Catalog Widgets */}
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/60">
          <div className="relative flex-1 max-w-xs">
            <Search className="h-3.5 w-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="Search widgets (news, docker, timer...)"
              className="w-full rounded-xl border border-border bg-bg pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-accent"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatalogCategory(cat)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium border cursor-pointer transition-colors ${
                  catalogCategory === cat
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-border bg-surface-elevated text-muted hover:text-text'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {COLUMNS.map((col) => {
            const rawItems = widgetLayout[col.id];
            const items =
              col.id === 'hidden'
                ? rawItems.filter((id) => {
                    const meta = LAUNCHER_WIDGET_META[id];
                    if (catalogCategory !== 'All' && meta.category !== catalogCategory) {
                      return false;
                    }
                    if (!q) return true;
                    return (
                      meta.title.toLowerCase().includes(q) ||
                      meta.description.toLowerCase().includes(q) ||
                      meta.category.toLowerCase().includes(q)
                    );
                  })
                : rawItems;

            const isOver = dragOverCol === col.id;

            return (
              <div
                key={col.id}
                onDragOver={(e) => handleColumnDragOver(e, col.id)}
                onDragLeave={() => {
                  if (dragOverCol === col.id) setDragOverCol(null);
                }}
                onDrop={(e) => handleColumnDrop(e, col.id)}
                className={`rounded-2xl border p-3.5 min-h-64 flex flex-col gap-2.5 transition-colors ${
                  isOver ? 'border-accent bg-accent/10' : 'border-border bg-bg/60'
                }`}
              >
                <div className="pb-1 border-b border-border/60 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-text">
                      {col.title}
                    </p>
                    <p className="text-[11px] text-muted">{col.subtitle}</p>
                  </div>
                  <span className="text-[11px] font-mono text-muted">{items.length}</span>
                </div>

                {items.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center rounded-xl border border-dashed border-border/70 p-4 text-center text-xs text-muted">
                    {col.id === 'hidden' && (q || catalogCategory !== 'All')
                      ? 'No matching widgets in catalog'
                      : 'Drop widget here'}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-0.5">
                    {items.map((widgetId, idx) => {
                      const meta = LAUNCHER_WIDGET_META[widgetId];
                      const isDragging = draggingId === widgetId;

                      return (
                        <div
                          key={widgetId}
                          draggable
                          onDragStart={(e) => handleDragStart(e, widgetId)}
                          onDragEnd={handleDragEnd}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                          }}
                          onDrop={(e) => handleColumnDrop(e, col.id, idx)}
                          className={`group flex items-start gap-2 rounded-xl border border-border bg-surface p-2.5 cursor-grab active:cursor-grabbing transition-opacity ${
                            isDragging ? 'opacity-45' : 'opacity-100 hover:border-accent/50'
                          }`}
                        >
                          <GripVertical className="h-4 w-4 text-muted shrink-0 mt-0.5" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-xs font-semibold text-text truncate">
                                {meta.title}
                              </p>
                              <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-surface-elevated text-muted border border-border/70 shrink-0">
                                {meta.category}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted leading-snug mt-0.5">
                              {meta.description}
                            </p>

                            {col.id === 'hidden' && (
                              <div className="flex items-center gap-1.5 mt-2">
                                <button
                                  type="button"
                                  onClick={() => moveWidget(widgetId, 'left')}
                                  className="inline-flex items-center gap-1 rounded-md bg-surface-elevated border border-border px-2 py-0.5 text-[10px] text-muted hover:text-accent cursor-pointer"
                                >
                                  <Plus className="h-2.5 w-2.5" />
                                  <span>Left</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveWidget(widgetId, 'right')}
                                  className="inline-flex items-center gap-1 rounded-md bg-surface-elevated border border-border px-2 py-0.5 text-[10px] text-muted hover:text-accent cursor-pointer"
                                >
                                  <Plus className="h-2.5 w-2.5" />
                                  <span>Right</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveWidget(widgetId, 'center')}
                                  className="inline-flex items-center gap-1 rounded-md bg-surface-elevated border border-border px-2 py-0.5 text-[10px] text-muted hover:text-accent cursor-pointer"
                                >
                                  <Plus className="h-2.5 w-2.5" />
                                  <span>Center</span>
                                </button>
                              </div>
                            )}
                          </div>

                          {col.id !== 'hidden' && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              {idx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => moveWidget(widgetId, col.id, idx - 1)}
                                  title="Move up"
                                  aria-label={`Move ${meta.title} up`}
                                  className="p-1 rounded-lg text-muted hover:text-text hover:bg-surface-elevated cursor-pointer"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                              )}
                              {idx < items.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() => moveWidget(widgetId, col.id, idx + 1)}
                                  title="Move down"
                                  aria-label={`Move ${meta.title} down`}
                                  className="p-1 rounded-lg text-muted hover:text-text hover:bg-surface-elevated cursor-pointer"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => moveWidget(widgetId, 'hidden')}
                                title="Hide widget"
                                aria-label={`Hide ${meta.title}`}
                                className="p-1 rounded-lg text-muted hover:text-rose-400 hover:bg-surface-elevated cursor-pointer"
                              >
                                <EyeOff className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
