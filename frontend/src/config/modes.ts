/**
 * Canonical presentation-mode vocabulary.
 *
 * Every mode has exactly one identifier. Legacy identifiers and legacy URLs
 * are translated only at the edges (localStorage hydration, route redirects).
 */
export type ModeId = 'app-hub' | 'console' | 'wallboard';

export interface ModeDefinition {
  id: ModeId;
  label: string;
  shortLabel: string;
  route: string;
}

export const MODES: Record<ModeId, ModeDefinition> = {
  'app-hub': {
    id: 'app-hub',
    label: 'App Hub',
    shortLabel: 'App Hub',
    route: '/',
  },
  console: {
    id: 'console',
    label: 'Operations Console',
    shortLabel: 'Ops Console',
    route: '/console',
  },
  wallboard: {
    id: 'wallboard',
    label: 'Wallboard',
    shortLabel: 'Wallboard',
    route: '/wallboard',
  },
};

export const MODE_ORDER: ModeId[] = ['app-hub', 'console', 'wallboard'];

/** Values written by Homelab OS before the canonical rename. Read-only. */
export const LEGACY_MODE_IDS: Record<string, ModeId> = {
  launcher: 'app-hub',
  classic: 'console',
  kiosk: 'wallboard',
};

/** Old bookmarked URLs. Aliases redirect with query and hash preserved. */
export const LEGACY_ROUTES: Record<string, string> = {
  '/launcher': '/',
  '/dashboard': '/console',
  '/kiosk': '/wallboard',
};

const MODE_BY_PATH: Record<string, ModeId> = {
  '/': 'app-hub',
  '/console': 'console',
  '/wallboard': 'wallboard',
  ...Object.fromEntries(
    Object.entries(LEGACY_ROUTES).map(([legacyPath, route]) => {
      const mode = MODE_ORDER.find((candidate) => MODES[candidate].route === route);
      return [legacyPath, mode ?? 'app-hub'];
    }),
  ),
};

export function isModeId(value: unknown): value is ModeId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(MODES, value);
}

/** Translate a stored/persisted value into a canonical mode identifier. */
export function normalizeModeId(value: unknown, fallback: ModeId = 'app-hub'): ModeId {
  if (isModeId(value)) return value;
  if (typeof value === 'string' && Object.prototype.hasOwnProperty.call(LEGACY_MODE_IDS, value)) {
    return LEGACY_MODE_IDS[value];
  }
  return fallback;
}

/** Resolve a browser pathname (canonical or legacy) to a display mode. */
export function getModeForPath(pathname: string): ModeId | null {
  const normalized =
    pathname.length > 1 ? pathname.replace(/\/+$/, '') || '/' : pathname;
  return MODE_BY_PATH[normalized] ?? null;
}

export function getModeRoute(mode: ModeId): string {
  return MODES[mode].route;
}
