"""Pydantic schemas for Network Topology and Power Management."""
import ipaddress
import re
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, field_validator

MAC_RE = re.compile(r"^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$")


class NetworkDeviceCreate(BaseModel):
    """Create or update a network device."""

    slug: str = Field(min_length=1, max_length=64, pattern=r"^[a-z0-9-]+$")
    name: str = Field(min_length=1, max_length=128)
    ip_address: str = Field(default="", max_length=64)
    mac_address: str = Field(default="", max_length=32)
    device_type: Literal["cloud", "router", "switch", "wifi", "server", "vm", "ct", "other"] = "server"
    parent_slug: str = Field(default="", max_length=64)
    probe_port: int | None = Field(default=None, ge=1, le=65535)
    is_gateway: bool = False
    is_planned: bool = False
    dns_server: str = Field(default="", max_length=128)
    notes: str = Field(default="", max_length=512)

    @field_validator("ip_address")
    @classmethod
    def _check_ip(cls, v: str) -> str:
        s = v.strip()
        if s:
            ipaddress.ip_address(s)
        return s

    @field_validator("mac_address")
    @classmethod
    def _check_mac(cls, v: str) -> str:
        s = v.strip().upper().replace("-", ":")
        if s and not MAC_RE.match(s):
            raise ValueError("Invalid MAC address format (expected AA:BB:CC:DD:EE:FF)")
        return s


class NetworkImportYamlRequest(BaseModel):
    """Legacy network.yaml import payload."""

    yaml_content: str = Field(min_length=1, max_length=100_000)


class PowerNodeCreate(BaseModel):
    """Create power-managed host."""

    name: str = Field(min_length=1, max_length=128)
    ip_address: str = Field(min_length=1, max_length=64)
    mac_address: str = Field(default="", max_length=32)
    broadcast_ip: str = Field(default="255.255.255.255", max_length=64)
    check_port: int = Field(default=8006, ge=1, le=65535)
    shutdown_method: Literal["none", "proxmox"] = "none"
    integration_id: int | None = None
    pve_node: str = Field(default="pve", max_length=64)

    @field_validator("ip_address", "broadcast_ip")
    @classmethod
    def _check_ipv4(cls, v: str) -> str:
        s = v.strip()
        ipaddress.IPv4Address(s)
        return s

    @field_validator("mac_address")
    @classmethod
    def _check_mac(cls, v: str) -> str:
        s = v.strip().upper().replace("-", ":")
        if s and not MAC_RE.match(s):
            raise ValueError("Invalid MAC address format (expected AA:BB:CC:DD:EE:FF)")
        return s


class PowerActionRequest(BaseModel):
    """Explicitly confirmed host shutdown/reboot request."""

    action: Literal["shutdown", "reboot"]
    confirm_name: str = Field(min_length=1, max_length=128)


class PowerLogOut(BaseModel):
    """Power operation history entry."""

    id: int
    node_name: str
    action: str
    actor: str
    status: str
    detail: str
    created_at: datetime
