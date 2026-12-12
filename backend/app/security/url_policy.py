"""Context-aware URL validation for internal services and external media feeds."""
import ipaddress
import socket
from typing import Literal
from urllib.parse import urlsplit

UrlContext = Literal["INTERNAL_INTEGRATION", "EXTERNAL_MEDIA_FEED"]
_BLOCKED_HOSTS = {"169.254.169.254", "metadata.google.internal", "metadata.google.internal."}
_LOCAL_SUFFIXES = (".local", ".lan", ".home")
_ALLOWED_SCHEMES = {"http", "https"}


def _public_ip(address: str) -> bool:
    ip = ipaddress.ip_address(address.split("%", 1)[0])
    return ip.is_global


def validate_url(url: str, context: UrlContext = "INTERNAL_INTEGRATION", *, resolve_dns: bool = True) -> str:
    """Validate a URL and reject unsafe address classes for the requested context.

    External feeds are resolved before use to reject DNS names pointing at private
    addresses. Callers handling redirects must invoke this again for each hop.
    """
    cleaned = url.strip()
    if not cleaned or len(cleaned) > 2048:
        raise ValueError("URL is empty or too long")
    try:
        parsed = urlsplit(cleaned)
        host = parsed.hostname
        port = parsed.port
    except ValueError as exc:
        raise ValueError("URL is malformed") from exc
    if parsed.scheme.lower() not in _ALLOWED_SCHEMES or not host:
        raise ValueError("URL must use http or https with a valid hostname")
    if parsed.username is not None or parsed.password is not None:
        raise ValueError("URL user information is not permitted")
    if port is not None and not (1 <= port <= 65535):
        raise ValueError("URL port is invalid")

    host = host.rstrip(".").lower()
    if host in _BLOCKED_HOSTS or host.endswith(".metadata.google.internal"):
        raise ValueError("Metadata service targets are not permitted")
    if host == "localhost":
        raise ValueError("Local hostnames are not permitted")
    if context == "EXTERNAL_MEDIA_FEED" and host.endswith(_LOCAL_SUFFIXES):
        raise ValueError("Local hostnames are not permitted for external media")

    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        ip = None
    if ip is not None:
        if context == "EXTERNAL_MEDIA_FEED" and not _public_ip(str(ip)):
            raise ValueError("Private, loopback, link-local, or reserved IP targets are not permitted")
        if context == "INTERNAL_INTEGRATION" and (ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_unspecified):
            raise ValueError("Loopback, link-local, multicast, or unspecified IP targets are not permitted")
    elif context == "EXTERNAL_MEDIA_FEED" and resolve_dns:
        try:
            answers = socket.getaddrinfo(host, port or (443 if parsed.scheme == "https" else 80), type=socket.SOCK_STREAM)
        except OSError as exc:
            raise ValueError("External hostname could not be resolved") from exc
        if not answers or any(not _public_ip(answer[4][0]) for answer in answers):
            raise ValueError("External hostname resolves to a non-public IP address")
    return cleaned


def validate_http_url(url: str) -> str:
    """Compatibility wrapper for existing internal service/integration schemas."""
    return validate_url(url, "INTERNAL_INTEGRATION", resolve_dns=False)
