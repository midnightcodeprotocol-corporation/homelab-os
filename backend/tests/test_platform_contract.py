"""Contract tests for versioning, SQLite pragmas, and canonical mode vocabulary."""
import json
import os
import re
import sys
import tempfile
from pathlib import Path

from sqlalchemy import text

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_contract_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'test.db').as_posix()}"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

APP_ROOT = BACKEND_ROOT.parent
FRONTEND_SRC = APP_ROOT / "frontend" / "src"

CANONICAL_MODES = ("app-hub", "console", "wallboard")
LEGACY_MODES = ("launcher", "classic", "kiosk")
LEGACY_ROUTES = ("/launcher", "/dashboard", "/kiosk")


def test_version_file_is_single_source_of_truth():
    version = (APP_ROOT / "VERSION").read_text(encoding="utf-8").strip()
    assert re.fullmatch(r"\d+\.\d+\.\d+", version), version

    from app.core.config import settings

    assert settings.app_version == version

    package = json.loads((APP_ROOT / "frontend" / "package.json").read_text(encoding="utf-8"))
    assert package["version"] == version


def test_sqlite_pragmas_are_enabled():
    from app.core.database import engine

    with engine.connect() as connection:
        assert connection.execute(text("PRAGMA journal_mode")).scalar_one().lower() == "wal"
        assert connection.execute(text("PRAGMA busy_timeout")).scalar_one() == 5000


def test_canonical_mode_registry():
    config = (FRONTEND_SRC / "config" / "modes.ts").read_text(encoding="utf-8")

    for mode in CANONICAL_MODES:
        assert f"'{mode}'" in config
    for legacy in LEGACY_MODES:
        assert f"{legacy}: '" in config
    for route in LEGACY_ROUTES:
        assert f"'{route}'" in config


def test_no_legacy_mode_values_in_ui_code():
    """Legacy identifiers may only appear in the migration/config layer."""
    allowed = {
        (FRONTEND_SRC / "config" / "modes.ts").resolve(),
    }
    offenders: list[str] = []

    legacy_mode_call = re.compile(r"setViewMode\(\s*['\"](?:launcher|classic|kiosk)['\"]\s*\)")
    legacy_route_literal = re.compile(r"['\"]/(?:launcher|dashboard|kiosk)['\"]")

    for path in FRONTEND_SRC.rglob("*"):
        if path.suffix not in {".ts", ".tsx"} or not path.is_file():
            continue
        if path.resolve() in allowed:
            continue
        content = path.read_text(encoding="utf-8")
        if legacy_mode_call.search(content) or legacy_route_literal.search(content):
            offenders.append(str(path.relative_to(APP_ROOT)))

    assert not offenders, f"Legacy mode identifiers or routes found in UI code: {offenders}"
