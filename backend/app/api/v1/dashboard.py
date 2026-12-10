"""Dashboard, settings, backgrounds, launcher shortcuts, weather, and quick notes API."""
import json
import hashlib
import re
import uuid
from urllib.parse import parse_qs, unquote, urljoin, urlsplit
import httpx
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.auth import User
from app.models.dashboard import BackgroundAsset, LauncherShortcut, QuickNote, UserPreference
from app.models.monitoring import MonitorHost
from app.models.service import ServiceItem
from app.models.system import AppSetting, AuditLog
from app.monitoring.collector import get_hosts_snapshot
from app.schemas.dashboard import (
    AppSettingsOut,
    AppSettingsUpdate,
    DashboardOverviewOut,
    QuickNoteCreate,
    QuickNoteOut,
    WeatherOut,
    BackgroundAssetOut,
    BackgroundFetchRequest,
    DashboardPreferencesOut,
    DashboardPreferencesUpdate,
    LauncherShortcutCreate,
    LauncherShortcutOut,
    LauncherShortcutUpdate,
)
from app.security.deps import get_current_user, require_roles
from app.services.audit import record_audit
from app.services.dashboard import fetch_weather, get_app_settings, update_app_settings
from app.security.url_policy import validate_url

router = APIRouter(tags=["dashboard"])
_ICON_NAME_RE = re.compile(r"^[A-Za-z0-9._#-]{1,80}$")
_BUILTIN_CUSTOM_FIELD_DEFS = {
    "w-summary": ("summary", "Overview KPI Cards", "widget"),
    "w-hosts": ("hosts", "Node Telemetry", "widget"),
    "w-favorites": ("favorites", "Favorite Services", "widget"),
    "w-notes": ("notes", "Quick Notes", "widget"),
    "w-weather": ("weather", "Weather Card", "widget"),
    "w-shortcuts": ("shortcuts", "Quick Shortcuts", "widget"),
    "s-ip": ("ip_address", "IP Address", "service"),
    "s-group": ("group_name", "Category Group", "service"),
    "s-latency": ("latency", "Probe Latency", "service"),
}


def _builtin_custom_field_definitions() -> list[dict]:
    return [
        {
            "id": field_id,
            "key": key,
            "label": label,
            "target": target,
            "order": index,
            "built_in": True,
        }
        for index, (field_id, (key, label, target)) in enumerate(_BUILTIN_CUSTOM_FIELD_DEFS.items())
    ]


def _stored_custom_field_definitions(db: Session) -> list[dict]:
    setting = db.get(AppSetting, "custom_field_definitions")
    if setting is None:
        return []
    try:
        value = json.loads(setting.value)
    except (TypeError, ValueError):
        return []
    if not isinstance(value, list):
        return []
    return [
        item for item in value
        if (
            isinstance(item, dict)
            and isinstance(item.get("id"), str)
            and item["id"] not in _BUILTIN_CUSTOM_FIELD_DEFS
            and isinstance(item.get("key"), str)
            and isinstance(item.get("label"), str)
            and item.get("target") in {"service", "device", "widget"}
        )
    ][:50]


def _shared_custom_field_definitions(db: Session) -> list[dict]:
    """Built-in definitions are fixed; additional definitions are shared and admin-managed."""
    return _builtin_custom_field_definitions() + _stored_custom_field_definitions(db)


def _with_personal_custom_field_state(layout: dict, db: Session) -> dict:
    result = dict(layout)
    definitions = _shared_custom_field_definitions(db)
    personal = result.get("customFields", [])
    personal_by_id = {
        item.get("id"): item for item in personal
        if isinstance(personal, list) and isinstance(item, dict) and isinstance(item.get("id"), str)
    }
    result["customFields"] = [
        {
            "id": definition["id"],
            "key": definition["key"],
            "label": definition["label"],
            "target": definition["target"],
            "visible": personal_by_id.get(definition["id"], {}).get("visible", True),
            "order": personal_by_id.get(definition["id"], {}).get("order", definition.get("order", index)),
        }
        for index, definition in enumerate(definitions)
    ]
    return result


