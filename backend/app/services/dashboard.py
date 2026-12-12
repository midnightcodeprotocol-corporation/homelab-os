"""Settings persistence and Open-Meteo weather adapter."""
import json
import time
import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.system import AppSetting
from app.schemas.dashboard import AppSettingsOut, AppSettingsUpdate, WeatherOut

_SETTINGS_KEY = "ui_preferences"
_WEATHER_CACHE: dict[str, tuple[float, WeatherOut]] = {}
_WEATHER_TTL = 600.0

_WMO_CODES = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    80: "Rain showers",
    95: "Thunderstorm",
}


def get_app_settings(db: Session) -> AppSettingsOut:
    """Load persisted settings merged with defaults."""
    base = AppSettingsOut()
    tz_row = db.execute(select(AppSetting).where(AppSetting.key == "timezone")).scalar_one_or_none()
    lang_row = db.execute(select(AppSetting).where(AppSetting.key == "language")).scalar_one_or_none()
    pref_row = db.execute(select(AppSetting).where(AppSetting.key == _SETTINGS_KEY)).scalar_one_or_none()

    data = base.model_dump()
    if tz_row:
        data["timezone"] = tz_row.value
    if lang_row:
        data["language"] = lang_row.value
    if pref_row:
        try:
            loaded = json.loads(pref_row.value)
            if isinstance(loaded, dict):
                data.update({k: v for k, v in loaded.items() if k in data})
        except json.JSONDecodeError:
            pass
    return AppSettingsOut(**data)


def update_app_settings(db: Session, patch: AppSettingsUpdate) -> AppSettingsOut:
    """Persist updated settings to AppSetting table."""
    current = get_app_settings(db).model_dump()
    updates = patch.model_dump(exclude_unset=True)
    current.update(updates)

    for key in ("timezone", "language"):
        if key in updates:
            row = db.execute(select(AppSetting).where(AppSetting.key == key)).scalar_one_or_none()
            if row is None:
                db.add(AppSetting(key=key, value=str(current[key])))
            else:
                row.value = str(current[key])

    pref_row = db.execute(select(AppSetting).where(AppSetting.key == _SETTINGS_KEY)).scalar_one_or_none()
    serialized = json.dumps(current)
    if pref_row is None:
        db.add(AppSetting(key=_SETTINGS_KEY, value=serialized))
    else:
        pref_row.value = serialized

    db.commit()
    _WEATHER_CACHE.clear()
    return AppSettingsOut(**current)


def fetch_weather(cfg: AppSettingsOut) -> WeatherOut:
    """Fetch current weather from Open-Meteo if enabled and coordinates are configured."""
    if not cfg.weather_enabled:
        return WeatherOut(enabled=False, status="disabled", provider=cfg.weather_provider)

    if cfg.weather_lat is None or cfg.weather_lon is None:
        return WeatherOut(
            enabled=True,
            status="unconfigured",
            provider=cfg.weather_provider,
            location=cfg.weather_location,
        )

    cache_key = f"{cfg.weather_lat:.4f},{cfg.weather_lon:.4f}"
    now = time.monotonic()
    cached = _WEATHER_CACHE.get(cache_key)
    if cached and (now - cached[0]) < _WEATHER_TTL:
        return cached[1]

    try:
        resp = httpx.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": cfg.weather_lat,
                "longitude": cfg.weather_lon,
                "current": "temperature_2m,weather_code",
                "timezone": "auto",
            },
            timeout=5.0,
        )
        resp.raise_for_status()
        current = resp.json().get("current") or {}
        temp = current.get("temperature_2m")
        code = current.get("weather_code")
        condition = _WMO_CODES.get(code, "Unknown") if code is not None else "Unknown"
        out = WeatherOut(
            enabled=True,
            status="ok",
            provider=cfg.weather_provider,
            location=cfg.weather_location or f"{cfg.weather_lat:.2f}, {cfg.weather_lon:.2f}",
            temperature_c=float(temp) if temp is not None else None,
            weather_code=int(code) if code is not None else None,
            condition=condition,
        )
        _WEATHER_CACHE[cache_key] = (now, out)
        return out
    except Exception:
        return WeatherOut(
            enabled=True,
            status="error",
            provider=cfg.weather_provider,
            location=cfg.weather_location,
            condition="Weather provider unreachable",
        )
