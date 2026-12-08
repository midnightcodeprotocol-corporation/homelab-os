/**
 * Preset engine contract checks.
 *
 * Runs directly with Node's native TypeScript type stripping:
 *   npm run check:presets
 */
import { MODE_ORDER } from '../src/config/modes.ts';
import { ALL_WIDGET_IDS, sanitizeWidgetLayout } from '../src/config/widgets.ts';
import {
  BUILT_IN_PRESETS,
  defaultBuiltInPreset,
  getBuiltInPresetById,
} from '../src/presets/catalog.ts';
import { contrastRatio } from '../src/presets/contrast.ts';
import { buildPresetRuntime } from '../src/presets/runtime.ts';
import {
  BASE_THEME,
  DEFAULT_COLOR_PREFS,
  DEFAULT_PERFORMANCE_PREFS,
  DEFAULT_TOPOLOGY_PREFS,
  PRESET_LIMITS,
  clearColorOverride,
  clonePreset,
  contrastWarnings,
  emptyColorOverrides,
  parsePresetJson,
  presetAppliesToMode,
  presetByteLength,
  resolveThemeTokens,
  sanitizeColorPrefs,
  sanitizePresetDocument,
  sanitizePresetList,
  sanitizeTopologyPrefs,
  serializePreset,
  type PresetDocument,
} from '../src/presets/schema.ts';

let checks = 0;

function check(condition: unknown, message: string): asserts condition {
  checks += 1;
  if (!condition) {
    throw new Error(message);
  }
}

function minimalPreset(id: string, scope: PresetDocument['scope'] = 'app-hub'): PresetDocument {
  const base = clonePreset(defaultBuiltInPreset('app-hub'));
  delete base.built_in;
  return { ...base, id, name: `Preset ${id}`, scope };
}

// 1. Catalog integrity.
check(BUILT_IN_PRESETS.length === 13, `Expected 13 built-in presets, found ${BUILT_IN_PRESETS.length}`);
const seenIds = new Set<string>();
for (const preset of BUILT_IN_PRESETS) {
  check(preset.built_in === true, `${preset.id} must be marked built_in`);
  check(!seenIds.has(preset.id), `Duplicate built-in preset id ${preset.id}`);
  seenIds.add(preset.id);
  check(preset.scope !== 'full-bundle', `${preset.id} must target one mode`);
  check(preset.id.startsWith(`${preset.scope}:`), `${preset.id} must use the mode:preset id format`);
  check(getBuiltInPresetById(preset.id) === preset, `Lookup failed for ${preset.id}`);
  check(presetByteLength(preset) < PRESET_LIMITS.maxPresetBytes, `${preset.id} exceeds the size limit`);
  if (preset.topology) {
    check(
      ['top-down', 'flow-canvas', 'radial', 'clean-tree', 'service-mesh'].includes(preset.topology.diagramStyle),
      `${preset.id} has an invalid topology layout`,
    );
    check(
      preset.topology.skin === 'standard' || preset.topology.skin === 'neon',
      `${preset.id} has an invalid topology skin`,
    );
  }

  const roundTrip = sanitizePresetDocument(JSON.parse(serializePreset(preset)), { builtIn: true });
  check(roundTrip.ok, `${preset.id} failed round-trip sanitization: ${roundTrip.ok ? '' : roundTrip.error}`);
  if (roundTrip.ok) {
    check(roundTrip.preset.id === preset.id, `${preset.id} changed id during round-trip`);
  }

  for (const themeName of ['light', 'dark'] as const) {
    for (const mode of MODE_ORDER) {
      if (!presetAppliesToMode(preset.scope, mode)) continue;
      const resolved = resolveThemeTokens(preset, mode, themeName, DEFAULT_COLOR_PREFS);
      const warnings = contrastWarnings(resolved.tokens);
      check(
        warnings.length === 0,
        `${preset.id} (${mode}, ${themeName}) fails WCAG AA: ${warnings.join(', ')}`,
      );
      check(
        contrastRatio(resolved.tokens.accentText, resolved.tokens.accent) >= 4.5,
        `${preset.id} accent text lacks contrast on ${themeName}`,
      );
    }
  }
}

for (const mode of MODE_ORDER) {
  const fallback = defaultBuiltInPreset(mode);
  check(fallback.scope === mode, `Default preset for ${mode} has scope ${fallback.scope}`);
}

// 2. Base token packs are accessible in both themes.
for (const themeName of ['light', 'dark'] as const) {
  check(
    contrastWarnings(BASE_THEME[themeName]).length === 0,
    `Base ${themeName} theme fails WCAG AA`,
  );
}

