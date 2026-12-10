"""ORM models for network inventory/topology and power management."""
from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class NetworkDevice(Base):
    """Managed network device in the topology and IP/MAC table."""

    __tablename__ = "network_devices"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    ip_address: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    mac_address: Mapped[str] = mapped_column(String(32), nullable=False, default="")
    device_type: Mapped[str] = mapped_column(String(32), nullable=False, default="server")
    parent_slug: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    links_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    probe_port: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_gateway: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_planned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    dns_server: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    notes: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class PowerNode(Base):
    """Physical host configured for Wake-on-LAN and/or authorized Proxmox power actions."""

    __tablename__ = "power_nodes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    ip_address: Mapped[str] = mapped_column(String(64), nullable=False)
    mac_address: Mapped[str] = mapped_column(String(32), nullable=False, default="")
    broadcast_ip: Mapped[str] = mapped_column(String(64), nullable=False, default="255.255.255.255")
    check_port: Mapped[int] = mapped_column(Integer, nullable=False, default=8006)
    shutdown_method: Mapped[str] = mapped_column(String(32), nullable=False, default="none")
    integration_id: Mapped[int | None] = mapped_column(
        ForeignKey("integration_configs.id", ondelete="SET NULL"), nullable=True
    )
    pve_node: Mapped[str] = mapped_column(String(64), nullable=False, default="pve")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class PowerOperationLog(Base):
    """Audit trail of Wake-on-LAN and power control operations."""

    __tablename__ = "power_operation_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    node_name: Mapped[str] = mapped_column(String(128), nullable=False)
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    actor: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="success")
    detail: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True
    )
