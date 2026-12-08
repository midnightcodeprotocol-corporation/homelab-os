"""Load a declarative Homelab OS seed YAML into the local database.

This is intentionally a data-only loader: it never probes services, calls
integrations, sends WoL packets, or imports credentials from legacy widgets.
Run it from the repository with the backend virtual environment active.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import yaml

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import SessionLocal, init_db  # noqa: E402
from app.models.auth import User  # noqa: E402
from app.models.dashboard import LauncherShortcut, QuickNote, UserPreference  # noqa: E402
from app.models.network import NetworkDevice  # noqa: E402
from app.models.service import ServiceItem  # noqa: E402
from app.models.system import AppSetting  # noqa: E402
from app.schemas.dashboard import LauncherShortcutCreate  # noqa: E402
from app.schemas.service import ServiceCreate  # noqa: E402
from app.services.catalog import apply_service_fields  # noqa: E402
from app.services.legacy_import import import_network_yaml, import_services_yaml  # noqa: E402


def _read_yaml(path: Path) -> dict[str, Any]:
    parsed = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(parsed, dict):
        raise ValueError("Seed YAML must contain a top-level mapping")
    return parsed


def _write_setting(db, key: str, value: Any) -> None:
    row = db.get(AppSetting, key)
    encoded = value if isinstance(value, str) else json.dumps(value, separators=(",", ":"))
    if row is None:
        db.add(AppSetting(key=key, value=encoded))
    else:
        row.value = encoded


def _upsert_inline_services(db, rows: list[dict[str, Any]]) -> int:
    imported = 0
    for raw in rows:
        if not isinstance(raw, dict):
            continue
        payload = ServiceCreate(**raw)
        item = db.query(ServiceItem).filter_by(name=payload.name, group_name=payload.group_name).one_or_none()
        if item is None:
            item = ServiceItem()
            db.add(item)
        apply_service_fields(item, payload)
        imported += 1
    db.commit()
    return imported


def load_seed(seed_path: Path) -> dict[str, int]:
    seed = _read_yaml(seed_path)
    if seed.get("schema_version") != 1:
        raise ValueError("Unsupported seed schema_version; expected 1")
    init_db()

    source_root = seed_path.parent
    services = seed.get("services")
    network = seed.get("network")
    legacy_sources = seed.get("legacy_sources") or {}
    if services is None and legacy_sources.get("services"):
        source = (source_root / str(legacy_sources["services"])).resolve()
        services = yaml.safe_load(source.read_text(encoding="utf-8"))
    if network is None and legacy_sources.get("network"):
        source = (source_root / str(legacy_sources["network"])).resolve()
        network = yaml.safe_load(source.read_text(encoding="utf-8"))

    with SessionLocal() as db:
        service_count = 0
        service_skipped = 0
        if isinstance(services, list):
            if services and isinstance(services[0], dict) and any(
                isinstance(value, list) for value in services[0].values()
            ):
                legacy_yaml = yaml.safe_dump(services, allow_unicode=True, sort_keys=False)
                service_count, service_skipped, _groups = import_services_yaml(db, legacy_yaml)
            else:
                service_count = _upsert_inline_services(db, services)

        network_count = 0
        if isinstance(network, list):
            network_yaml = yaml.safe_dump(network, allow_unicode=True, sort_keys=False)
            network_count = import_network_yaml(db, network_yaml)

        settings = seed.get("settings") or {}
        for key in ("timezone", "language"):
            if key in settings:
                _write_setting(db, key, str(settings[key]))
        if settings.get("app"):
            _write_setting(db, "ui_preferences", settings["app"])

        owner = db.query(User).filter(User.role == "owner").order_by(User.id).first()
        shortcut_count = 0
        note_count = 0
        if owner is not None:
            preferences = seed.get("preferences") or {}
            if preferences:
                row = db.query(UserPreference).filter_by(user_id=owner.id).one_or_none()
                if row is None:
                    row = UserPreference(user_id=owner.id)
                    db.add(row)
                for key in (
                    "background_type", "background_url", "preset_id", "blur_px",
                    "dim_opacity", "card_opacity", "tile_opacity",
                ):
                    if key in preferences:
                        setattr(row, key, preferences[key])
                if "layout" in preferences:
                    row.layout_json = json.dumps(preferences["layout"], separators=(",", ":"))

            for index, raw in enumerate(seed.get("shortcuts") or []):
                if not isinstance(raw, dict):
                    continue
                payload = LauncherShortcutCreate(**raw)
                existing = db.query(LauncherShortcut).filter_by(user_id=owner.id, title=payload.title).one_or_none()
                values = payload.model_dump()
                if existing is None:
                    db.add(LauncherShortcut(user_id=owner.id, **values))
                else:
                    for key, value in values.items():
                        setattr(existing, key, value)
                shortcut_count += 1

            for raw in seed.get("quick_notes") or []:
                content = str(raw).strip() if not isinstance(raw, dict) else str(raw.get("content") or "").strip()
                if not content:
                    continue
                exists = db.query(QuickNote).filter_by(author=owner.username, content=content).first()
                if exists is None:
                    db.add(QuickNote(author=owner.username, content=content))
                note_count += 1

        db.commit()
        return {
            "services": service_count,
            "skipped_services": service_skipped,
            "network_devices": network_count,
            "shortcuts": shortcut_count,
            "quick_notes": note_count,
        }


def main() -> None:
    parser = argparse.ArgumentParser(description="Load a Homelab OS seed YAML")
    parser.add_argument("seed", type=Path, help="Path to seed YAML")
    args = parser.parse_args()
    result = load_seed(args.seed.resolve())
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
