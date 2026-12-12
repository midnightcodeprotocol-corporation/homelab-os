/**
 * Built-in preset catalog.
 *
 * Built-ins are data, not CSS skins: each one carries a theme pack, shell,
 * layout, component variants, widget placement, motion profile and local
 * assets. Custom presets use exactly the same document shape and resolver.
 */
import type { ModeId } from '../config/modes.ts';
import { sanitizeWidgetLayout } from '../config/widgets.ts';
import {
  DEFAULT_ASSETS,
  DEFAULT_COMPONENTS,
  DEFAULT_MOTION,
  DEFAULT_SHELL,
  type PartialThemeTokens,
  type PresetAssets,
  type PresetComponents,
  type PresetDocument,
  type PresetLayout,
  type PresetMotion,
  type PresetShell,
  type PresetWidgets,
  sanitizePresetDocument,
} from './schema.ts';

export type AppHubPresetId =
  | 'glass-wallpaper'
  | 'app-directory'
  | 'obsidian-bento'
  | 'tactile-console'
  | 'pipeline-topology';

export type ConsolePresetId =
  | 'obsidian-ops'
  | 'command-center'
  | 'editorial-clean'
  | 'explorer-tree';

export type WallboardPresetId =
  | 'command-center'
  | 'wall-panel'
  | 'executive-desk'
  | 'ambient-minimal';

export const APP_HUB_PRESETS: Array<{ id: AppHubPresetId; name: string; desc: string }> = [
  { id: 'glass-wallpaper', name: 'Glass Wallpaper', desc: 'Translucent frosted glass over a living wallpaper' },
  { id: 'app-directory', name: 'App Directory', desc: 'Sharp centered directory with restrained motion' },
  { id: 'obsidian-bento', name: 'Obsidian Bento', desc: 'Matte bento workspace with sky-blue telemetry' },
  { id: 'tactile-console', name: 'Tactile Console', desc: 'Hardware-pad grid with high-touch controls' },
  { id: 'pipeline-topology', name: 'Pipeline & Topology', desc: 'Node-flow layout with grid texture and mono type' },
];

export const CONSOLE_PRESETS: Array<{ id: ConsolePresetId; name: string; desc: string }> = [
  { id: 'obsidian-ops', name: 'Obsidian Ops', desc: 'Dense dark operations shell with cyan telemetry' },
  { id: 'command-center', name: 'Command Center', desc: 'High-contrast NOC shell with strong status colour' },
  { id: 'editorial-clean', name: 'Editorial Clean', desc: 'Warm, airy reading surface with serif headings' },
  { id: 'explorer-tree', name: 'Explorer Tree', desc: 'Sidebar-first navigation with outline cards' },
];

export const WALLBOARD_PRESETS: Array<{ id: WallboardPresetId; name: string; desc: string }> = [
  { id: 'command-center', name: 'NOC Command Center', desc: 'Full-screen telemetry with strong motion cues' },
  { id: 'wall-panel', name: 'Wall Panel', desc: 'Touch-friendly wall display with large data blocks' },
  { id: 'executive-desk', name: 'Executive Desk', desc: 'Warm focus board with calendar and notes' },
  { id: 'ambient-minimal', name: 'Ambient Monolith', desc: 'Calm clock-first wallboard with no decoration' },
];

type ThemeSeed = { light?: PartialThemeTokens; dark?: PartialThemeTokens };

interface CatalogSeed {
  mode: ModeId;
  presetId: string;
  name: string;
  description: string;
  theme: ThemeSeed;
  layout: NonNullable<PresetLayout['app-hub'] | PresetLayout['console'] | PresetLayout['wallboard']>;
  widgets?: PresetWidgets['appHub'];
  shell?: Partial<PresetShell>;
  components?: Partial<PresetComponents>;
  motion?: Partial<PresetMotion>;
  assets?: Partial<PresetAssets>;
}

function widgets(
  left: string[],
  center: string[],
  right: string[],
  showSideWidgets = true,
): PresetWidgets['appHub'] {
  return {
    layout: sanitizeWidgetLayout({ left, center, right }),
    showSideWidgets,
  };
}

