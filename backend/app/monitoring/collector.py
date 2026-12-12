"""Infrastructure metrics collector for local /proc, Proxmox API, and Prometheus."""
import glob
import json
import os
import re
import shutil
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.integrations.base import IntegrationAdapter
from app.integrations.registry import get_adapter
from app.models.integration import IntegrationConfig
from app.models.monitoring import MetricSample, MonitorHost
from app.schemas.monitoring import MetricSampleOut, MonitorHostOut
from app.services.integrations import build_context

_PREV_LOCAL: dict[str, tuple[Any, ...]] = {}


def _read_text(path: str) -> str:
    try:
        with open(path, encoding="utf-8") as handle:
            return handle.read().strip()
    except OSError:
        return ""


def _human_temp_label(chip: str, raw_label: str, sensor: str) -> str:
    """Turn hwmon chip/label pairs into labels a person can recognise."""
    chip_l = chip.lower()
    label_l = raw_label.lower()
    if "coretemp" in chip_l or "k10temp" in chip_l:
        if label_l.startswith("package"):
            return "CPU Package"
        if label_l.startswith("core"):
            return raw_label.title()
        if label_l.startswith("tdie"):
            return "CPU Die"
        return raw_label or f"CPU {sensor}"
    if "nvme" in chip_l:
        return f"NVMe {raw_label or sensor}"
    if chip_l in {"aml_thermal", "scpi_sensors"} or "aml" in label_l:
        return "SoC / CPU"
    if "acpitz" in chip_l:
        return "Motherboard"
    if "amdgpu" in chip_l or "radeon" in chip_l:
        return f"GPU {raw_label or sensor}"
    return raw_label or f"{chip or 'Sensor'} {sensor}"


def _temp_kind(chip: str, label: str) -> str:
    chip_l = chip.lower()
    label_l = label.lower()
    if label_l.startswith("core"):
        return "core"
    if "coretemp" in chip_l or "k10temp" in chip_l or "package" in label_l:
        return "cpu"
    if "nvme" in chip_l or "drivetemp" in chip_l:
        return "storage"
    if "acpitz" in chip_l:
        return "board"
    if "aml" in chip_l or "scpi" in chip_l or "soc" in chip_l or "cpu-thermal" in label_l:
        return "soc"
    return "sensor"


def _append_temp_sensor(
    sensors: list[dict[str, Any]],
    sensor_id: str,
    label: str,
    kind: str,
    value: float,
) -> None:
    if not (0.0 < value < 200.0):
        return
    # Thermal-zone and hwmon views often expose the same die temperature. Keep
    # the first, more descriptive hwmon reading instead of duplicate rows.
    if kind in {"cpu", "soc", "board"}:
        for existing in sensors:
            if existing["kind"] == kind and abs(existing["temp_c"] - value) <= 1.5:
                return
    sensors.append(
        {
            "id": sensor_id[:96],
            "label": label[:64] or "Temperature sensor",
            "temp_c": round(value, 2),
            "kind": kind,
        }
    )


def _local_temp_sensors() -> list[dict[str, Any]]:
    """Read Linux thermal zones and hwmon sensors from the host."""
    sensors: list[dict[str, Any]] = []
    for hwmon in sorted(glob.glob("/sys/class/hwmon/hwmon*")):
        chip = _read_text(f"{hwmon}/name") or Path(hwmon).name
        for input_path in sorted(glob.glob(f"{hwmon}/temp*_input")):
            raw = _read_text(input_path)
            try:
                value = int(raw) / 1000.0
            except (TypeError, ValueError):
                continue
            sensor = Path(input_path).name.replace("_input", "")
            label_path = input_path.replace("_input", "_label")
            raw_label = _read_text(label_path)
            label = _human_temp_label(chip, raw_label, sensor)
            _append_temp_sensor(
                sensors,
                f"hwmon:{chip}:{sensor}",
                label,
                _temp_kind(chip, label),
                value,
            )
    for zone in sorted(glob.glob("/sys/class/thermal/thermal_zone*")):
        raw = _read_text(f"{zone}/temp")
        try:
            value = int(raw) / 1000.0
        except (TypeError, ValueError):
            continue
        zone_type = _read_text(f"{zone}/type") or Path(zone).name
        label = _human_temp_label(zone_type, zone_type, Path(zone).name)
        _append_temp_sensor(
            sensors,
            f"thermal:{zone_type}",
            label,
            _temp_kind(zone_type, zone_type),
            value,
        )
    return _sort_temp_sensors(sensors)


