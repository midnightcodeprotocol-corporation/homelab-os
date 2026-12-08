"""Integration persistence, credential encryption, health checks, and parallel widget runner."""
import json
import time
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.integrations.base import AdapterContext
from app.integrations.registry import get_adapter
from app.models.integration import IntegrationConfig
from app.schemas.integration import IntegrationOut, WidgetResult
from app.security.crypto import decrypt_secret, encrypt_secret

_WIDGET_CACHE: dict[int, tuple[float, WidgetResult]] = {}
_CACHE_LOCK = threading.Lock()


def _load_json_dict(raw: str) -> dict[str, Any]:
    try:
        parsed = json.loads(raw) if raw else {}
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        return {}


def _decrypt_secrets(raw_encrypted: str) -> dict[str, str]:
    if not raw_encrypted:
        return {}
    try:
        decrypted = decrypt_secret(raw_encrypted)
        parsed = json.loads(decrypted)
        return {str(k): str(v) for k, v in parsed.items()} if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _encrypt_secrets(secrets_dict: dict[str, str]) -> str:
    cleaned = {
        str(k): str(v)
        for k, v in secrets_dict.items()
        if v is not None and str(v).strip() not in {"", "********", "••••••••"}
    }
    if not cleaned:
        return ""
    return encrypt_secret(json.dumps(cleaned))


def to_integration_out(item: IntegrationConfig) -> IntegrationOut:
    """Convert ORM IntegrationConfig to sanitized API response (secrets masked)."""
    cfg = _load_json_dict(item.config_json)
    secrets_map = _decrypt_secrets(item.secrets_encrypted)
    return IntegrationOut(
        id=item.id,
        name=item.name,
        adapter_type=item.adapter_type,
        enabled=item.enabled,
        base_url=item.base_url,
        verify_ssl=item.verify_ssl,
        timeout_seconds=item.timeout_seconds,
        cache_ttl_seconds=item.cache_ttl_seconds,
        poll_interval_sec=item.poll_interval_sec,
        config=cfg,
        secret_keys_set=sorted(secrets_map.keys()),
        last_health_status=item.last_health_status,
        last_health_message=item.last_health_message,
        last_checked_at=item.last_checked_at,
    )


def build_context(item: IntegrationConfig) -> AdapterContext:
    """Build decrypted runtime AdapterContext for an integration."""
    return AdapterContext(
        base_url=item.base_url,
        verify_ssl=item.verify_ssl,
        timeout_seconds=item.timeout_seconds,
        config=_load_json_dict(item.config_json),
        secrets=_decrypt_secrets(item.secrets_encrypted),
    )


def save_secrets(existing_encrypted: str, incoming: dict[str, str | None], merge: bool = False) -> str:
    """Encrypt secrets, optionally merging with existing secrets when updating."""
    base = _decrypt_secrets(existing_encrypted) if merge else {}
    for k, v in incoming.items():
        if v is not None and str(v).strip() not in {"", "********", "••••••••"}:
            base[k] = v
    return _encrypt_secrets(base)


def run_health_check(db: Session, item: IntegrationConfig) -> tuple[str, str]:
    """Execute adapter health check and persist result."""
    adapter = get_adapter(item.adapter_type)
    if adapter is None:
        return "unhealthy", f"Unknown adapter type '{item.adapter_type}'"

    ctx = build_context(item)
    try:
        status_str, msg = adapter.health_check(ctx)
    except Exception as exc:
        status_str, msg = "unhealthy", str(exc)[:200]

    item.last_health_status = status_str
    item.last_health_message = msg[:512]
    item.last_checked_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(item)
    return status_str, msg


def invalidate_widget_cache(integration_id: int | None = None) -> None:
    """Clear cached widget results for one or all integrations."""
    with _CACHE_LOCK:
        if integration_id is None:
            _WIDGET_CACHE.clear()
        else:
            _WIDGET_CACHE.pop(integration_id, None)


def collect_all_widgets(db: Session, force: bool = False) -> list[WidgetResult]:
    """Collect widget metrics in parallel for all enabled integrations with per-widget TTL."""
    items = (
        db.execute(
            select(IntegrationConfig)
            .where(IntegrationConfig.enabled.is_(True))
            .order_by(IntegrationConfig.name)
        )
        .scalars()
        .all()
    )
    if not items:
        return []

    now = time.monotonic()
    results: dict[int, WidgetResult] = {}
    to_fetch: list[tuple[IntegrationConfig, AdapterContext]] = []

    with _CACHE_LOCK:
        for item in items:
            cached = _WIDGET_CACHE.get(item.id)
            if not force and cached and (now - cached[0]) < item.cache_ttl_seconds:
                results[item.id] = cached[1].model_copy(update={"cached": True})
            else:
                to_fetch.append((item, build_context(item)))

    def _run_one(pair: tuple[IntegrationConfig, AdapterContext]) -> WidgetResult:
        item, ctx = pair
        adapter = get_adapter(item.adapter_type)
        if adapter is None:
            return WidgetResult(
                integration_id=item.id,
                name=item.name,
                adapter_type=item.adapter_type,
                status="unsupported",
                error=f"Adapter '{item.adapter_type}' not registered",
            )
        if "widgets" not in adapter.capabilities:
            return WidgetResult(
                integration_id=item.id,
                name=item.name,
                adapter_type=item.adapter_type,
                status="ok",
                metrics=[],
            )
        try:
            metrics = adapter.collect_widgets(ctx)[:4]
            return WidgetResult(
                integration_id=item.id,
                name=item.name,
                adapter_type=item.adapter_type,
                status="ok",
                metrics=metrics,
            )
        except Exception as exc:
            return WidgetResult(
                integration_id=item.id,
                name=item.name,
                adapter_type=item.adapter_type,
                status="error",
                error=str(exc)[:200],
            )

    if to_fetch:
        with ThreadPoolExecutor(max_workers=8) as pool:
            fetched = list(pool.map(_run_one, to_fetch))
        fetch_time = time.monotonic()
        with _CACHE_LOCK:
            for res in fetched:
                _WIDGET_CACHE[res.integration_id] = (fetch_time, res)
                results[res.integration_id] = res

    return [results[it.id] for it in items if it.id in results]