function makeBuiltIn(seed: CatalogSeed): PresetDocument {
  const layout: PresetLayout = { [seed.mode]: seed.layout };
  const raw = {
    schema_version: 1,
    id: `${seed.mode}:${seed.presetId}`,
    name: seed.name,
    description: seed.description,
    scope: seed.mode,
    theme: seed.theme,
    shell: { ...DEFAULT_SHELL, ...seed.shell },
    layout,
    components: { ...DEFAULT_COMPONENTS, ...seed.components },
    widgets: seed.mode === 'app-hub' && seed.widgets ? { appHub: seed.widgets } : {},
    motion: { ...DEFAULT_MOTION, ...seed.motion },
    assets: { ...DEFAULT_ASSETS, ...seed.assets },
  };
  const result = sanitizePresetDocument(raw, { builtIn: true });
  if (!result.ok) {
    throw new Error(`Invalid built-in preset ${seed.presetId}: ${result.error}`);
  }
  return result.preset;
}

const APP_HUB_SEEDS: CatalogSeed[] = [
  {
    mode: 'app-hub',
    presetId: 'glass-wallpaper',
    name: 'Glass Wallpaper',
    description: 'Translucent frosted glass over a living wallpaper.',
    theme: {
      dark: {
        bg: '#070b14',
        surface: '#0d1422',
        surfaceElevated: '#141d30',
        border: '#ffffff1f',
        accent: '#c8f560',
        text: '#f5f7fb',
        muted: '#a5aec0',
      },
      light: {
        bg: '#eef3f8',
        surface: '#ffffff',
        surfaceElevated: '#e4ebf4',
        border: '#0f172a1f',
        accent: '#4d7c0f',
        text: '#0f172a',
        muted: '#475569',
      },
    },
    layout: {
      density: 'balanced',
      serviceDisplay: 'tile',
      gridColumns: 'auto',
      tilesPerPage: 'auto',
      showClock: true,
      showWeatherHeader: true,
    },
    widgets: widgets(
      ['bookmarks', 'year'],
      ['today', 'summary'],
      ['weather', 'week', 'host', 'news'],
    ),
    components: { card: 'glass', tile: 'glass', button: 'soft', radius: 'soft' },
    shell: { variant: 'immersive', density: 'comfortable' },
    motion: { level: 'full' },
    assets: {
      appearance: {
        backgroundType: 'gradient',
        presetId: 'aurora',
        blurPx: 16,
        overlayOpacity: 32,
        cardOpacity: 42,
        tileOpacity: 10,
      },
      texture: 'none',
      glow: 'strong',
    },
  },
  {
    mode: 'app-hub',
    presetId: 'app-directory',
    name: 'App Directory',
    description: 'Sharp centered directory with restrained motion.',
    theme: {
      dark: {
        bg: '#0b0f16',
        surface: '#151a23',
        surfaceElevated: '#1b222d',
        border: '#ffffff14',
        accent: '#f5b942',
        text: '#f7f7f5',
        muted: '#a8b0bd',
      },
      light: {
        bg: '#f7f5ef',
        surface: '#fffdf8',
        surfaceElevated: '#efece2',
        border: '#1c19171f',
        accent: '#92400e',
        text: '#1c1917',
        muted: '#57534e',
      },
    },
    layout: {
      density: 'minimal',
      serviceDisplay: 'compact',
      gridColumns: 4,
      tilesPerPage: 'auto',
      showClock: true,
      showWeatherHeader: false,
    },
    widgets: widgets(['bookmarks'], ['today', 'summary'], ['weather'], false),
    components: {
      card: 'flat',
      tile: 'solid',
      button: 'outline',
      nav: 'underline',
      badge: 'outline',
      radius: 'sharp',
      type: 'technical',
    },
    shell: { variant: 'editorial', density: 'compact' },
    motion: { level: 'reduced', pulse: false, parallax: false, ambient: false },
    assets: {
      appearance: {
        backgroundType: 'gradient',
        presetId: 'midnight',
        blurPx: 0,
        overlayOpacity: 20,
        cardOpacity: 55,
        tileOpacity: 12,
      },
      texture: 'grid',
      glow: 'none',
    },
  },
  {
    mode: 'app-hub',
    presetId: 'obsidian-bento',
    name: 'Obsidian Bento',
    description: 'Matte bento workspace with sky-blue telemetry.',
    theme: {
      dark: {
        bg: '#050608',
        surface: '#0d0f14',
        surfaceElevated: '#14171f',
        border: '#ffffff12',
        accent: '#7dd3fc',
        text: '#f2f4f8',
        muted: '#9aa4b2',
      },
      light: {
        bg: '#eef1f6',
        surface: '#ffffff',
        surfaceElevated: '#e2e8f0',
        border: '#0f172a1c',
        accent: '#0369a1',
        text: '#0f172a',
        muted: '#475569',
      },
    },
    layout: {
      density: 'full',
      serviceDisplay: 'tile',
      gridColumns: 'auto',
      tilesPerPage: 'auto',
      showClock: true,
      showWeatherHeader: true,
    },
    widgets: widgets(
      ['bookmarks', 'year'],
      ['today', 'summary'],
      ['weather', 'week', 'host', 'news'],
    ),
    components: {
      card: 'elevated',
      tile: 'solid',
      button: 'solid',
      nav: 'filled',
      badge: 'soft',
      radius: 'soft',
      type: 'technical',
    },
    shell: { variant: 'sidebar', density: 'comfortable' },
    motion: { level: 'reduced', pulse: true, parallax: false, ambient: false },
    assets: {
      appearance: {
        backgroundType: 'gradient',
        presetId: 'midnight',
        blurPx: 8,
        overlayOpacity: 30,
        cardOpacity: 60,
        tileOpacity: 10,
      },
      texture: 'none',
      glow: 'soft',
    },
  },
  {
    mode: 'app-hub',
    presetId: 'tactile-console',
    name: 'Tactile Console',
    description: 'Hardware-pad grid with high-touch controls.',
    theme: {
      dark: {
        bg: '#0a0c10',
        surface: '#12161f',
        surfaceElevated: '#1a202b',
        border: '#ffffff1f',
        accent: '#c8f560',
        text: '#f4f5f7',
        muted: '#a3acb9',
      },
      light: {
        bg: '#f3f4f6',
        surface: '#ffffff',
        surfaceElevated: '#e5e7eb',
        border: '#1118271f',
        accent: '#4d7c0f',
        text: '#111827',
        muted: '#4b5563',
      },
    },
    layout: {
      density: 'full',
      serviceDisplay: 'tile',
      gridColumns: 5,
      tilesPerPage: 12,
      showClock: true,
      showWeatherHeader: true,
    },
    widgets: widgets(
      ['bookmarks', 'year'],
      ['today', 'summary'],
      ['weather', 'week', 'host', 'news'],
    ),
    components: {
      card: 'tactile',
      tile: 'outline',
      button: 'soft',
      nav: 'glow',
      badge: 'outline',
      radius: 'soft',
      type: 'bold',
    },
    shell: { variant: 'command', density: 'comfortable' },
    motion: { level: 'full' },
    assets: {
      appearance: {
        backgroundType: 'gradient',
        presetId: 'aurora',
        blurPx: 10,
        overlayOpacity: 40,
        cardOpacity: 55,
        tileOpacity: 12,
      },
      texture: 'none',
      glow: 'strong',
    },
  },
  {
    mode: 'app-hub',
    presetId: 'pipeline-topology',
    name: 'Pipeline & Topology',
    description: 'Node-flow layout with grid texture and mono type.',
    theme: {
      dark: {
        bg: '#071018',
        surface: '#0c1824',
        surfaceElevated: '#122334',
        border: '#7dd3fc26',
        accent: '#34d399',
        text: '#e8f4f2',
        muted: '#9bb3b3',
      },
      light: {
        bg: '#ecfdf5',
        surface: '#ffffff',
        surfaceElevated: '#d1fae5',
        border: '#04785726',
        accent: '#047857',
        text: '#06281f',
        muted: '#3f5f58',
      },
    },
    layout: {
      density: 'balanced',
      serviceDisplay: 'row',
      gridColumns: 4,
      tilesPerPage: 12,
      showClock: true,
      showWeatherHeader: false,
    },
    widgets: widgets(
      ['network', 'host'],
      ['summary', 'docker'],
      ['proxmox', 'storage', 'alerts', 'weather'],
    ),
    components: {
      card: 'outline',
      tile: 'dashed',
      button: 'ghost',
      nav: 'minimal',
      badge: 'outline',
      radius: 'sharp',
      type: 'technical',
    },
    shell: { variant: 'command', density: 'compact' },
    motion: { level: 'none', pulse: false, parallax: false, ambient: false },
    assets: {
      appearance: {
        backgroundType: 'gradient',
        presetId: 'ocean',
        blurPx: 0,
        overlayOpacity: 25,
        cardOpacity: 40,
        tileOpacity: 8,
      },
      texture: 'grid',
      glow: 'none',
    },
  },
];

