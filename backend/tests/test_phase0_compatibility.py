"""Phase-zero baseline and legacy database compatibility tests."""
import json
from pathlib import Path

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session

from app.core.database import Base, init_db
from app.models.auth import User
from app.api.v1.dashboard import _preferences_out
from app.models.integration import IntegrationConfig
from app.models.system import AppSetting
from app.security.crypto import hash_password
from app.services.dashboard import get_app_settings


def test_legacy_integration_table_is_upgraded_without_losing_rows(tmp_path: Path):
    database_url = f"sqlite:///{(tmp_path / 'legacy.db').as_posix()}"
    legacy_engine = create_engine(database_url, future=True)
    with legacy_engine.begin() as connection:
        connection.execute(text("CREATE TABLE integration_configs (id INTEGER PRIMARY KEY, name VARCHAR(128) NOT NULL, adapter_type VARCHAR(64) NOT NULL, enabled BOOLEAN NOT NULL DEFAULT 1, base_url VARCHAR(512) NOT NULL, verify_ssl BOOLEAN NOT NULL DEFAULT 1, timeout_seconds FLOAT NOT NULL DEFAULT 5, cache_ttl_seconds INTEGER NOT NULL DEFAULT 20, config_json TEXT NOT NULL DEFAULT '{}', secrets_encrypted TEXT NOT NULL DEFAULT '')"))
        connection.execute(text("INSERT INTO integration_configs (id, name, adapter_type, base_url, config_json) VALUES (7, 'Legacy Proxmox', 'proxmox', 'https://192.168.1.10:8006', '{}')"))

    init_db(legacy_engine)
    columns = {column["name"] for column in inspect(legacy_engine).get_columns("integration_configs")}
    assert "poll_interval_sec" in columns
    with Session(legacy_engine) as db:
        row = db.get(IntegrationConfig, 7)
        assert row is not None
        assert row.name == "Legacy Proxmox"
        assert row.poll_interval_sec == 30
        assert db.execute(text("SELECT COUNT(*) FROM schema_migrations WHERE version = 'phase1-additive-schema'")).scalar_one() == 1

    init_db(legacy_engine)
    with Session(legacy_engine) as db:
        assert db.execute(text("SELECT COUNT(*) FROM schema_migrations WHERE version = 'phase1-additive-schema'")).scalar_one() == 1
    legacy_engine.dispose()


def test_legacy_network_table_gains_links_column_without_losing_rows(tmp_path: Path):
    database_url = f"sqlite:///{(tmp_path / 'network.db').as_posix()}"
    legacy_engine = create_engine(database_url, future=True)
    with legacy_engine.begin() as connection:
        connection.execute(text("CREATE TABLE network_devices (id INTEGER PRIMARY KEY, slug VARCHAR(64) NOT NULL, name VARCHAR(128) NOT NULL, parent_slug VARCHAR(64) NOT NULL DEFAULT '')"))
        connection.execute(text("INSERT INTO network_devices (id, slug, name, parent_slug) VALUES (1, 'legacy-router', 'Legacy Router', '')"))

    init_db(legacy_engine)
    columns = {column["name"] for column in inspect(legacy_engine).get_columns("network_devices")}
    assert "links_json" in columns
    with Session(legacy_engine) as db:
        assert db.execute(text("SELECT links_json FROM network_devices WHERE id = 1")).scalar_one() == "[]"
    legacy_engine.dispose()


def test_legacy_settings_table_and_new_tables_coexist(tmp_path: Path):
    database_url = f"sqlite:///{(tmp_path / 'settings.db').as_posix()}"
    legacy_engine = create_engine(database_url, future=True)
    Base.metadata.create_all(bind=legacy_engine)
    with Session(legacy_engine) as db:
        db.add(User(username="compat-owner", password_hash=hash_password("StrongPassword123!"), role="owner"))
        db.add(AppSetting(key="ui_preferences", value=json.dumps({"theme": "dark", "preset_id": "ocean", "blur_px": 20, "recent_backgrounds": [{"url_path": "/static/backgrounds/legacy.png"}]})))
        db.commit()
    init_db(legacy_engine)
    inspector = inspect(legacy_engine)
    assert {"user_preferences", "background_assets", "launcher_shortcuts"}.issubset(set(inspector.get_table_names()))
    with Session(legacy_engine) as db:
        owner = db.query(User).filter(User.username == "compat-owner").one()
        preferences = _preferences_out(db, owner.id)
        assert preferences.preset_id == "ocean"
        assert preferences.blur_px == 20
        assert preferences.recent_backgrounds == [{"url_path": "/static/backgrounds/legacy.png"}]
        assert get_app_settings(db).theme == "dark"
    legacy_engine.dispose()
