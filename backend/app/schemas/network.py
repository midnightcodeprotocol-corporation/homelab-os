"""Pydantic schemas for Network Topology and Power Management."""
import ipaddress
import re
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator

MAC_RE = re.compile(r"^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$")


class NetworkDeviceCreate(BaseModel):
    """Create or update a network device."""

    slug: str = Field(min_length=1, max_length=64, pattern=r"^[a-z0-9-]+$")
    name: str = Field(min_length=1, max_length=128)
    ip_address: str = Field(default="", max_length=64)
    mac_address: str = Field(default="", max_length=32)
    device_type: Literal["cloud", "router", "switch", "wifi", "server", "vm", "ct", "other"] = "server"
    parent_slug: str = Field(default="", max_length=64)
    links: list[str] = Field(default_factory=list, max_length=64)
    probe_port: int | None = Field(default=None, ge=1, le=65535)
    is_gateway: bool = False
    is_planned: bool = False
    dns_server: str = Field(default="", max_length=128)
    notes: str = Field(default="", max_length=512)

    @field_validator("links")
    @classmethod
    def _validate_links(cls, values: list[str]) -> list[str]:
        normalized = [value.strip() for value in values]
        if any(not value or len(value) > 64 or not re.fullmatch(r"[a-z0-9-]+", value) for value in normalized):
            raise ValueError("Links must contain valid device slugs")
        if len(set(normalized)) != len(normalized):
            raise ValueError("Links must not contain duplicate device slugs")
        return normalized

    @model_validator(mode="after")
    def _links_cannot_include_self(self):
        if self.slug in self.links:
            raise ValueError("A device cannot link to itself")
        return self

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

class NetworkDevicePatch(BaseModel):
    """Editable inventory and topology fields for an existing network device."""

    name: str | None = Field(default=None, min_length=1, max_length=128)
    device_type: Literal["cloud", "router", "switch", "wifi", "server", "vm", "ct", "other"] | None = None
    ip_address: str | None = Field(default=None, max_length=64)
    mac_address: str | None = Field(default=None, max_length=32)
    parent_slug: str | None = Field(default=None, max_length=64, pattern=r"^[a-z0-9-]*$")
    links: list[str] | None = Field(default=None, max_length=64)
    notes: str | None = Field(default=None, max_length=512)

    @field_validator("name")
    @classmethod
    def _check_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        value = v.strip()
        if not value:
            raise ValueError("Name must not be empty")
        return value

    @field_validator("links")
    @classmethod
    def _validate_links(cls, values: list[str] | None) -> list[str] | None:
        if values is None:
            return None
        normalized = [value.strip() for value in values]
        if any(not value or len(value) > 64 or not re.fullmatch(r"[a-z0-9-]+", value) for value in normalized):
            raise ValueError("Links must contain valid device slugs")
        if len(set(normalized)) != len(normalized):
            raise ValueError("Links must not contain duplicate device slugs")
        return normalized

    @field_validator("ip_address")
    @classmethod
    def _check_ip(cls, v: str | None) -> str | None:
        if v is None:
            return None
        value = v.strip()
        if value:
            ipaddress.ip_address(value)
        return value

    @field_validator("mac_address")
    @classmethod
    def _check_mac(cls, v: str | None) -> str | None:
        if v is None:
            return None
        value = v.strip().upper().replace("-", ":")
        if value and not MAC_RE.match(value):
            raise ValueError("Invalid MAC address format (expected AA:BB:CC:DD:EE:FF)")
        return value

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
    pve_node: str = Field(default="pve", max_length=64, pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")

    @field_validator("ip_address", "broadcast_ip")
    @classmethod
    def _check_ipv4(cls, v: str) -> str:
        s = v.strip()
        address = ipaddress.IPv4Address(s)
        if address.is_loopback or address.is_link_local or address.is_multicast:
            raise ValueError("Address must be a routable host or broadcast address")
        return s

    @field_validator("broadcast_ip")
    @classmethod
    def _check_broadcast(cls, v: str) -> str:
        address = ipaddress.IPv4Address(v.strip())
        if str(address) != "255.255.255.255" and not address.is_private:
            raise ValueError("Broadcast address must be private or 255.255.255.255")
        return str(address)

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
