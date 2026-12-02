"""Base contract and HTTP helpers for Homelab OS integration adapters."""
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any
import httpx
from app.schemas.integration import AdapterDescriptor, WidgetMetric
from app.security.url_policy import validate_http_url


@dataclass(frozen=True)
class AdapterContext:
    """Resolved runtime configuration passed to an adapter."""

    base_url: str
    verify_ssl: bool
    timeout_seconds: float
    config: dict[str, Any]
    secrets: dict[str, str]


class IntegrationAdapter(ABC):
    """Abstract base class for all external homelab service adapters."""

    adapter_type: str = ""
    display_name: str = ""
    category: str = "General"
    capabilities: tuple[str, ...] = ("health", "widgets")
    config_fields: tuple[str, ...] = ()
    secret_fields: tuple[str, ...] = ()

    @classmethod
    def descriptor(cls) -> AdapterDescriptor:
        """Return public adapter metadata and capability declaration."""
        return AdapterDescriptor(
            adapter_type=cls.adapter_type,
            display_name=cls.display_name,
            category=cls.category,
            capabilities=list(cls.capabilities),
            config_fields=list(cls.config_fields),
            secret_fields=list(cls.secret_fields),
        )

    @abstractmethod
    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        """Return (status, message) where status is 'healthy' or 'unhealthy'."""

    @abstractmethod
    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        """Return up to 4 standardized widget metrics."""

    @staticmethod
    def fetch_json(
        url: str,
        ctx: AdapterContext,
        headers: dict[str, str] | None = None,
        method: str = "GET",
        data: dict[str, Any] | None = None,
    ) -> Any:
        """Perform SSRF-validated HTTP request and return parsed JSON."""
        validate_http_url(url)
        resp = httpx.request(
            method=method,
            url=url,
            headers={"Accept": "application/json", **(headers or {})},
            data=data,
            timeout=ctx.timeout_seconds,
            verify=ctx.verify_ssl,
            follow_redirects=True,
        )
        resp.raise_for_status()
        return resp.json() if resp.content else {}
