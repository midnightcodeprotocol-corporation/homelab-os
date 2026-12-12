"""ORM models for monitored infrastructure hosts and time-series metric samples."""
from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


class MonitorHost(Base):
    """Configured host to monitor (local, Proxmox node, or Prometheus node_exporter)."""

    __tablename__ = "monitor_hosts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    source_type: Mapped[str] = mapped_column(String(32), nullable=False)  # local | proxmox | prometheus
    host_address: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    integration_id: Mapped[int | None] = mapped_column(
        ForeignKey("integration_configs.id", ondelete="SET NULL"), nullable=True
    )
    node_name: Mapped[str] = mapped_column(String(64), nullable=False, default="pve")
    prom_instance: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    cpu_alert_pct: Mapped[float] = mapped_column(Float, nullable=False, default=90.0)
    mem_alert_pct: Mapped[float] = mapped_column(Float, nullable=False, default=90.0)
    disk_alert_pct: Mapped[float] = mapped_column(Float, nullable=False, default=90.0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    samples: Mapped[list["MetricSample"]] = relationship(
        back_populates="host", cascade="all, delete-orphan"
    )


class MetricSample(Base):
    """Single point-in-time resource sample for a monitored host."""

    __tablename__ = "metric_samples"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    host_id: Mapped[int] = mapped_column(
        ForeignKey("monitor_hosts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True
    )
    online: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    cpu_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    mem_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    mem_used_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    mem_total_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    disk_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    disk_used_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    disk_total_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    temp_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    temp_sensors_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    net_rx_bps: Mapped[float | None] = mapped_column(Float, nullable=True)
    net_tx_bps: Mapped[float | None] = mapped_column(Float, nullable=True)
    uptime_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    load_1m: Mapped[float | None] = mapped_column(Float, nullable=True)
    error: Mapped[str] = mapped_column(String(256), nullable=False, default="")

    host: Mapped[MonitorHost] = relationship(back_populates="samples")