def _sort_temp_sensors(sensors: list[dict[str, Any]]) -> list[dict[str, Any]]:
    order = {"cpu": 0, "core": 1, "soc": 2, "board": 3, "storage": 4, "sensor": 5}
    return sorted(sensors, key=lambda item: (order.get(item["kind"], 9), item["label"]))


def parse_temp_sensors(raw: str | None) -> list[dict[str, Any]]:
    """Return a defensive, JSON-safe list of sensor readings."""
    try:
        parsed = json.loads(raw or "[]")
    except (TypeError, ValueError):
        return []
    if not isinstance(parsed, list):
        return []
    clean: list[dict[str, Any]] = []
    for item in parsed:
        if not isinstance(item, dict):
            continue
        try:
            value = float(item.get("temp_c"))
        except (TypeError, ValueError):
            continue
        clean.append(
            {
                "id": str(item.get("id", ""))[:96],
                "label": str(item.get("label", "Temperature sensor"))[:64],
                "temp_c": value,
                "kind": str(item.get("kind", "sensor"))[:24],
            }
        )
    return _sort_temp_sensors(clean)


def _peak_temp(sensors: list[dict[str, Any]]) -> float | None:
    if not sensors:
        return None
    return max(item["temp_c"] for item in sensors)


def _sample_local() -> dict[str, Any]:
    """Collect real local host metrics; return None for unavailable OS counters."""
    cpu: float | None = None
    mem_pct: float | None = None
    mem_used: int | None = None
    mem_total: int | None = None
    temp: float | None = None
    rx_bps: float | None = None
    tx_bps: float | None = None
    uptime: float | None = None
    load_1m: float | None = None

    if Path("/proc/stat").exists():
        with open("/proc/stat", encoding="utf-8") as f:
            vals = list(map(int, f.readline().split()[1:]))
        idle, tot = vals[3] + vals[4], sum(vals)
        prev = _PREV_LOCAL.get("cpu")
        _PREV_LOCAL["cpu"] = (idle, tot)
        if prev and tot > prev[1]:
            cpu = max(0.0, min(100.0, 100.0 * (1.0 - (idle - prev[0]) / (tot - prev[1]))))

    if Path("/proc/meminfo").exists():
        mi: dict[str, int] = {}
        with open("/proc/meminfo", encoding="utf-8") as f:
            for line in f:
                k, _, rest = line.partition(":")
                parts = rest.split()
                if parts:
                    mi[k] = int(parts[0]) * 1024
        mt = mi.get("MemTotal")
        ma = mi.get("MemAvailable", mi.get("MemFree"))
        if mt and ma is not None:
            mem_total = mt
            mem_used = mt - ma
            mem_pct = 100.0 * (1.0 - ma / mt)

    temp_sensors = _local_temp_sensors()
    temp = _peak_temp(temp_sensors)

    if Path("/proc/net/dev").exists():
        rx = tx = 0
        now = time.monotonic()
        with open("/proc/net/dev", encoding="utf-8") as f:
            for line in f.readlines()[2:]:
                iface, _, rest = line.partition(":")
                iface = iface.strip()
                if iface == "lo" or re.match(r"^(veth|docker|br-|virbr|tap|fw)", iface):
                    continue
                cols = rest.split()
                if len(cols) >= 9:
                    rx += int(cols[0])
                    tx += int(cols[8])
        prev_n = _PREV_LOCAL.get("net")
        _PREV_LOCAL["net"] = (rx, tx, now)
        if prev_n and now > prev_n[2]:
            dt = now - prev_n[2]
            rx_bps = max(0.0, (rx - prev_n[0]) / dt)
            tx_bps = max(0.0, (tx - prev_n[1]) / dt)

    if Path("/proc/uptime").exists():
        with open("/proc/uptime", encoding="utf-8") as f:
            uptime = float(f.read().split()[0])

    if hasattr(os, "getloadavg"):
        try:
            load_1m = float(os.getloadavg()[0])
        except OSError:
            pass

    du = shutil.disk_usage(settings.data_dir.resolve() if settings.data_dir.exists() else Path("."))
    disk_pct = 100.0 * du.used / du.total if du.total else None

    return {
        "online": True,
        "cpu_pct": cpu,
        "mem_pct": mem_pct,
        "mem_used_bytes": mem_used,
        "mem_total_bytes": mem_total,
        "disk_pct": disk_pct,
        "disk_used_bytes": du.used,
        "disk_total_bytes": du.total,
        "temp_c": temp,
        "temp_sensors_json": json.dumps(temp_sensors, separators=(",", ":")),
        "net_rx_bps": rx_bps,
        "net_tx_bps": tx_bps,
        "uptime_seconds": uptime,
        "load_1m": load_1m,
        "error": "",
    }


