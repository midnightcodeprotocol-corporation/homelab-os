/** Catalog icon names for services that do not store an explicit `icon` value.
 *
 * Values are names understood by `resolveCatalogIcon` (`proxmox`, `jellyfin`,
 * `mdi-docker`, ...). The backend caches the artwork locally, so tiles never
 * call a third-party CDN directly.
 */
const CATALOG_ICON_BY_NAME: Record<string, string> = {
  '9router': '9router',
  affine: 'affine',
  'actual budget': 'actual-budget',
  'adguard dns 2': 'adguard-home',
  'adguard home': 'adguard-home',
  'anything llm': 'anything-llm',
  anythingllm: 'anything-llm',
  beszel: 'beszel',
  bookstack: 'bookstack',
  coder: 'coder',
  'code-server': 'code-server',
  dozzle: 'dozzle',
  element: 'element',
  ghost: 'ghost',
  gitea: 'gitea',
  glances: 'glances',
  goaccess: 'goaccess',
  gotify: 'gotify',
  grafana: 'grafana',
  'homelab os': '/favicon.svg',
  immich: 'immich',
  infisical: 'infisical',
  jekyll: 'jekyll',
  jellyfin: 'jellyfin',
  kiwix: 'kiwix',
  krokiet: 'krokiet',
  'lobe chat': 'lobe-chat',
  lobechat: 'lobe-chat',
  linkstack: 'linkstack',
  netalertx: 'netalertx',
  netdata: 'netdata',
  'nginx proxy manager': 'nginx-proxy-manager',
  n8n: 'n8n',
  ollama: 'ollama',
  'omada controller': 'omada',
  onlyoffice: 'onlyoffice',
  opencode: 'opencode',
  plane: 'plane',
  'pocket-id': 'pocket-id',
  portainer: 'portainer',
  prometheus: 'prometheus',
  prowlarr: 'prowlarr',
  'proxmox backup server': 'proxmox-backup-server',
  'proxmox ve': 'proxmox',
  qbittorrent: 'qbittorrent',
  radarr: 'radarr',
  searxng: 'searxng',
  smokeping: 'smokeping',
  sonarr: 'sonarr',
  'speedtest tracker': 'speedtest-tracker',
  'stirling pdf': 'stirling-pdf',
  'sure finance': 'sure',
  truenas: 'truenas',
  umami: 'umami',
  'uptime kuma': 'uptime-kuma',
  vaultwarden: 'vaultwarden',
  wordpress: 'wordpress',
};

function normalizeLabel(label: string): string {
  return label.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Return the catalog icon name for a service or shortcut label. */
export function catalogIconFor(label: string): string | null {
  if (!label.trim()) return null;
  return CATALOG_ICON_BY_NAME[normalizeLabel(label)] ?? null;
}

/** Prefer the stored service icon, then fall back to the known catalog map. */
export function serviceIconValue(service: { name: string; icon?: string | null }): string | null {
  const stored = (service.icon ?? '').trim();
  if (stored) return stored;
  return catalogIconFor(service.name);
}
