import { useEffect, useState } from 'react';
import { ExternalLink, Link2, Star } from 'lucide-react';
import { fetchLauncherShortcuts } from '../services/api';
import type { LauncherShortcut } from '../types/system';
import { resolveCatalogIcon } from '../utils/icon';
import { catalogIconFor } from '../utils/serviceIcon';

export function LauncherShortcutsWidget() {
  const [items, setItems] = useState<LauncherShortcut[]>([]);

  function getIconUrl(item: LauncherShortcut): string | null {
    if (item.icon_type === 'letter') return null;
    return resolveCatalogIcon(item.icon_value) ?? resolveCatalogIcon(catalogIconFor(item.title) ?? '');
  }

  useEffect(() => {
    let active = true;
    fetchLauncherShortcuts()
      .then((shortcuts) => {
        if (!active) return;
        setItems(shortcuts.filter((item) => item.is_favorite).slice(0, 6));
      })
      .catch(() => {
        // The launcher remains useful when the shortcuts endpoint is unavailable.
      });
    return () => {
      active = false;
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="launcher-glass launcher-glass-interactive rounded-2xl p-4 space-y-2.5" aria-label="Favorite shortcuts">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold text-[color:var(--launcher-fg)]">
          <Link2 className="h-3.5 w-3.5 text-accent" />
          <span>Favorite Shortcuts</span>
        </div>
        <Star className="h-3.5 w-3.5 text-amber-300" fill="currentColor" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {items.map((item) => (
          <a
            key={item.id}
            href={item.url}
            target={item.open_in_new_tab ? '_blank' : undefined}
            rel={item.open_in_new_tab ? 'noopener noreferrer' : undefined}
            className="flex min-w-0 items-center gap-2 rounded-xl bg-[color:var(--launcher-fg)]/5 px-2.5 py-2 text-xs text-[color:var(--launcher-fg)]/85 hover:bg-[color:var(--launcher-fg)]/10 transition-colors"
          >
            <span className="h-6 w-6 shrink-0 rounded-lg bg-[color:var(--launcher-fg)]/10 flex items-center justify-center font-semibold text-accent overflow-hidden">
              {getIconUrl(item) ? (
                <img
                  src={getIconUrl(item) ?? undefined}
                  alt=""
                  className="h-5 w-5 object-contain"
                  loading="lazy"
                />
              ) : (
                item.title.charAt(0).toUpperCase()
              )}
            </span>
            <span className="min-w-0 flex-1 truncate">{item.title}</span>
            <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
          </a>
        ))}
      </div>
    </section>
  );
}