def _sample_proxmox(db: Session, host: MonitorHost) -> dict[str, Any]:
    if not host.integration_id:
        raise ValueError("Proxmox host requires integration_id")
    cfg = db.execute(
        select(IntegrationConfig).where(IntegrationConfig.id == host.integration_id)
    ).scalar_one_or_none()
    if cfg is None or not cfg.enabled or cfg.adapter_type != "proxmox":
        raise ValueError("Proxmox integration not found or disabled")

    adapter = get_adapter("proxmox")
    if adapter is None:
        raise ValueError("Proxmox adapter is disabled")
    ctx = build_context(cfg)
    node = host.node_name or "pve"
    hdr = adapter._headers(ctx)  # type: ignore[attr-defined]  # noqa: SLF001
    status_data = IntegrationAdapter.fetch_json(
        f"{ctx.base_url.rstrip('/')}/api2/json/nodes/{node}/status", ctx, headers=hdr
    ).get("data", {})

    mem = status_data.get("memory") or {}
    rootfs = status_data.get("rootfs") or {}
    mem_used = mem.get("used")
    mem_total = mem.get("total")
    disk_used = rootfs.get("used")
    disk_total = rootfs.get("total")
    load_arr = status_data.get("loadavg") or []

    # The Proxmox node API does not expose motherboard/CPU sensors. When a
    # Prometheus node-exporter integration is configured, use it to enrich the
    # sample with package, per-core and storage temperatures.
    temp_sensors: list[dict[str, Any]] = []
    prom_ctx = _find_prometheus_context(db)
    if prom_ctx is not None:
        instance = (host.host_address or "").strip()
        if instance and ":" not in instance:
            instance = f"{instance}:9100"
        if instance:
            try:
                temp_sensors = _prom_temp_sensors(prom_ctx, instance)
            except Exception:
                temp_sensors = []

    return {
        "online": True,
        "cpu_pct": 100.0 * float(status_data.get("cpu", 0.0)),
        "mem_pct": (100.0 * mem_used / mem_total) if mem_total else None,
        "mem_used_bytes": mem_used,
        "mem_total_bytes": mem_total,
        "disk_pct": (100.0 * disk_used / disk_total) if disk_total else None,
        "disk_used_bytes": disk_used,
        "disk_total_bytes": disk_total,
        "temp_c": _peak_temp(temp_sensors),
        "temp_sensors_json": json.dumps(temp_sensors, separators=(",", ":")),
        "net_rx_bps": None,
        "net_tx_bps": None,
        "uptime_seconds": float(status_data["uptime"]) if status_data.get("uptime") is not None else None,
        "load_1m": float(load_arr[0]) if load_arr else None,
        "error": "",
    }