const CONSOLE_SEEDS: CatalogSeed[] = [
  {
    mode: 'console',
    presetId: 'obsidian-ops',
    name: 'Obsidian Ops',
    description: 'Dense dark operations shell with cyan telemetry.',
    theme: {
      dark: {
        bg: '#070a0f',
        surface: '#0e131b',
        surfaceElevated: '#151c27',
        border: '#ffffff14',
        accent: '#8be9fd',
        text: '#eef3f8',
        muted: '#9aa7b5',
      },
      light: {
        bg: '#f1f5f9',
        surface: '#ffffff',
        surfaceElevated: '#e2e8f0',
        border: '#0f172a1c',
        accent: '#0369a1',
        text: '#0f172a',
        muted: '#475569',
      },
    },
    layout: { explorerSidebar: false, density: 'compact' },
    shell: { variant: 'command', density: 'compact' },
    components: {
      card: 'flat',
      tile: 'solid',
      button: 'soft',
      nav: 'glow',
      badge: 'soft',
      radius: 'sharp',
      type: 'technical',
    },
    motion: { level: 'reduced', pulse: true, parallax: false, ambient: false },
    assets: { texture: 'none', glow: 'soft' },
  },
  {
    mode: 'console',
    presetId: 'command-center',
    name: 'Command Center',
    description: 'High-contrast NOC shell with strong status colour.',
    theme: {
      dark: {
        bg: '#05080a',
        surface: '#0b1115',
        surfaceElevated: '#111a20',
        border: '#34d39926',
        accent: '#22c55e',
        text: '#edfdf3',
        muted: '#9bb7a6',
      },
      light: {
        bg: '#f0fdf4',
        surface: '#ffffff',
        surfaceElevated: '#dcfce7',
        border: '#15803d26',
        accent: '#15803d',
        text: '#052e16',
        muted: '#4b5563',
      },
    },
    layout: { explorerSidebar: false, density: 'compact' },
    shell: { variant: 'command', density: 'compact', showBreadcrumbs: false },
    components: {
      card: 'elevated',
      tile: 'solid',
      button: 'solid',
      nav: 'filled',
      badge: 'solid',
      radius: 'sharp',
      type: 'technical',
    },
    motion: { level: 'full' },
    assets: { texture: 'grid', glow: 'strong' },
  },
  {
    mode: 'console',
    presetId: 'editorial-clean',
    name: 'Editorial Clean',
    description: 'Warm, airy reading surface with serif headings.',
    theme: {
      light: {
        bg: '#f7f5ef',
        surface: '#fffdf8',
        surfaceElevated: '#efece2',
        border: '#1c19171f',
        accent: '#9a3412',
        text: '#1c1917',
        muted: '#57534e',
      },
      dark: {
        bg: '#12100e',
        surface: '#1a1714',
        surfaceElevated: '#241f1a',
        border: '#ffffff14',
        accent: '#fdba74',
        text: '#faf7f2',
        muted: '#c4b9a8',
      },
    },
    layout: { explorerSidebar: false, density: 'comfortable' },
    shell: { variant: 'editorial', density: 'comfortable' },
    components: {
      card: 'flat',
      tile: 'solid',
      button: 'outline',
      nav: 'underline',
      badge: 'outline',
      radius: 'soft',
      type: 'editorial',
    },
    motion: { level: 'reduced', pulse: false, parallax: false, ambient: false },
    assets: { texture: 'noise', glow: 'none' },
  },
  {
    mode: 'console',
    presetId: 'explorer-tree',
    name: 'Explorer Tree',
    description: 'Sidebar-first navigation with outline cards.',
    theme: {
      dark: {
        bg: '#0b1220',
        surface: '#111a2e',
        surfaceElevated: '#17233c',
        border: '#93c5fd26',
        accent: '#93c5fd',
        text: '#eef4ff',
        muted: '#a5b4cf',
      },
      light: {
        bg: '#eff6ff',
        surface: '#ffffff',
        surfaceElevated: '#dbeafe',
        border: '#1d4ed826',
        accent: '#1d4ed8',
        text: '#0f172a',
        muted: '#475569',
      },
    },
    layout: { explorerSidebar: true, density: 'compact' },
    shell: { variant: 'sidebar', density: 'compact' },
    components: {
      card: 'outline',
      tile: 'outline',
      button: 'ghost',
      nav: 'underline',
      badge: 'outline',
      radius: 'sharp',
      type: 'neutral',
    },
    motion: { level: 'reduced', pulse: false, parallax: false, ambient: false },
    assets: { texture: 'grid', glow: 'none' },
  },
];

