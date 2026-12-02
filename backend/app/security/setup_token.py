"""One-time expiring setup token management for First Boot Wizard."""
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.system import AppSetting
from app.security.crypto import hash_token

_KEY_COMPLETED = "setup_completed"
_KEY_TOKEN_HASH = "setup_token_hash"
_KEY_TOKEN_EXP = "setup_token_expires_at"


def is_setup_completed(db: Session) -> bool:
    """Return True if initial setup has already been completed."""
    row = db.execute(select(AppSetting).where(AppSetting.key == _KEY_COMPLETED)).scalar_one_or_none()
    return row is not None and row.value == "true"


def _upsert_setting(db: Session, key: str, value: str) -> None:
    row = db.execute(select(AppSetting).where(AppSetting.key == key)).scalar_one_or_none()
    if row is None:
        db.add(AppSetting(key=key, value=value))
    else:
        row.value = value


def ensure_setup_token(db: Session) -> None:
    """Generate a one-time expiring setup token if setup is pending and none is active."""
    if is_setup_completed(db):
        return
    if settings.bootstrap_token:
        return

    now = datetime.now(timezone.utc)
    exp_row = db.execute(select(AppSetting).where(AppSetting.key == _KEY_TOKEN_EXP)).scalar_one_or_none()
    hash_row = db.execute(select(AppSetting).where(AppSetting.key == _KEY_TOKEN_HASH)).scalar_one_or_none()
    if exp_row and hash_row:
        try:
            exp = datetime.fromisoformat(exp_row.value)
            if exp > now:
                return
        except ValueError:
            pass

    raw_token = secrets.token_urlsafe(24)
    expires_at = now + timedelta(minutes=settings.setup_token_ttl_minutes)
    _upsert_setting(db, _KEY_TOKEN_HASH, hash_token(raw_token))
    _upsert_setting(db, _KEY_TOKEN_EXP, expires_at.isoformat())
    db.commit()

    settings.data_dir.mkdir(parents=True, exist_ok=True)
    token_file: Path = settings.data_dir / "setup.token"
    token_file.write_text(raw_token + "\n", encoding="utf-8")
    try:
        token_file.chmod(0o600)
    except OSError:
        pass


def verify_setup_token(db: Session, candidate: str) -> bool:
    """Validate the submitted one-time setup token against env or non-expired DB hash."""
    if not candidate or is_setup_completed(db):
        return False

    if settings.bootstrap_token:
        return hmac.compare_digest(candidate.strip(), settings.bootstrap_token.strip())

    hash_row = db.execute(select(AppSetting).where(AppSetting.key == _KEY_TOKEN_HASH)).scalar_one_or_none()
    exp_row = db.execute(select(AppSetting).where(AppSetting.key == _KEY_TOKEN_EXP)).scalar_one_or_none()
    if not hash_row or not exp_row:
        return False

    try:
        expires_at = datetime.fromisoformat(exp_row.value)
    except ValueError:
        return False

    if datetime.now(timezone.utc) > expires_at:
        return False

    return hmac.compare_digest(hash_token(candidate.strip()), hash_row.value)


def mark_setup_completed(db: Session, timezone_name: str, language: str) -> None:
    """Finalize setup, remove one-time token records and file."""
    _upsert_setting(db, _KEY_COMPLETED, "true")
    _upsert_setting(db, "timezone", timezone_name)
    _upsert_setting(db, "language", language)
    for key in (_KEY_TOKEN_HASH, _KEY_TOKEN_EXP):
        row = db.execute(select(AppSetting).where(AppSetting.key == key)).scalar_one_or_none()
        if row is not None:
            db.delete(row)
    db.commit()

    token_file: Path = settings.data_dir / "setup.token"
    if token_file.exists():
        try:
            token_file.unlink()
        except OSError:
            pass
