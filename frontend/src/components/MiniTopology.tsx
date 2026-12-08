import type { NetworkDevice } from '../services/api';

const MAX_NODES = 6;

function statusColor(device: NetworkDevice): string {
  if (device.is_planned) return 'var(--color-status-info)';
  if (device.online === true) return 'var(--color-status-online)';
  if (device.online === false) return 'var(--color-status-critical)';
  return 'var(--color-muted)';
}

/**
 * Compact, dependency-free preview used by the App Hub summary widget when the
 * active preset asks for `widgetDisplay: "mini-diagram"`.
 */
export function MiniTopology({ devices }: { devices: NetworkDevice[] }) {
  const visible = devices.slice(0, MAX_NODES);
  if (visible.length === 0) return null;

  const known = new Set(visible.map((device) => device.slug));
  const root =
    visible.find((device) => !device.parent_slug || !known.has(device.parent_slug)) ?? visible[0];
  const center = { x: 120, y: 58 };
  const satellites = visible.filter((device) => device.slug !== root.slug);
  const radius = satellites.length > 0 ? 40 : 0;
  const positions = new Map<string, { x: number; y: number }>();
  positions.set(root.slug, center);
  satellites.forEach((device, index) => {
    const angle = (Math.PI * 2 * index) / Math.max(1, satellites.length) - Math.PI / 2;
    positions.set(device.slug, {
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
    });
  });

  const links = visible.flatMap((device) => {
    if (device.slug === root.slug) return [];
    const parent =
      device.parent_slug && positions.has(device.parent_slug) ? device.parent_slug : root.slug;
    if (!parent || parent === device.slug) return [];
    return [{ id: `${parent}->${device.slug}`, source: parent, target: device.slug }];
  });

  const online = visible.filter((device) => device.online === true).length;
  const label = `Mini network topology: ${visible.length} devices, ${online} online, primary links only`;

  return (
    <figure className="space-y-1.5">
      <svg viewBox="0 0 240 116" className="h-28 w-full" role="img" aria-label={label}>
        {links.map((link) => {
          const source = positions.get(link.source);
          const target = positions.get(link.target);
          if (!source || !target) return null;
          return (
            <line
              key={link.id}
              x1={source.x}
              y1={source.y}
              x2={target.x}
              y2={target.y}
              stroke="rgba(255,255,255,0.32)"
              strokeWidth={1.25}
            />
          );
        })}
        {visible.map((device) => {
          const point = positions.get(device.slug);
          if (!point) return null;
          return (
            <circle
              key={device.slug}
              cx={point.x}
              cy={point.y}
              r={device.slug === root.slug ? 8 : 6.5}
              fill={statusColor(device)}
              stroke="rgba(255,255,255,0.88)"
              strokeWidth={1.5}
            >
              <title>
                {device.name}
                {device.ip_address ? ` — ${device.ip_address}` : ''}
              </title>
            </circle>
          );
        })}
      </svg>
      <figcaption className="flex items-center justify-between text-[10px] text-[color:var(--launcher-fg)]/65">
        <span>
          {visible.length} devices · {online} online
        </span>
        <span>Primary links</span>
      </figcaption>
    </figure>
  );
}
