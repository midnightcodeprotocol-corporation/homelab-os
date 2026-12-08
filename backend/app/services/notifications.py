"""Notification delivery service for Gotify, Telegram, and Web channels."""
import json
import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.operations import NotificationChannel, NotificationEvent
from app.security.crypto import decrypt_secret, encrypt_secret
from app.security.url_policy import validate_http_url


def _load_dict(raw: str) -> dict:
    try:
        parsed = json.loads(raw) if raw else {}
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        return {}


def _decrypt_map(raw_enc: str) -> dict[str, str]:
    if not raw_enc:
        return {}
    try:
        parsed = json.loads(decrypt_secret(raw_enc))
        return {str(k): str(v) for k, v in parsed.items()} if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def encrypt_channel_secrets(secrets: dict[str, str]) -> str:
    cleaned = {str(k): str(v) for k, v in secrets.items() if str(v) != ""}
    return encrypt_secret(json.dumps(cleaned)) if cleaned else ""


def channel_to_dict(ch: NotificationChannel) -> dict:
    """Return sanitized channel info (never exposes decrypted tokens)."""
    sec = _decrypt_map(ch.secrets_encrypted)
    return {
        "id": ch.id,
        "name": ch.name,
        "provider": ch.provider,
        "enabled": ch.enabled,
        "config": _load_dict(ch.config_json),
        "secret_keys_set": sorted(sec.keys()),
        "created_at": ch.created_at,
    }


def dispatch_notification(
    db: Session,
    title: str,
    message: str,
    severity: str = "info",
) -> list[NotificationEvent]:
    """Send a notification across all enabled channels and record NotificationEvent rows."""
    channels = (
        db.execute(select(NotificationChannel).where(NotificationChannel.enabled.is_(True)))
        .scalars()
        .all()
    )
    events: list[NotificationEvent] = []

    for ch in channels:
        cfg = _load_dict(ch.config_json)
        sec = _decrypt_map(ch.secrets_encrypted)
        status_str = "sent"
        detail = ""
        try:
            if ch.provider == "web":
                detail = "Stored in web feed"
            elif ch.provider == "gotify":
                base = validate_http_url(str(cfg.get("url") or "")).rstrip("/")
                app_token = sec.get("app_token", "")
                if not app_token:
                    raise ValueError("Gotify app_token is missing")
                prio = int(cfg.get("priority") or (8 if severity == "critical" else 5))
                resp = httpx.post(
                    f"{base}/message",
                    headers={"X-Gotify-Key": app_token},
                    json={"title": title, "message": message, "priority": prio},
                    timeout=5.0,
                    verify=bool(cfg.get("verify_ssl", True)),
                    follow_redirects=False,
                )
                if 300 <= int(getattr(resp, "status_code", 200)) < 400:
                    raise ValueError("Gotify endpoint returned a redirect")
                resp.raise_for_status()
                detail = "Delivered to Gotify"
            elif ch.provider == "telegram":
                bot_token = sec.get("bot_token", "")
                chat_id = str(cfg.get("chat_id") or "").strip()
                if not bot_token or not chat_id:
                    raise ValueError("Telegram bot_token and chat_id are required")
                resp = httpx.post(
                    f"https://api.telegram.org/bot{bot_token}/sendMessage",
                    json={"chat_id": chat_id, "text": f"[{severity.upper()}] {title}\n\n{message}"},
                    timeout=5.0,
                    follow_redirects=False,
                )
                if 300 <= int(getattr(resp, "status_code", 200)) < 400:
                    raise ValueError("Telegram endpoint returned a redirect")
                resp.raise_for_status()
                detail = "Delivered to Telegram"
            else:
                raise ValueError(f"Unsupported provider '{ch.provider}'")
        except Exception as exc:
            status_str = "failed"
            # Never persist provider URLs, tokens, or library exception text
            # into the user-visible notification history.
            detail = "Delivery failed; inspect the channel configuration and server logs"

        ev = NotificationEvent(
            channel_name=ch.name,
            provider=ch.provider,
            severity=severity,
            title=title,
            message=message,
            status=status_str,
            is_read=False,
            detail=detail,
        )
        db.add(ev)
        events.append(ev)

    db.commit()
    for ev in events:
        db.refresh(ev)
    return events
