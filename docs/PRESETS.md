# Preset Engine (v3.1.0)

Homelab OS presets are declarative layout documents. A preset may change the
theme token pack, application shell, per-mode layout, component variants,
widget placement, motion profile, local assets, and topology presentation. It
cannot inject HTML, CSS, JavaScript, remote fonts, or new widget identifiers.

## Canonical modes

| Mode | Route | Internal ID | Preset id prefix |
| --- | --- | --- | --- |
| App Hub | `/` | `app-hub` | `app-hub:` |
| Operations Console | `/console` | `console` | `console:` |
| Wallboard | `/wallboard` | `wallboard` | `wallboard:` |

Legacy `/launcher`, `/dashboard`, and `/kiosk` URLs redirect to the canonical
routes and preserve query strings and hashes. Legacy mode identifiers are only
accepted by the migration layer.

## Document schema

```jsonc
{
  "schema_version": 1,
  "id": "app-hub:my-preset",
  "name": "My Preset",
  "description": "Optional summary",
  "scope": "app-hub", // app-hub | console | wallboard | full-bundle
  "theme": {
    "light": { "accent": "#15803d", "bg": "#f4f6f9", "surface": "#ffffff" },
    "dark": { "accent": "#c8f560", "bg": "#090b10", "surface": "#11151e" }
  },
  "themes": {
    "app-hub": { "dark": { "accent": "#38bdf8" } }
  },
  "shell": {
    "variant": "sidebar", // sidebar | command | editorial | immersive
    "density": "comfortable", // comfortable | compact
    "showTopbar": true,
    "showBreadcrumbs": true
  },
  "layout": {
    "app-hub": {
      "density": "balanced",
      "serviceDisplay": "tile",
      "gridColumns": "auto",
      "tilesPerPage": "auto",
      "showClock": true,
      "showWeatherHeader": true
    },
    "console": { "explorerSidebar": false, "density": "comfortable" },
    "wallboard": { "density": "wall", "showChrome": false, "autoCycleSec": 15 }
  },
  "components": {
    "card": "tactile", // tactile | glass | flat | elevated | outline
    "button": "solid", // solid | soft | outline | ghost | pill
    "tile": "glass", // glass | solid | outline | dashed | glow
    "nav": "glow", // glow | underline | filled | minimal
    "badge": "soft", // soft | outline | solid
    "radius": "soft", // sharp | soft | round
    "type": "neutral" // neutral | technical | editorial | bold
  },
  "widgets": {
    "appHub": {
      "layout": {
        "left": ["bookmarks", "year"],
        "center": ["today", "summary"],
        "right": ["weather", "week"],
        "hidden": ["calendar"]
      },
      "showSideWidgets": true
    }
  },
  "motion": {
    "level": "full", // full | reduced | none
    "pulse": true,
    "parallax": true,
    "ambient": true
  },
  "assets": {
    "appearance": {
      "backgroundType": "gradient",
      "presetId": "aurora",
      "blurPx": 12,
      "overlayOpacity": 35,
      "cardOpacity": 46,
      "tileOpacity": 8
    },
    "wallpaperUrl": "/static/backgrounds/example.jpg",
    "texture": "grid", // none | grid | noise | scanline
    "glow": "soft" // none | soft | strong
  },
  "topology": {
    "diagramStyle": "top-down", // top-down | flow-canvas | radial | clean-tree | service-mesh
    "widgetDisplay": "mini-diagram", // mini-diagram | summary
    "skin": "standard" // standard | neon
  }
}
```

Only fields listed above are read. Unknown fields, unknown widget ids, invalid
enum values, `javascript:` URLs, and remote wallpaper URLs are discarded.

## Built-in presets

Five App Hub, four Operations Console, and four Wallboard presets ship in
`frontend/src/presets/catalog.ts`. Built-in ids use `mode:preset-id`; for
example `app-hub:glass-wallpaper` and `console:command-center`.

## Selection UI

Settings → Presets shows one dropdown per mode. Built-in presets and custom
presets that apply to that mode are grouped in the list. Choosing an option
applies the preset's theme, shell, layout, component variants and widgets, and
the selection syncs through `layout_json.presetSelection`. The delete action
applies only to the selected custom preset; when an active custom preset is
deleted, that mode falls back to its default built-in preset. Built-in presets
cannot be deleted.

## Colours and accessibility

- Theme packs define light and dark tokens.
- Per-mode overrides may refine a preset without changing its base pack.
- User overrides are keyed by `mode -> preset id -> light|dark` and support
  accent, background, surface, text, and muted tokens.
- Every resolved palette is corrected to WCAG AA before rendering. Text and
  muted tokens target 4.5:1; status accents and focus rings target 3:1.
- Accent button text is chosen automatically from the accent luminance.
- The colour panel supports resetting one token, one preset/theme pair, or all
  overrides.

## Limits

| Limit | Value |
| --- | --- |
| Custom presets per user | 30 |
| Preset JSON size | 256 KB |
| Saved colour swatches | 18 |
| Aggregate `layout_json` size | 4 MB (frontend and backend) |

## Storage and sync

| Key | Scope |
| --- | --- |
| `homelab_os_preset_selection_v1` | Local cache of the selected preset per mode |
| `homelab_os_custom_presets_v1` | Local cache of imported presets |
| `homelab_os_device_performance_v1` | Device-only performance override (never synced) |
| `layout_json.customPresets` | Synced custom presets |
| `layout_json.presetSelection` | Synced selection per mode |
| `layout_json.performancePrefs` | Synced performance defaults |
| `layout_json.colorPrefs` | Synced theme preference and colour overrides |

Older `homelab_os_imported_presets_v1` documents and global colour preferences
are migrated on first load.

## Performance model

- **Low-performance mode** disables decorative texture, glow, motion, and blur
  regardless of the preset.
- Individual toggles disable blur, transitions, or pulse effects while the
  master toggle is off.
- The synced preference is the account default.
- **This device only** stores a local override and never sends it to the
  backend.
- `prefers-reduced-motion` reduces preset motion to `reduced` unless the preset
  already requests `none`.

## Validation

```powershell
cd apps/homelab-os/frontend
npm run check:presets
npm run build
npm run lint
```

`check:presets` validates catalog round-trips, WCAG AA contrast, limits, legacy
migration, hostile input sanitisation, colour override correction, and runtime
performance behaviour. Backend contract tests additionally enforce the 4 MB
aggregate layout limit.
