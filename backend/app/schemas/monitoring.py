"""Pydantic schemas for host monitoring, metrics history, and alerts."""
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class MonitorHostCreate(BaseModel):
    """Create monitored host payload."""

    name: str = Field(min_length=1, max_length=128)
    source_type: Literal["local", "proxmox", "prometheus"]
    host_address: str = Field(default="", max_length=128)
    integration_id: int | None = None
    node_name: str = Field(default="pve", max_length=64)
    prom_instance: str = Field(default="", max_length=128)
    cpu_alert_pct: float = Field(default=90.0, ge=10.0, le=100.0)
    mem_alert_pct: float = Field(default=90.0, ge=10.0, le=100.0)
    disk_alert_pct: float = Field(default=90.0, ge=10.0, le=100.0)


class TempSensorOut(BaseModel):
    """One temperature sensor reading exposed by the monitored source."""

    id: str
    label: str
    temp_c: float
    kind: str = "sensor"


class MetricSampleOut(BaseModel):
    """Point-in-time resource sample."""

    timestamp: datetime
    online: bool
    cpu_pct: float | None = None
    mem_pct: float | None = None
    mem_used_bytes: int | None = None
    mem_total_bytes: int | None = None
    disk_pct: float | None = None
    temp_c: float | None = None
    temp_sensors: list[TempSensorOut] = Field(default_factory=list)
    net_rx_bps: float | None = None
    net_tx_bps: float | None = None
    uptime_seconds: float | None = None
    load_1m: float | None = None
    error: str = ""


class MonitorHostOut(BaseModel):
    """Monitored host with latest snapshot and active threshold alerts."""

    id: int
    name: str
    source_type: str
    host_address: str
    integration_id: int | None
    node_name: str
    prom_instance: str
    enabled: bool
    cpu_alert_pct: float
    mem_alert_pct: float
    disk_alert_pct: float
    latest: MetricSampleOut | None = None
    alerts: list[str] = Field(default_factory=list)
