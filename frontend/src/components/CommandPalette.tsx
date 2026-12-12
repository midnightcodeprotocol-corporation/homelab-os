import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  BookOpen,
  Bot,
  Box,
  Container,
  ExternalLink,
  HardDrive,
  LayoutDashboard,
  Monitor,
  Network,
  Plug,
  Power,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Workflow,
  X,
} from 'lucide-react';
import { getModeForPath } from '../config/modes';
import { fetchServices } from '../services/api';
import { setViewMode } from '../stores/viewMode';
import type { ServiceItem } from '../types/system';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface CommandItem {
  id: string;
  label: string;
  subtitle: string;
  group: 'Views' | 'Modules' | 'Services';
  icon: typeof Sparkles;
  action: () => void;
}

const ROUTE_ENTRIES: Array<{
  to: string;
  label: string;
  subtitle: string;
  group: 'Views' | 'Modules';
  icon: typeof Sparkles;
}> = [
  { to: '/', label: 'App Hub', subtitle: 'Workspace & speed-dial startpage', group: 'Views', icon: Sparkles },
  { to: '/console', label: 'Operations Console', subtitle: 'Infrastructure control center', group: 'Views', icon: LayoutDashboard },
  { to: '/wallboard', label: 'Wallboard', subtitle: 'Fullscreen status display', group: 'Views', icon: Monitor },
  { to: '/services', label: 'Services', subtitle: 'Catalog, YAML import & probes', group: 'Modules', icon: Server },
  { to: '/integrations', label: 'Integrations', subtitle: '18 homelab adapters & widgets', group: 'Modules', icon: Plug },
  { to: '/monitor', label: 'Monitor', subtitle: 'Host CPU, RAM, disk & alerts', group: 'Modules', icon: Activity },
  { to: '/virtualization', label: 'Virtualization', subtitle: 'Proxmox nodes, VMs & LXC', group: 'Modules', icon: Box },
  { to: '/docker', label: 'Docker', subtitle: 'Containers & endpoints', group: 'Modules', icon: Container },
  { to: '/storage', label: 'Storage', subtitle: 'TrueNAS pools & PBS datastores', group: 'Modules', icon: HardDrive },
  { to: '/network', label: 'Network', subtitle: 'Topology & IP map', group: 'Modules', icon: Network },
  { to: '/power', label: 'Power', subtitle: 'Wake-on-LAN & node power', group: 'Modules', icon: Power },
  { to: '/runbooks', label: 'Runbooks', subtitle: 'Operational Markdown guides', group: 'Modules', icon: BookOpen },
  { to: '/notifications', label: 'Notifications', subtitle: 'Alerts & delivery channels', group: 'Modules', icon: Bell },
  { to: '/automation', label: 'Automation', subtitle: 'Workflow rules & triggers', group: 'Modules', icon: Workflow },
  { to: '/assistant', label: 'Assistant', subtitle: 'Read-only infrastructure Q&A', group: 'Modules', icon: Bot },
  { to: '/admin', label: 'Admin', subtitle: 'Users, backups & audit logs', group: 'Modules', icon: ShieldCheck },
  { to: '/settings', label: 'Settings', subtitle: 'Theme, background, widgets & weather', group: 'Modules', icon: Settings },
];

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  if (!open) return null;
  return <CommandPaletteDialog onClose={onClose} />;
}

function CommandPaletteDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 20);
    fetchServices()
      .then((list) => {
        if (active) setServices(list.filter((s) => !s.is_planned));
      })
      .catch(() => {});
    return () => {
      active = false;
      window.clearTimeout(focusTimer);
    };
  }, []);

  const items = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();

    const routeItems: CommandItem[] = ROUTE_ENTRIES.map((r) => ({
      id: `route:${r.to}`,
      label: r.label,
      subtitle: r.subtitle,
      group: r.group,
      icon: r.icon,
      action: () => {
        const mode = getModeForPath(r.to);
        if (mode) setViewMode(mode);
        navigate(r.to);
        onClose();
      },
    }));

    const svcItems: CommandItem[] = services.map((s) => ({
      id: `svc:${s.id}`,
      label: s.name,
      subtitle: `${s.group_name || 'Service'} · ${s.ip_address || s.url}`,
      group: 'Services',
      icon: ExternalLink,
      action: () => {
        window.open(s.url, '_blank', 'noopener,noreferrer');
        onClose();
      },
    }));

    const all = [...routeItems, ...svcItems];
    if (!q) return all.slice(0, 14);
    return all
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q),
      )
      .slice(0, 14);
  }, [query, services, navigate, onClose]);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      items[selectedIndex].action();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        className="tactile-card animate-modal-pop w-full max-w-xl overflow-hidden rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-border px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-accent" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Jump to page, view mode, or launch service..."
            aria-label="Command palette search"
            className="w-full bg-transparent text-sm text-text placeholder:text-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-lg p-1 text-muted hover:bg-surface-elevated hover:text-text cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted">No matching routes or services.</p>
          ) : (
            <ul className="space-y-1">
              {items.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === selectedIndex;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={item.action}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        active ? 'glow-active-nav text-text' : 'text-muted hover:bg-surface-elevated/70 hover:text-text'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-accent' : ''}`} strokeWidth={1.6} />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-text">{item.label}</div>
                          <div className="truncate text-[11px] text-muted">{item.subtitle}</div>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-surface-elevated px-2 py-0.5 font-mono text-[10px] text-subtle hairline">
                        {item.group}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-surface-elevated/40 px-4 py-2 text-[11px] text-subtle">
          <span>Use ↑↓ to navigate · Enter to open</span>
          <span className="font-mono">ESC to close</span>
        </div>
      </div>
    </div>
  );
}