def _apply_custom_field_update(layout: dict, db: Session, user: User) -> bool:
    """Keep shared definitions admin-managed while visibility/order stays personal."""
    incoming_fields = layout.get("customFields")
    if not isinstance(incoming_fields, list):
        return False
    is_admin = user.role in {"owner", "admin"}
    shared = {item["id"]: item for item in _shared_custom_field_definitions(db)}
    built_in_keys = {item["key"] for item in _builtin_custom_field_definitions()}
    personal: list[dict] = []
    custom_definitions: list[dict] = []
    seen_ids: set[str] = set()
    seen_keys = set(built_in_keys)

    for position, item in enumerate(incoming_fields[:50]):
        if not isinstance(item, dict) or not isinstance(item.get("id"), str):
            continue
        field_id = item["id"]
        if field_id in seen_ids:
            continue
        definition = shared.get(field_id)
        if definition is None:
            if not is_admin:
                continue
            key = item.get("key")
            label = item.get("label")
            target = item.get("target")
            if (
                not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", field_id)
                or not isinstance(key, str)
                or not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", key)
                or key in seen_keys
                or not isinstance(label, str)
                or not label.strip()
                or len(label) > 64
                or target not in {"service", "device", "widget"}
            ):
                continue
            definition = {
                "id": field_id,
                "key": key,
                "label": label.strip(),
                "target": target,
                "order": position,
                "built_in": False,
            }
            custom_definitions.append(definition)
        elif not definition.get("built_in"):
            custom_definitions.append(definition)

        personal.append({
            "id": field_id,
            "visible": item.get("visible", True) is not False,
            "order": item.get("order", definition.get("order", position)),
        })
        seen_ids.add(field_id)
        seen_keys.add(definition["key"])

    changed = False
    if is_admin:
        serialized = json.dumps(
            [
                {key: item[key] for key in ("id", "key", "label", "target", "order")}
                for item in custom_definitions
            ],
            ensure_ascii=False,
            separators=(",", ":"),
        )
        setting = db.get(AppSetting, "custom_field_definitions")
        previous = setting.value if setting is not None else "[]"
        if previous != serialized:
            changed = True
            if setting is None:
                db.add(AppSetting(key="custom_field_definitions", value=serialized))
            else:
                setting.value = serialized

    layout["customFields"] = personal
    return changed


