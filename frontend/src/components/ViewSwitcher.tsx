import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Monitor, RotateCcw, Settings, SlidersHorizontal, Sparkles } from 'lucide-react';
import { getRouteForViewMode, useLauncherPrefs, type ViewMode } from '../stores/viewMode';

const VIEW_MODES: Array<{ id: ViewMode; label: string; icon: typeof Sparkles }> = [
  { id: 'launcher', label: 'Launcher', icon: Sparkles },
  { id: 'classic', label: 'Classic', icon: LayoutDashboard },
  { id: 'kiosk', label: 'Kiosk', icon: Monitor },
];

export function ViewSwitcher() {
  const navigate = useNavigate();
  const { mode, wallpaperUrl, showSideWidgets, setViewMode, setWallpaperUrl, setShowSideWidgets } =
    useLauncherPrefs();

  const [open, setOpen] = useState(false);
  const [draftWallpaper, setDraftWallpaper] = useState(wallpaperUrl);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraftWallpaper(wallpaperUrl);
  }, [wallpaperUrl]);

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

  function handleSelectMode(nextMode: ViewMode) {
    setViewMode(nextMode);
    setOpen(false);
    navigate(getRouteForViewMode(nextMode));
  }

  function handleWallpaperChange(value: string) {
    setDraftWallpaper(value);
    setWallpaperUrl(value.trim());
  }

  function handleResetWallpaper() {
    setDraftWallpaper('');
    setWallpaperUrl('');
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Launcher settings"
        aria-expanded={open}
        className="launcher-glass h-10 w-10 rounded-full flex items-center justify-center text-white/85 hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <Settings className="h-4 w-4" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Launcher settings"
          className="launcher-glass-strong absolute right-0 bottom-13 w-80 rounded-2xl p-4 shadow-2xl text-text z-40 space-y-4"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted mb-2">
              View Mode
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {VIEW_MODES.map(({ id, label, icon: Icon }) => {
                const active = mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectMode(id)}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-medium border cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      active
                        ? 'bg-accent/20 text-white border-accent'
                        : 'bg-white/5 text-muted hover:text-white border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="launcher-wallpaper-url"
                className="text-xs font-semibold uppercase tracking-wider text-muted"
              >
                Wallpaper URL
              </label>
              {draftWallpaper && (
                <button
                  type="button"
                  onClick={handleResetWallpaper}
                  className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
            <input
              id="launcher-wallpaper-url"
              type="url"
              value={draftWallpaper}
              onChange={(e) => handleWallpaperChange(e.target.value)}
              placeholder="https://example.com/wallpaper.jpg"
              className="w-full rounded-xl bg-black/30 border border-white/15 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-accent"
            />
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-white/10">
            <span className="text-sm text-white/90">Side widgets</span>
            <button
              type="button"
              role="switch"
              aria-checked={showSideWidgets}
              onClick={() => setShowSideWidgets(!showSideWidgets)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                showSideWidgets ? 'bg-accent' : 'bg-white/20'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-bg transition-transform ${
                  showSideWidgets ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Link
              to="/settings?tab=background"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-[11px] font-medium text-white/90 hover:bg-white/10 transition-colors"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
              <span>Background</span>
            </Link>
            <Link
              to="/settings?tab=widgets"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-[11px] font-medium text-white/90 hover:bg-white/10 transition-colors"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
              <span>Widgets</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