def _prom_query(ctx, expr: str) -> float | None:
    try:
        res = IntegrationAdapter.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api/v1/query?query={quote(expr)}", ctx
        )
        items = (res.get("data") or {}).get("result") or []
        return float(items[0]["value"][1]) if items else None
    except Exception:
        return None


def _prom_vector(ctx, expr: str) -> list[dict[str, Any]]:
    """Return instant-vector entries, including their label sets."""
    try:
        res = IntegrationAdapter.fetch_json(
            f"{ctx.base_url.rstrip('/')}/api/v1/query?query={quote(expr)}", ctx
        )
        items = (res.get("data") or {}).get("result") or []
        return [item for item in items if isinstance(item, dict)]
    except Exception:
        return []


def _prom_temp_sensors(ctx, instance: str) -> list[dict[str, Any]]:
    """Build per-sensor readings from node_exporter hwmon/thermal metrics."""
    # Exact label matching avoids Prometheus rejecting escaped regex dots.
    sel = f"instance={json.dumps(instance)}"
    labels: dict[tuple[str, str], str] = {}
    for entry in _prom_vector(ctx, f"node_hwmon_sensor_label{{{sel}}}"):
        metric = entry.get("metric") or {}
        chip = str(metric.get("chip", ""))
        sensor = str(metric.get("sensor", ""))
        labels[(chip, sensor)] = str(metric.get("label", ""))

    sensors: list[dict[str, Any]] = []
    for entry in _prom_vector(ctx, f"node_hwmon_temp_celsius{{{sel}}}"):
        metric = entry.get("metric") or {}
        chip = str(metric.get("chip", ""))
        sensor = str(metric.get("sensor", ""))
        try:
            value = float(entry["value"][1])
        except (KeyError, TypeError, ValueError, IndexError):
            continue
        raw_label = labels.get((chip, sensor), "")
        label = _human_temp_label(chip, raw_label, sensor)
        _append_temp_sensor(
            sensors,
            f"hwmon:{chip}:{sensor}",
            label,
            _temp_kind(chip, label),
            value,
        )

    if not any(item["kind"] == "cpu" for item in sensors):
        for entry in _prom_vector(ctx, f"node_thermal_zone_temp{{{sel}}}"):
            metric = entry.get("metric") or {}
            zone_type = str(metric.get("type", ""))
            try:
                value = float(entry["value"][1])
            except (KeyError, TypeError, ValueError, IndexError):
                continue
            label = "CPU Package" if "pkg" in zone_type.lower() else _human_temp_label(
                zone_type, zone_type, str(metric.get("zone", "zone"))
            )
            _append_temp_sensor(
                sensors,
                f"thermal:{zone_type}:{metric.get('zone', '')}",
                label,
                _temp_kind(zone_type, zone_type),
                value,
            )
    return _sort_temp_sensors(sensors)


def _find_prometheus_context(db: Session):
    """Find an enabled Prometheus integration used to enrich other sources."""
    if get_adapter("prometheus") is None:
        return None
    cfg = db.execute(
        select(IntegrationConfig)
        .where(
            IntegrationConfig.adapter_type == "prometheus",
            IntegrationConfig.enabled.is_(True),
        )
        .order_by(IntegrationConfig.id)
    ).scalars().first()
    return build_context(cfg) if cfg is not None else None


