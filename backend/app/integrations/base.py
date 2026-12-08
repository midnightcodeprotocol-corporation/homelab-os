"""Base contract and HTTP helpers for Homelab OS integration adapters."""
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any
import httpx
from urllib.parse import urljoin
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
    max_redirects: int = 5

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
        current_url = validate_http_url(url)
        request_headers = {"Accept": "application/json", **(headers or {})}
        for redirect_count in range(IntegrationAdapter.max_redirects + 1):
            resp = httpx.request(
                method=method,
                url=current_url,
                headers=request_headers,
                json=data,
                timeout=max(1.0, min(float(ctx.timeout_seconds), 30.0)),
                verify=ctx.verify_ssl,
                follow_redirects=False,
            )
            status_code = int(getattr(resp, "status_code", 200))
            if 300 <= status_code < 400:
                location = getattr(resp, "headers", {}).get("location")
                if not location:
                    raise ValueError("Integration returned an invalid redirect")
                if redirect_count >= IntegrationAdapter.max_redirects:
                    raise ValueError("Integration redirect limit exceeded")
                current_url = validate_http_url(urljoin(current_url, location))
                continue
            resp.raise_for_status()
            return resp.json() if getattr(resp, "content", b"") else {}
        raise ValueError("Integration redirect limit exceeded")
