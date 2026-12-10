"""Contract tests for the preset payload accepted by the dashboard API."""
import sys
from pathlib import Path

import pytest
from pydantic import ValidationError

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.schemas.dashboard import LAYOUT_MAX_BYTES, DashboardPreferencesUpdate  # noqa: E402


def test_layout_accepts_preset_engine_payload():
    payload = DashboardPreferencesUpdate(
        layout={
            "layoutPrefs": {"density": "balanced", "gridColumns": "auto"},
            "performancePrefs": {"lowPerformance": False, "disableBlur": False},
            "colorPrefs": {
                "themeMode": "system",
                "savedColors": ["#c8f560"],
                "overrides": {"app-hub": {"app-hub:glass-wallpaper": {"dark": {"accentColor": "#c8f560"}}}},
            },
            "customPresets": [{"schema_version": 1, "id": "custom-preset", "name": "Custom"}],
            "presetSelection": {
                "app-hub": {"source": "builtin", "id": "app-hub:glass-wallpaper"},
                "console": {"source": "builtin", "id": "console:obsidian-ops"},
                "wallboard": {"source": "builtin", "id": "wallboard:command-center"},
            },
        }
    )
    assert payload.layout["presetSelection"]["console"]["id"] == "console:obsidian-ops"


def test_layout_rejects_payload_over_aggregate_limit():
    with pytest.raises(ValidationError):
        DashboardPreferencesUpdate(layout={"blob": "x" * LAYOUT_MAX_BYTES})


def test_layout_rejects_non_json_values():
    with pytest.raises(ValidationError):
        DashboardPreferencesUpdate(layout={"bad": {1, 2, 3}})