// 3. Legacy preset documents migrate to the canonical scopes and values.
const legacy = {
  schema_version: 1,
  scope: 'app_hub',
  id: 'legacy-preset',
  name: 'Legacy Preset',
  description: 'Old snake_case preset',
  colors: { accentColor: '#ff0000', bgBaseColor: '#050505', cardSurfaceColor: '#111111' },
  performance: { lowPerformance: true },
  app_hub: {
    preset_id: 'glass-wallpaper',
    layout: { density: 'minimal', gridColumns: 'auto' },
    widgets: { left: ['today'], center: [], right: [], hidden: [] },
    show_side_widgets: false,
  },
  operations_console: { explorer_sidebar: true },
  wallboard: { auto_cycle_sec: 42 },
};
const migrated = sanitizePresetDocument(legacy);
check(migrated.ok, `Legacy preset migration failed: ${migrated.ok ? '' : migrated.error}`);
if (migrated.ok) {
  check(migrated.preset.scope === 'app-hub', 'Legacy app_hub scope was not migrated');
  check(migrated.preset.motion.level === 'none', 'Legacy low-performance flag was not migrated to motion');
  check(migrated.preset.layout['app-hub']?.density === 'minimal', 'Legacy App Hub layout was not kept');
  check(migrated.preset.widgets.appHub?.showSideWidgets === false, 'Legacy widget visibility was not kept');
}

const legacyList = sanitizePresetList([legacy]);
check(legacyList.presets.length === 1, 'Legacy preset list migration dropped the preset');
const migratedList = sanitizePresetList(legacyList.presets);
check(migratedList.presets.length === 1, 'Migrated preset list failed re-sanitization');

// 4. Untrusted fields and executable content are discarded.
const hostile = sanitizePresetDocument({
  schema_version: 1,
  scope: 'console',
  id: 'Hostile Preset',
  name: 'Hostile Preset',
  description: '<script>alert(1)</script>',
  theme: { dark: { accent: 'javascript:alert(1)' } },
  shell: { variant: '<script>', density: 'ultra' },
  layout: { console: { explorerSidebar: true, density: 'compact' }, 'app-hub': { density: 'minimal' } },
  components: { card: 'explode', button: 'solid' },
  widgets: { appHub: { layout: { left: ['evil-widget'], center: [], right: [], hidden: [] } } },
  assets: { wallpaperUrl: 'javascript:alert(1)', texture: 'grid', glow: 'nuclear' },
  extra_field: '<script>alert(1)</script>',
});
check(hostile.ok, `Hostile preset should still sanitize: ${hostile.ok ? '' : hostile.error}`);
if (hostile.ok) {
  const serialized = JSON.stringify(hostile.preset);
  check(hostile.preset.scope === 'console', 'Hostile preset scope was not normalized');
  check(!serialized.includes('javascript:'), 'Executable URL survived sanitization');
  check(!serialized.includes('evil-widget'), 'Unknown widget id survived sanitization');
  check(!serialized.includes('extra_field'), 'Unknown field survived sanitization');
  check(hostile.preset.shell.variant === 'sidebar', 'Invalid shell variant was not replaced');
  check(hostile.preset.components.card === 'tactile', 'Invalid card variant was not replaced');
  check(hostile.preset.assets.texture === 'grid', 'Valid texture was not kept');
  check(hostile.preset.assets.wallpaperUrl === undefined, 'Executable wallpaper URL was not removed');
}

// 5. Data-backed planner widgets are part of the fixed registry and survive layouts.
for (const id of ['calendar', 'task-list', 'kanban', 'timer'] as const) {
  check(ALL_WIDGET_IDS.includes(id), `Widget ${id} is missing from the fixed registry`);
}
const plannerLayout = sanitizeWidgetLayout({
  left: [],
  center: ['calendar', 'task-list', 'kanban', 'timer'],
  right: [],
  hidden: [],
});
check(
  (['calendar', 'task-list', 'kanban', 'timer'] as const).every((id) => plannerLayout.center.includes(id)),
  'Planner widgets did not survive layout sanitization',
);

const hostileTopology = sanitizeTopologyPrefs({ diagramStyle: '<script>', widgetDisplay: 'evil', skin: 'glow' });
check(
  hostileTopology.diagramStyle === DEFAULT_TOPOLOGY_PREFS.diagramStyle
    && hostileTopology.widgetDisplay === DEFAULT_TOPOLOGY_PREFS.widgetDisplay
    && hostileTopology.skin === DEFAULT_TOPOLOGY_PREFS.skin,
  'Invalid topology preferences were not reset to defaults',
);
for (const style of ['top-down', 'flow-canvas', 'radial', 'clean-tree', 'service-mesh'] as const) {
  const parsed = sanitizeTopologyPrefs({ diagramStyle: style, widgetDisplay: 'summary', skin: 'neon' });
  check(parsed.diagramStyle === style && parsed.skin === 'neon', `Topology layout ${style} was not preserved`);
}
check(
  BUILT_IN_PRESETS.some((preset) => preset.topology?.skin === 'neon'),
  'At least one built-in preset must demonstrate the Neon topology skin',
);