def _sample_prometheus(db: Session, host: MonitorHost) -> dict[str, Any]:
    if not host.integration_id:
        raise ValueError("Prometheus host requires integration_id")
    cfg = db.execute(
        select(IntegrationConfig).where(IntegrationConfig.id == host.integration_id)
    ).scalar_one_or_none()
    if cfg is None or not cfg.enabled or cfg.adapter_type != "prometheus":
        raise ValueError("Prometheus integration not found or disabled")

    if get_adapter("prometheus") is None:
        raise ValueError("Prometheus adapter is disabled")
    ctx = build_context(cfg)
    inst = host.prom_instance or host.host_address
    sel = f'instance=~"{re.escape(inst)}(:.*)?"'
    mt = _prom_query(ctx, f"node_memory_MemTotal_bytes{{{sel}}}")
    ma = _prom_query(ctx, f"node_memory_MemAvailable_bytes{{{sel}}}")
    ds = _prom_query(ctx, f'node_filesystem_size_bytes{{{sel},mountpoint="/"}}')
    da = _prom_query(ctx, f'node_filesystem_avail_bytes{{{sel},mountpoint="/"}}')
    cpu = _prom_query(ctx, f'100-avg(rate(node_cpu_seconds_total{{mode="idle",{sel}}}[2m]))*100')
    temp_sensors = _prom_temp_sensors(ctx, inst)

    if cpu is None and mt is None:
        raise ValueError(f"No Prometheus metrics returned for instance '{inst}'")

    return {
        "online": True,
        "cpu_pct": cpu,
        "mem_pct": (100.0 * (1.0 - ma / mt)) if (mt and ma is not None) else None,
        "mem_used_bytes": int(mt - ma) if (mt and ma is not None) else None,
        "mem_total_bytes": int(mt) if mt else None,
        "disk_pct": (100.0 * (1.0 - da / ds)) if (ds and da is not None) else None,
        "disk_used_bytes": int(ds - da) if (ds and da is not None) else None,
        "disk_total_bytes": int(ds) if ds else None,
        "temp_c": _peak_temp(temp_sensors) if temp_sensors else _prom_query(ctx, f"max(node_hwmon_temp_celsius{{{sel}}})"),
        "temp_sensors_json": json.dumps(temp_sensors, separators=(",", ":")),
        "net_rx_bps": _prom_query(ctx, f'sum(rate(node_network_receive_bytes_total{{{sel},device!="lo"}}[2m]))'),
        "net_tx_bps": _prom_query(ctx, f'sum(rate(node_network_transmit_bytes_total{{{sel},device!="lo"}}[2m]))'),
        "uptime_seconds": _prom_query(ctx, f"time()-node_boot_time_seconds{{{sel}}}"),
        "load_1m": _prom_query(ctx, f"node_load1{{{sel}}}"),
        "error": "",
    }


def collect_all_hosts(db: Session, retention_hours: int | None = None) -> int:
    """Sample all enabled hosts once and prune samples older than retention_hours."""
    hosts = db.execute(select(MonitorHost).where(MonitorHost.enabled.is_(True))).scalars().all()
    if not hosts:
        return 0

    # Detach ORM objects before concurrent work; each worker gets its own DB session.
    host_specs = [
        {"id": host.id, "name": host.name, "source_type": host.source_type,
         "integration_id": host.integration_id, "node_name": host.node_name,
         "host_address": host.host_address, "prom_instance": host.prom_instance}
        for host in hosts
    ]

    def _sample_spec(spec: dict[str, Any]) -> dict[str, Any]:
        try:
            if spec["source_type"] == "local":
                return _sample_local()
            detached = MonitorHost(**spec)
            with SessionLocal() as worker_db:
                if spec["source_type"] == "proxmox":
                    return _sample_proxmox(worker_db, detached)
                if spec["source_type"] == "prometheus":
                    return _sample_prometheus(worker_db, detached)
            raise ValueError(f"Unknown source_type '{spec['source_type']}'")
        except Exception as exc:
            return {"online": False, "error": str(exc)[:250]}

    executor = ThreadPoolExecutor(max_workers=max(1, min(len(host_specs), 16)), thread_name_prefix="monitor-sample")
    futures = [executor.submit(_sample_spec, spec) for spec in host_specs]
    timeout_seconds = settings.monitor_collection_timeout_seconds
    deadline = time.monotonic() + timeout_seconds
    results: list[dict[str, Any] | BaseException] = []
    for future in futures:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            results.append(TimeoutError())
            continue
        try:
            results.append(future.result(timeout=remaining))
        except TimeoutError:
            results.append(TimeoutError())
        except Exception as exc:
            results.append(exc)
    executor.shutdown(wait=False, cancel_futures=True)

    now = datetime.now(timezone.utc)
    for spec, data in zip(host_specs, results):
        if isinstance(data, TimeoutError):
            data = {
                "online": False,
                "error": f"Monitoring source timed out after {timeout_seconds:g} seconds",
            }
        elif isinstance(data, BaseException):
            data = {"online": False, "error": "Monitoring source failed"}
        db.add(MetricSample(host_id=spec["id"], timestamp=now, **data))

    effective_retention = settings.monitor_retention_hours if retention_hours is None else retention_hours
    effective_retention = max(1, min(int(effective_retention), 168))
    cutoff = now - timedelta(hours=effective_retention)
    db.execute(delete(MetricSample).where(MetricSample.timestamp < cutoff))
    db.commit()
    return len(hosts)


