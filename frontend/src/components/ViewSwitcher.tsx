import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Monitor, RotateCcw, Settings, SlidersHorizontal, Sparkles, WandSparkles } from 'lucide-react';
import { getModeRoute, MODE_ORDER, MODES, type ModeId } from '../config/modes';
import { useLauncherPrefs } from '../stores/viewMode';

const MODE_ICONS: Record<ModeId, typeof Sparkles> = {
  'app-hub': Sparkles,
  console: LayoutDashboard,
  wallboard: Monitor,
};

const VIEW_MODES = MODE_ORDER.map((id) => ({
  id,
  label: MODES[id].shortLabel,
  fullLabel: MODES[id].label,
  icon: MODE_ICONS[id],
}));

export function ViewSwitcher() {
  const navigate = useNavigate();
  const { mode, wallpaperUrl, showSideWidgets, setViewMode, setWallpaperUrl, setShowSideWidgets } =
    useLauncherPrefs();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function handleSelectMode(nextMode: ModeId) {
    setViewMode(nextMode);
    setOpen(false);
    navigate(getModeRoute(nextMode));
  }

  function handleWallpaperChange(value: string) {
    setWallpaperUrl(value.trim());
  }

  function handleResetWallpaper() {
    setWallpaperUrl('');
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="App Hub settings"
        aria-expanded={open}
        className="launcher-glass h-10 w-10 rounded-full flex items-center justify-center text-[color:var(--launcher-fg)]/85 hover:text-[color:var(--launcher-fg)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <Settings className="h-4 w-4" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="App Hub settings"
           className="launcher-settings-panel launcher-glass-strong absolute right-0 top-full z-40 mt-3 max-h-[min(34rem,calc(100vh-7rem))] w-[min(19rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl p-3.5 text-text shadow-2xl"
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">App Hub controls</p>
              <p className="mt-0.5 text-[11px] text-muted">Quick presentation settings</p>
            </div>
            <WandSparkles className="mt-0.5 h-4 w-4 text-accent" />
          </div>

          <div>
            <p className="launcher-settings-label">View mode</p>
            <div className="grid grid-cols-3 gap-1.5">
              {VIEW_MODES.map(({ id, label, fullLabel, icon: Icon }) => {
                const active = mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectMode(id)}
                    aria-label={fullLabel}
                    aria-pressed={active}
                    title={fullLabel}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-medium border cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      active
                        ? 'border-accent bg-accent/20 text-text'
                        : 'border-border bg-surface/60 text-muted hover:bg-surface-elevated hover:text-text'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3">
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="launcher-wallpaper-url"
                className="launcher-settings-label"
              >
                Wallpaper URL
              </label>
              {wallpaperUrl && (
                <button
                  type="button"
                  onClick={handleResetWallpaper}
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-muted hover:text-text"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
            <input
              id="launcher-wallpaper-url"
              type="url"
              value={wallpaperUrl}
              onChange={(e) => handleWallpaperChange(e.target.value)}
              placeholder="https://example.com/wallpaper.jpg"
              className="launcher-settings-input w-full rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-accent"
            />
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
            <div>
              <span className="block text-sm font-medium">Side widgets</span>
              <span className="block text-[11px] text-muted">Calendar, bookmarks and telemetry rails</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showSideWidgets}
              onClick={() => setShowSideWidgets(!showSideWidgets)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                showSideWidgets ? 'bg-accent' : 'bg-muted/40'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-bg transition-transform ${
                  showSideWidgets ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1.5">
            <Link
              to="/settings?tab=background"
              onClick={() => setOpen(false)}
              className="launcher-settings-link flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
              <span>Background</span>
            </Link>
            <Link
              to="/settings?tab=layout"
              onClick={() => setOpen(false)}
              className="launcher-settings-link flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
              <span>Layout</span>
            </Link>
            <Link
              to="/settings?tab=widgets"
              onClick={() => setOpen(false)}
              className="launcher-settings-link flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
              <span>Widgets</span>
            </Link>
          </div>
          <Link to="/settings?tab=shortcuts" onClick={() => setOpen(false)} className="mt-2 block text-center text-[11px] text-muted hover:text-text">Manage shortcuts and all App Hub settings →</Link>
        </div>
      )}
    </div>
  );
}