const WALLBOARD_SEEDS: CatalogSeed[] = [
  {
    mode: 'wallboard',
    presetId: 'command-center',
    name: 'NOC Command Center',
    description: 'Full-screen telemetry with strong motion cues.',
    theme: {
      dark: {
        bg: '#000000',
        surface: '#07110b',
        surfaceElevated: '#0d1811',
        border: '#4ade8026',
        accent: '#4ade80',
        text: '#f0fff4',
        muted: '#a0c4aa',
      },
      light: {
        bg: '#f0fdf4',
        surface: '#ffffff',
        surfaceElevated: '#dcfce7',
        border: '#15803d26',
        accent: '#15803d',
        text: '#052e16',
        muted: '#4b5563',
      },
    },
    layout: { density: 'wall', showChrome: false, autoCycleSec: 15 },
    shell: { variant: 'immersive', density: 'compact', showTopbar: false, showBreadcrumbs: false },
    components: {
      card: 'outline',
      tile: 'solid',
      button: 'solid',
      nav: 'filled',
      badge: 'solid',
      radius: 'sharp',
      type: 'technical',
    },
    motion: { level: 'full' },
    assets: { texture: 'scanline', glow: 'strong' },
  },
  {
    mode: 'wallboard',
    presetId: 'wall-panel',
    name: 'Wall Panel',
    description: 'Touch-friendly wall display with large data blocks.',
    theme: {
      dark: {
        bg: '#020617',
        surface: '#071226',
        surfaceElevated: '#0c1b36',
        border: '#38bdf826',
        accent: '#38bdf8',
        text: '#eff6ff',
        muted: '#a8bdd8',
      },
      light: {
        bg: '#f0f9ff',
        surface: '#ffffff',
        surfaceElevated: '#e0f2fe',
        border: '#0369a126',
        accent: '#0369a1',
        text: '#0f172a',
        muted: '#475569',
      },
    },
    layout: { density: 'wall', showChrome: false, autoCycleSec: 30 },
    shell: { variant: 'immersive', density: 'comfortable', showTopbar: false, showBreadcrumbs: false },
    components: {
      card: 'flat',
      tile: 'solid',
      button: 'solid',
      nav: 'minimal',
      badge: 'solid',
      radius: 'sharp',
      type: 'technical',
    },
    motion: { level: 'reduced', pulse: true, parallax: false, ambient: false },
    assets: { texture: 'none', glow: 'soft' },
  },
  {
    mode: 'wallboard',
    presetId: 'executive-desk',
    name: 'Executive Desk',
    description: 'Warm focus board with calendar and notes.',
    theme: {
      light: {
        bg: '#f5f1e8',
        surface: '#fffcf5',
        surfaceElevated: '#eae3d5',
        border: '#78350f1f',
        accent: '#78350f',
        text: '#1c1917',
        muted: '#57534e',
      },
      dark: {
        bg: '#14110d',
        surface: '#1d1813',
        surfaceElevated: '#292118',
        border: '#fbbf2426',
        accent: '#fbbf24',
        text: '#fdf8ef',
        muted: '#c8b9a3',
      },
    },
    layout: { density: 'comfortable', showChrome: false, autoCycleSec: 60 },
    shell: { variant: 'editorial', density: 'comfortable', showTopbar: false, showBreadcrumbs: false },
    components: {
      card: 'elevated',
      tile: 'solid',
      button: 'outline',
      nav: 'underline',
      badge: 'outline',
      radius: 'round',
      type: 'editorial',
    },
    motion: { level: 'reduced', pulse: false, parallax: false, ambient: false },
    assets: { texture: 'noise', glow: 'none' },
  },
  {
    mode: 'wallboard',
    presetId: 'ambient-minimal',
    name: 'Ambient Monolith',
    description: 'Calm clock-first wallboard with no decoration.',
    theme: {
      dark: {
        bg: '#0c0d10',
        surface: '#141519',
        surfaceElevated: '#1b1c22',
        border: '#ffffff12',
        accent: '#a5b4fc',
        text: '#f4f4f5',
        muted: '#a1a1aa',
      },
      light: {
        bg: '#f4f4f5',
        surface: '#ffffff',
        surfaceElevated: '#e4e4e7',
        border: '#18181b1c',
        accent: '#4338ca',
        text: '#18181b',
        muted: '#52525b',
      },
    },
    layout: { density: 'wall', showChrome: false, autoCycleSec: 120 },
    shell: { variant: 'immersive', density: 'comfortable', showTopbar: false, showBreadcrumbs: false },
    components: {
      card: 'flat',
      tile: 'outline',
      button: 'ghost',
      nav: 'minimal',
      badge: 'outline',
      radius: 'soft',
      type: 'neutral',
    },
    motion: { level: 'none', pulse: false, parallax: false, ambient: false },
    assets: { texture: 'none', glow: 'none' },
  },
];