_IMAGE_SIGNATURES = {
    "png": ("image/png", lambda data: data.startswith(b"\x89PNG\r\n\x1a\n")),
    "jpg": ("image/jpeg", lambda data: data.startswith(b"\xff\xd8\xff")),
    "webp": ("image/webp", lambda data: len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"),
}


def _identify_image(data: bytes) -> tuple[str, str]:
    if not data or len(data) > settings.max_background_upload_bytes:
        raise HTTPException(status_code=413, detail="Image is empty or exceeds the 12 MiB limit")
    for extension, (mime, check) in _IMAGE_SIGNATURES.items():
        if check(data):
            return extension, mime
    raise HTTPException(status_code=415, detail="Only raster PNG, JPEG, and WebP images are accepted")


def _asset_out(asset: BackgroundAsset) -> BackgroundAssetOut:
    return BackgroundAssetOut.model_validate(asset, from_attributes=True)


def _icon_sources(name: str) -> tuple[list[str], str]:
    """Return fixed, validated upstream URLs for a catalog icon name."""
    if name.startswith("mdi-"):
        return [f"https://cdn.jsdelivr.net/npm/@mdi/svg@7/svg/{name[4:]}.svg"], "svg"
    if name.startswith("si-"):
        return [f"https://cdn.jsdelivr.net/npm/simple-icons@13/icons/{name[3:]}.svg"], "svg"
    base, separator, extension = name.rpartition(".")
    if not separator or extension not in {"png", "svg", "webp"}:
        base, extension = name, "png"
    return [
        f"https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/{extension}/{base}.{extension}",
        f"https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/{extension}/{base}.{extension}",
    ], extension


@router.get("/dashboard/icons/{name}")
def get_catalog_icon(name: str) -> Response:
    """Serve a cached catalog icon without making the browser call a CDN."""
    if not _ICON_NAME_RE.fullmatch(name):
        raise HTTPException(status_code=404, detail="Icon not found")

    sources, extension = _icon_sources(name)
    icon_dir = settings.data_dir / "icons"
    icon_dir.mkdir(parents=True, exist_ok=True)
    path = icon_dir / f"{hashlib.sha1(name.encode('utf-8')).hexdigest()[:16]}.{extension}"
    if not path.exists():
        content: bytes | None = None
        for source in sources:
            try:
                with httpx.Client(timeout=6.0, follow_redirects=False, trust_env=False) as client:
                    response = client.get(source, headers={"User-Agent": "homelab-os"})
                if response.status_code == 200 and response.content and len(response.content) <= 400_000:
                    content = response.content
                    break
            except httpx.HTTPError:
                continue
        if content is None:
            raise HTTPException(status_code=404, detail="Icon not found")
        path.write_bytes(content)

    media_type = {"svg": "image/svg+xml", "png": "image/png", "webp": "image/webp"}[extension]
    return Response(content=path.read_bytes(), media_type=media_type, headers={"Cache-Control": "public, max-age=604800"})


def _preferences_out(db: Session, user_id: int) -> DashboardPreferencesOut:
    row = db.execute(select(UserPreference).where(UserPreference.user_id == user_id)).scalar_one_or_none()
    if row is None:
        legacy = db.execute(select(AppSetting).where(AppSetting.key == "ui_preferences")).scalar_one_or_none()
        legacy_data: dict = {}
        if legacy is not None:
            try:
                parsed = json.loads(legacy.value)
                if isinstance(parsed, dict):
                    legacy_data = parsed
            except json.JSONDecodeError:
                legacy_data = {}
        allowed_types = {"image", "gradient", "solid"}
        background_type = legacy_data.get("background_type", "gradient")
        if background_type not in allowed_types:
            background_type = "gradient"
        background_url = legacy_data.get("background_url", "")
        if not isinstance(background_url, str) or (
            background_url and not background_url.startswith("/static/backgrounds/")
        ):
            background_url = ""
        recent = legacy_data.get("recent_backgrounds", [])
        if not isinstance(recent, list):
            recent = []
        def _legacy_number(key: str, fallback: float, lower: float, upper: float) -> float:
            try:
                return min(max(float(legacy_data.get(key, fallback)), lower), upper)
            except (TypeError, ValueError):
                return fallback

        try:
            legacy_blur = min(max(int(legacy_data.get("blur_px", 12)), 0), 32)
        except (TypeError, ValueError):
            legacy_blur = 12
        row = UserPreference(
            user_id=user_id,
            background_type=background_type,
            background_url=background_url,
            preset_id=str(legacy_data.get("preset_id", "aurora"))[:32],
            blur_px=legacy_blur,
            dim_opacity=_legacy_number("dim_opacity", legacy_data.get("overlay_opacity", 0.35), 0, 0.85),
            card_opacity=_legacy_number("card_opacity", 0.46, 0.1, 0.85),
            tile_opacity=_legacy_number("tile_opacity", 0.08, 0.04, 0.4),
            recent_backgrounds_json=json.dumps(recent),
        )
        db.add(row)
        db.commit()
        db.refresh(row)
    try:
        recent = json.loads(row.recent_backgrounds_json)
    except (TypeError, json.JSONDecodeError):
        recent = []
    try:
        layout = json.loads(row.layout_json)
    except (TypeError, json.JSONDecodeError):
        layout = {}
    assets = db.execute(select(BackgroundAsset).where(BackgroundAsset.user_id == user_id).order_by(desc(BackgroundAsset.created_at)).limit(30)).scalars().all()
    return DashboardPreferencesOut(
        background_type=row.background_type, background_url=row.background_url,
        preset_id=row.preset_id, blur_px=row.blur_px, dim_opacity=row.dim_opacity,
        card_opacity=row.card_opacity, tile_opacity=row.tile_opacity,
        recent_backgrounds=[_asset_out(asset).model_dump(mode="json") for asset in assets]
        or (recent if isinstance(recent, list) else []),
        layout=_with_personal_custom_field_state(layout if isinstance(layout, dict) else {}, db),
    )


async def _download_image(url: str) -> tuple[bytes, str]:
    current = validate_url(url, "EXTERNAL_MEDIA_FEED")
    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36", "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8"}
    async with httpx.AsyncClient(timeout=httpx.Timeout(8.0), follow_redirects=False, headers=headers, trust_env=False) as client:
        for _ in range(6):
            current = validate_url(current, "EXTERNAL_MEDIA_FEED")
            async with client.stream("GET", current) as response:
                if response.is_redirect:
                    location = response.headers.get("location")
                    if not location:
                        raise HTTPException(status_code=400, detail="Image server returned an invalid redirect")
                    current = urljoin(current, location)
                    continue
                if response.status_code >= 400:
                    raise HTTPException(status_code=400, detail="Image server returned an error")
                chunks: list[bytes] = []
                size = 0
                async for chunk in response.aiter_bytes():
                    size += len(chunk)
                    if size > settings.max_background_upload_bytes:
                        raise HTTPException(status_code=413, detail="Image exceeds the 12 MiB limit")
                    chunks.append(chunk)
                content = b"".join(chunks)
                _identify_image(content)
                return content, current
    raise HTTPException(status_code=400, detail="Image URL exceeded the redirect limit")


def _save_asset(db: Session, user: User, content: bytes, source_type: str, original_url: str = "") -> BackgroundAsset:
    extension, _mime = _identify_image(content)
    filename = f"{uuid.uuid4().hex}.{extension}"
    directory = settings.data_dir / "backgrounds"
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / filename
    try:
        path.write_bytes(content)
        asset = BackgroundAsset(user_id=user.id, filename=filename, url_path=f"/static/backgrounds/{filename}", source_type=source_type, original_url=original_url[:2048])
        db.add(asset)
        db.commit()
        db.refresh(asset)
        return asset
    except Exception:
        path.unlink(missing_ok=True)
        db.rollback()
        raise


def _unwrap_image_url(value: str) -> str:
    current = value.strip()
    for _ in range(3):
        try:
            parsed = urlsplit(current)
            query = parse_qs(parsed.query)
            candidate = None
            if "imgurl" in query:
                candidate = query["imgurl"][0]
            elif "url" in query and ("google." in (parsed.hostname or "") or "imgurl=url=" in current.lower()):
                candidate = query["url"][0]
            elif "google." in (parsed.hostname or "") and parsed.path == "/url" and "q" in query:
                candidate = query["q"][0]
            if not candidate or candidate == current:
                return current
            current = unquote(candidate)
        except ValueError:
            return current
    return current


@router.get("/dashboard/preferences", response_model=DashboardPreferencesOut)
def read_dashboard_preferences(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> DashboardPreferencesOut:
    return _preferences_out(db, user.id)


@router.put("/dashboard/preferences", response_model=DashboardPreferencesOut)
def write_dashboard_preferences(payload: DashboardPreferencesUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> DashboardPreferencesOut:
    row = db.execute(select(UserPreference).where(UserPreference.user_id == user.id)).scalar_one_or_none()
    if row is None:
        row = UserPreference(user_id=user.id)
        db.add(row)
    changes = payload.model_dump(exclude_unset=True)
    definitions_changed = False
    for key, value in changes.items():
        if key == "layout":
            incoming_layout = dict(value)
            if _apply_custom_field_update(incoming_layout, db, user):
                definitions_changed = True
            row.layout_json = json.dumps(incoming_layout)
        elif value is not None:
            setattr(row, key, value)
    db.commit()
    db.refresh(row)
    if definitions_changed:
        record_audit(db, actor=user.username, action="dashboard.custom_field_definitions", target="shared")
    return _preferences_out(db, user.id)


@router.post("/dashboard/background/upload", response_model=BackgroundAssetOut, status_code=status.HTTP_201_CREATED)
async def upload_background(file: UploadFile = File(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> BackgroundAssetOut:
    content = await file.read(settings.max_background_upload_bytes + 1)
    _identify_image(content)
    asset = _save_asset(db, user, content, "upload")
    return _asset_out(asset)


@router.post("/dashboard/background/fetch-url", response_model=BackgroundAssetOut, status_code=status.HTTP_201_CREATED)
async def fetch_background(payload: BackgroundFetchRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> BackgroundAssetOut:
    original = payload.url
    unwrapped = _unwrap_image_url(original)
    try:
        content, final_url = await _download_image(unwrapped)
    except HTTPException:
        raise
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=400, detail="Image URL is invalid, unreachable, or did not return an accepted image") from exc
    # Persist only the local asset path in preferences; the original URL is
    # retained as metadata on the asset for audit/history purposes.
    return _asset_out(_save_asset(db, user, content, "url", original_url=final_url or original))


@router.get("/dashboard/background/recent", response_model=list[BackgroundAssetOut])
def list_backgrounds(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[BackgroundAssetOut]:
    rows = db.execute(select(BackgroundAsset).where(BackgroundAsset.user_id == user.id).order_by(desc(BackgroundAsset.created_at)).limit(100)).scalars().all()
    return [_asset_out(row) for row in rows]


@router.delete("/dashboard/background/recent/{asset_id}")
def delete_background(asset_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    asset = db.execute(select(BackgroundAsset).where(BackgroundAsset.id == asset_id, BackgroundAsset.user_id == user.id)).scalar_one_or_none()
    if asset is None:
        raise HTTPException(status_code=404, detail="Background asset not found")
    path = (settings.data_dir / "backgrounds" / asset.filename).resolve()
    root = (settings.data_dir / "backgrounds").resolve()
    db.delete(asset)
    db.commit()
    if root in path.parents:
        path.unlink(missing_ok=True)
    return {"ok": True}


def _shortcut_out(item: LauncherShortcut) -> LauncherShortcutOut:
    return LauncherShortcutOut.model_validate(item, from_attributes=True)


@router.get("/dashboard/shortcuts", response_model=list[LauncherShortcutOut])
def list_shortcuts(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[LauncherShortcutOut]:
    rows = db.execute(select(LauncherShortcut).where(LauncherShortcut.user_id == user.id).order_by(LauncherShortcut.sort_order, LauncherShortcut.id)).scalars().all()
    return [_shortcut_out(row) for row in rows]


@router.post("/dashboard/shortcuts", response_model=LauncherShortcutOut, status_code=status.HTTP_201_CREATED)
def create_shortcut(payload: LauncherShortcutCreate, user: User = Depends(require_roles("owner", "admin", "operator")), db: Session = Depends(get_db)) -> LauncherShortcutOut:
    item = LauncherShortcut(user_id=user.id, **payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return _shortcut_out(item)


@router.patch("/dashboard/shortcuts/{shortcut_id}", response_model=LauncherShortcutOut)
def update_shortcut(shortcut_id: int, payload: LauncherShortcutUpdate, user: User = Depends(require_roles("owner", "admin", "operator")), db: Session = Depends(get_db)) -> LauncherShortcutOut:
    item = db.execute(select(LauncherShortcut).where(LauncherShortcut.id == shortcut_id, LauncherShortcut.user_id == user.id)).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Shortcut not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return _shortcut_out(item)


@router.delete("/dashboard/shortcuts/{shortcut_id}")
def delete_shortcut(shortcut_id: int, user: User = Depends(require_roles("owner", "admin", "operator")), db: Session = Depends(get_db)) -> dict:
    item = db.execute(select(LauncherShortcut).where(LauncherShortcut.id == shortcut_id, LauncherShortcut.user_id == user.id)).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Shortcut not found")
    db.delete(item)
    db.commit()
    return {"ok": True}


@router.post("/dashboard/shortcuts/reorder")
def reorder_shortcuts(order: list[int], user: User = Depends(require_roles("owner", "admin", "operator")), db: Session = Depends(get_db)) -> dict:
    if len(order) > 500 or len(set(order)) != len(order):
        raise HTTPException(status_code=422, detail="Shortcut order must contain unique IDs")
    rows = db.execute(select(LauncherShortcut).where(LauncherShortcut.user_id == user.id)).scalars().all()
    by_id = {row.id: row for row in rows}
    if any(item_id not in by_id for item_id in order):
        raise HTTPException(status_code=404, detail="Shortcut not found")
    for index, item_id in enumerate(order):
        by_id[item_id].sort_order = index
    db.commit()
    return {"ok": True}


@router.get("/settings", response_model=AppSettingsOut)
def read_settings(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AppSettingsOut:
    """Return current application and dashboard settings."""
    return get_app_settings(db)


@router.put("/settings", response_model=AppSettingsOut)
def write_settings(
    payload: AppSettingsUpdate,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> AppSettingsOut:
    """Update application and dashboard settings (owner/admin only)."""
    updated = update_app_settings(db, payload)
    record_audit(db, actor=user.username, action="settings.update", target="ui_preferences")
    return updated


@router.get("/dashboard/weather", response_model=WeatherOut)
def read_weather(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WeatherOut:
    """Return configured weather or unconfigured/disabled status."""
    cfg = get_app_settings(db)
    return fetch_weather(cfg)


@router.get("/dashboard/overview", response_model=DashboardOverviewOut)
def read_overview(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardOverviewOut:
    """Return real database-backed counts for the dashboard."""
    notes_count = db.execute(select(func.count()).select_from(QuickNote)).scalar_one()
    users_count = db.execute(select(func.count()).select_from(User)).scalar_one()
    audit_count = db.execute(select(func.count()).select_from(AuditLog)).scalar_one()
    services_total = db.execute(
        select(func.count()).select_from(ServiceItem).where(ServiceItem.is_planned.is_(False))
    ).scalar_one()
    services_online = db.execute(
        select(func.count())
        .select_from(ServiceItem)
        .where(ServiceItem.is_planned.is_(False), ServiceItem.last_status == "up")
    ).scalar_one()
    hosts_snap = get_hosts_snapshot(db)
    hosts_total = len(hosts_snap)
    hosts_online = sum(1 for h in hosts_snap if h.latest and h.latest.online)
    return DashboardOverviewOut(
        services_total=services_total,
        services_online=services_online,
        hosts_total=hosts_total,
        hosts_online=hosts_online,
        notes_count=notes_count,
        users_count=users_count,
        audit_events_count=audit_count,
    )


@router.get("/quick-notes", response_model=list[QuickNoteOut])
def list_quick_notes(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[QuickNoteOut]:
    """List recent quick notes."""
    rows = db.execute(select(QuickNote).order_by(desc(QuickNote.id)).limit(20)).scalars().all()
    return [
        QuickNoteOut(id=r.id, author=r.author, content=r.content, created_at=r.created_at)
        for r in rows
    ]


@router.post("/quick-notes", response_model=QuickNoteOut, status_code=status.HTTP_201_CREATED)
def create_quick_note(
    payload: QuickNoteCreate,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> QuickNoteOut:
    """Create a new quick note."""
    note = QuickNote(author=user.username, content=payload.content.strip())
    db.add(note)
    db.commit()
    db.refresh(note)
    return QuickNoteOut(id=note.id, author=note.author, content=note.content, created_at=note.created_at)


@router.delete("/quick-notes/{note_id}")
def delete_quick_note(
    note_id: int,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> dict:
    """Delete a quick note by ID."""
    note = db.execute(select(QuickNote).where(QuickNote.id == note_id)).scalar_one_or_none()
    if note is None:
        raise HTTPException(status_code=404, detail="Quick note not found")
    db.delete(note)
    db.commit()
    record_audit(db, actor=user.username, action="quick_note.delete", target=str(note_id))
    return {"ok": True}