// 5. Limits: custom presets, saved colours, and file bytes.
const many = Array.from({ length: 35 }, (_, index) =>
  minimalPreset(`custom-${index}`, index % 3 === 0 ? 'console' : 'app-hub'),
);
const limited = sanitizePresetList(many);
check(
  limited.presets.length === PRESET_LIMITS.maxCustomPresets,
  `Preset limit not enforced: ${limited.presets.length}`,
);
check(limited.warnings.length > 0, 'Preset limit must report a warning');

const swatches = sanitizeColorPrefs({
  savedColors: Array.from({ length: 24 }, (_, index) => `#${(index + 1).toString(16).padStart(6, '0')}`),
});
check(swatches.savedColors.length === PRESET_LIMITS.maxSavedColors, 'Saved colour limit not enforced');
check(swatches.overrides['app-hub'] !== undefined, 'Colour overrides must include every mode');

const oversizedFile = parsePresetJson(
  JSON.stringify({ ...minimalPreset('too-big'), padding: 'x'.repeat(PRESET_LIMITS.maxPresetBytes) }),
);
check(!oversizedFile.ok, 'Oversized preset files must be rejected');

// 6. User colour overrides are corrected back to WCAG AA.
const preset = defaultBuiltInPreset('app-hub');
const overrides = emptyColorOverrides();
overrides['app-hub'][preset.id] = {
  dark: {
    accentColor: '#020202',
    bgBaseColor: '#010101',
    cardSurfaceColor: '#030303',
    textColor: '#040404',
    mutedColor: '#050505',
  },
};
const overridePrefs = { ...DEFAULT_COLOR_PREFS, overrides };
const corrected = resolveThemeTokens(preset, 'app-hub', 'dark', overridePrefs);
check(
  contrastWarnings(corrected.tokens).length === 0,
  `User colour overrides were not corrected: ${contrastWarnings(corrected.tokens).join(', ')}`,
);
check(corrected.fixes.length > 0, 'User colour overrides should report contrast fixes');

const cleared = clearColorOverride(overridePrefs, 'app-hub', preset.id, 'dark', ['textColor']);
check(
  cleared.overrides['app-hub'][preset.id]?.dark?.textColor === undefined,
  'Token-level reset did not remove the text override',
);

// 7. Runtime respects performance and reduced motion.
const lowPerformance = buildPresetRuntime({
  preset,
  mode: 'app-hub',
  theme: 'dark',
  colorPrefs: DEFAULT_COLOR_PREFS,
  performance: { ...DEFAULT_PERFORMANCE_PREFS, lowPerformance: true },
  reduceMotion: false,
});
check(lowPerformance.motionLevel === 'none', 'Low-performance mode must disable motion');
check(lowPerformance.attributes.motion === 'none', 'Runtime motion attribute was not disabled');
check(lowPerformance.attributes.glow === 'none', 'Low-performance mode must disable glow');
check(lowPerformance.attributes.texture === 'none', 'Low-performance mode must disable texture');

const reducedMotion = buildPresetRuntime({
  preset: { ...preset, motion: { ...preset.motion, level: 'full' } },
  mode: 'app-hub',
  theme: 'dark',
  colorPrefs: DEFAULT_COLOR_PREFS,
  performance: DEFAULT_PERFORMANCE_PREFS,
  reduceMotion: true,
});
check(reducedMotion.motionLevel === 'reduced', 'prefers-reduced-motion must reduce preset motion');

const fullMotion = buildPresetRuntime({
  preset,
  mode: 'app-hub',
  theme: 'light',
  colorPrefs: DEFAULT_COLOR_PREFS,
  performance: DEFAULT_PERFORMANCE_PREFS,
  reduceMotion: false,
});
check(fullMotion.tokens.bg === preset.theme.light.bg, 'Runtime must use the requested theme tokens');
check(fullMotion.cssVars['--color-accent'] === fullMotion.tokens.accent, 'Runtime must expose CSS variables');
check(fullMotion.attributes.mode === 'app-hub', 'Runtime must expose the active mode');
check(fullMotion.attributes.preset === preset.id, 'Runtime must expose the active preset');

console.log(`Preset checks passed: ${checks} assertions across ${BUILT_IN_PRESETS.length} built-in presets.`);
