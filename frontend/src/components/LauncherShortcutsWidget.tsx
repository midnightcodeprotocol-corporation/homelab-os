import { useEffect, useState } from 'react';
import { ExternalLink, Link2, Star } from 'lucide-react';
import { fetchLauncherShortcuts, fetchServices } from '../services/api';
import type { LauncherShortcut } from '../types/system';
import { resolveCatalogIcon } from '../utils/icon';

export function LauncherShortcutsWidget() {
  const [items, setItems] = useState<LauncherShortcut[]>([]);
  const [failedIcons, setFailedIcons] = useState<Set<number>>(() => new Set());
  const [serviceIcons, setServiceIcons] = useState<Record<string, string>>({});

  function getIconUrl(item: LauncherShortcut): string | null {
    const icon = item.icon_value.trim() || serviceIcons[item.title.toLowerCase()] || '';
    if (item.icon_type === 'letter' && !serviceIcons[item.title.toLowerCase()]) return null;
    return resolveCatalogIcon(icon);
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetchLauncherShortcuts(), fetchServices()]).then(([shortcuts, services]) => {
      if (!active) return;
      setItems(shortcuts.filter((item) => item.is_favorite).slice(0, 6));
      setServiceIcons(Object.fromEntries(services.map((service) => [service.name.toLowerCase(), service.icon]).filter(([, icon]) => Boolean(icon))));
    }).catch(() => {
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
              {getIconUrl(item) && !failedIcons.has(item.id) ? (
                <img
                  src={getIconUrl(item) ?? undefined}
                  alt=""
                  className="h-5 w-5 object-contain"
                  loading="lazy"
                  onError={() => setFailedIcons((current) => new Set(current).add(item.id))}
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
