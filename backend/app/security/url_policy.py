"""URL validation and basic SSRF guardrails for service targets and adapters."""
import ipaddress
from urllib.parse import urlparse

_BLOCKED_HOSTS = {"169.254.169.254", "metadata.google.internal"}


def validate_http_url(url: str) -> str:
    """Validate an HTTP(S) URL and reject unsafe schemes or cloud metadata endpoints."""
    cleaned = url.strip()
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("URL must use http or https with a valid hostname")

    host = parsed.hostname.lower()
    if host in _BLOCKED_HOSTS:
        raise ValueError("Target host is not permitted")

    try:
        ip = ipaddress.ip_address(host)
        if ip.is_link_local or ip.is_multicast:
            raise ValueError("Link-local or multicast IP targets are not permitted")
    except ValueError as exc:
        if "not permitted" in str(exc):
            raise
    return cleaned