def evaluate_alerts(host: MonitorHost, sample: MetricSample | None) -> list[str]:
    """Evaluate configured alert thresholds against the latest sample."""
    if sample is None:
        return []
    if not sample.online:
        return ["Host offline"]
    alerts: list[str] = []
    if sample.cpu_pct is not None and sample.cpu_pct >= host.cpu_alert_pct:
        alerts.append(f"CPU {sample.cpu_pct:.0f}% >= {host.cpu_alert_pct:.0f}%")
    if sample.mem_pct is not None and sample.mem_pct >= host.mem_alert_pct:
        alerts.append(f"RAM {sample.mem_pct:.0f}% >= {host.mem_alert_pct:.0f}%")
    if sample.disk_pct is not None and sample.disk_pct >= host.disk_alert_pct:
        alerts.append(f"Disk {sample.disk_pct:.0f}% >= {host.disk_alert_pct:.0f}%")
    return alerts


def get_hosts_snapshot(db: Session) -> list[MonitorHostOut]:
    """Return all configured hosts with their latest sample and alert state (2 queries, no N+1)."""
    hosts = db.execute(select(MonitorHost).order_by(MonitorHost.id)).scalars().all()
    if not hosts:
        return []

    subq = (
        select(func.max(MetricSample.id).label("max_id"))
        .group_by(MetricSample.host_id)
        .subquery()
    )
    latest_rows = db.execute(select(MetricSample).join(subq, MetricSample.id == subq.c.max_id)).scalars().all()
    latest_by_host = {row.host_id: row for row in latest_rows}

    out: list[MonitorHostOut] = []
    for h in hosts:
        latest = latest_by_host.get(h.id)
        latest_out = (
            MetricSampleOut(
                timestamp=latest.timestamp,
                online=latest.online,
                cpu_pct=latest.cpu_pct,
                mem_pct=latest.mem_pct,
                mem_used_bytes=latest.mem_used_bytes,
                mem_total_bytes=latest.mem_total_bytes,
                disk_pct=latest.disk_pct,
                temp_c=latest.temp_c,
                temp_sensors=parse_temp_sensors(latest.temp_sensors_json),
                net_rx_bps=latest.net_rx_bps,
                net_tx_bps=latest.net_tx_bps,
                uptime_seconds=latest.uptime_seconds,
                load_1m=latest.load_1m,
                error=latest.error,
            )
            if latest
            else None
        )
        out.append(
            MonitorHostOut(
                id=h.id,
                name=h.name,
                source_type=h.source_type,
                host_address=h.host_address,
                integration_id=h.integration_id,
                node_name=h.node_name,
                prom_instance=h.prom_instance,
                enabled=h.enabled,
                cpu_alert_pct=h.cpu_alert_pct,
                mem_alert_pct=h.mem_alert_pct,
                disk_alert_pct=h.disk_alert_pct,
                latest=latest_out,
                alerts=evaluate_alerts(h, latest),
            )
        )
    return out


class MonitorWorker:
    """Background daemon thread for periodic metric collection."""

    def __init__(self, interval_seconds: float = 10.0) -> None:
        self.interval_seconds = interval_seconds
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, daemon=True, name="monitor-collector")
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=2.0)

    def _run(self) -> None:
        while not self._stop.is_set():
            try:
                with SessionLocal() as db:
                    collect_all_hosts(db)
            except Exception:
                pass
            self._stop.wait(self.interval_seconds)