export const BUILT_IN_PRESETS: PresetDocument[] = [
  ...APP_HUB_SEEDS.map(makeBuiltIn),
  ...CONSOLE_SEEDS.map(makeBuiltIn),
  ...WALLBOARD_SEEDS.map(makeBuiltIn),
];

const TOPOLOGY_PRESET_IDS: Record<ModeId, string> = {
  'app-hub': 'app-hub:pipeline-topology',
  console: 'console:explorer-tree',
  wallboard: 'wallboard:command-center',
};

for (const [mode, presetId] of Object.entries(TOPOLOGY_PRESET_IDS) as Array<[ModeId, string]>) {
  const preset = BUILT_IN_PRESETS.find((item) => item.id === presetId);
  if (preset) {
    preset.topology = {
      diagramStyle: mode === 'app-hub' ? 'service-mesh' : mode === 'console' ? 'clean-tree' : 'radial',
      widgetDisplay: mode === 'wallboard' ? 'summary' : 'mini-diagram',
      skin: mode === 'wallboard' ? 'neon' : 'standard',
    };
  }
}

const BUILT_IN_BY_ID = new Map(BUILT_IN_PRESETS.map((preset) => [preset.id, preset]));

export function builtInPresetId(mode: ModeId, presetId: string): string {
  return `${mode}:${presetId}`;
}

export function getBuiltInPresetById(id: string): PresetDocument | undefined {
  return BUILT_IN_BY_ID.get(id);
}

export function findBuiltInPreset(mode: ModeId, presetId: string): PresetDocument | undefined {
  return BUILT_IN_BY_ID.get(builtInPresetId(mode, presetId));
}

export function defaultBuiltInPreset(mode: ModeId): PresetDocument {
  if (mode === 'app-hub') {
    return getBuiltInPresetById(builtInPresetId('app-hub', 'glass-wallpaper'))!;
  }
  if (mode === 'console') {
    return getBuiltInPresetById(builtInPresetId('console', 'obsidian-ops'))!;
  }
  return getBuiltInPresetById(builtInPresetId('wallboard', 'command-center'))!;
}

export function builtInPresetsForMode(mode: ModeId): PresetDocument[] {
  return BUILT_IN_PRESETS.filter((preset) => preset.scope === mode);
}
