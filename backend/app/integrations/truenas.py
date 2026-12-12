"""TrueNAS integration adapter (read-only pool and dataset visibility)."""
import base64
import hashlib
import json
import os
import socket
import ssl
import struct
import time
from typing import Any
from urllib.parse import urlsplit

import httpx

from app.integrations.base import AdapterContext, IntegrationAdapter
from app.schemas.integration import WidgetMetric
from app.security.url_policy import validate_http_url

_WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


def _recv_exact(sock: socket.socket, size: int) -> bytes:
    """Read exactly ``size`` bytes or raise when the socket closes."""
    data = b""
    while len(data) < size:
        chunk = sock.recv(size - len(data))
        if not chunk:
            raise ValueError("TrueNAS WebSocket connection closed")
        data += chunk
    return data


def _ws_send_frame(sock: socket.socket, opcode: int, payload: bytes) -> None:
    """Send a single masked WebSocket frame (client role requires masking)."""
    mask = os.urandom(4)
    length = len(payload)
    first = 0x80 | opcode
    if length < 126:
        header = struct.pack("!BB", first, 0x80 | length)
    elif length < 65536:
        header = struct.pack("!BBH", first, 0x80 | 126, length)
    else:
        header = struct.pack("!BBQ", first, 0x80 | 127, length)
    masked = bytes(byte ^ mask[index % 4] for index, byte in enumerate(payload))
    sock.sendall(header + mask + masked)


def _ws_recv_message(sock: socket.socket) -> bytes:
    """Read one complete text message, answering ping frames."""
    chunks: list[bytes] = []
    while True:
        header = _recv_exact(sock, 2)
        fin = bool(header[0] & 0x80)
        opcode = header[0] & 0x0F
        length = header[1] & 0x7F
        if length == 126:
            length = struct.unpack("!H", _recv_exact(sock, 2))[0]
        elif length == 127:
            length = struct.unpack("!Q", _recv_exact(sock, 8))[0]
        mask_key = _recv_exact(sock, 4) if header[1] & 0x80 else b""
        payload = _recv_exact(sock, length) if length else b""
        if mask_key:
            payload = bytes(byte ^ mask_key[index % 4] for index, byte in enumerate(payload))
        if opcode == 0x8:
            raise ValueError("TrueNAS WebSocket closed the connection")
        if opcode == 0x9:
            _ws_send_frame(sock, 0xA, payload)
            continue
        if opcode == 0xA:
            continue
        if opcode in (0x0, 0x1):
            chunks.append(payload)
            if fin:
                return b"".join(chunks)


def _ws_handshake(sock: socket.socket, scheme: str, host: str, port: int, path: str) -> None:
    """Perform the WebSocket upgrade for the TrueNAS middleware endpoint."""
    key = base64.b64encode(os.urandom(16)).decode("ascii")
    request = (
        f"GET {path} HTTP/1.1\r\n"
        f"Host: {host}:{port}\r\n"
        "Upgrade: websocket\r\n"
        "Connection: Upgrade\r\n"
        f"Sec-WebSocket-Key: {key}\r\n"
        "Sec-WebSocket-Version: 13\r\n"
        f"Origin: {scheme}://{host}:{port}\r\n"
        "\r\n"
    )
    sock.sendall(request.encode("ascii"))
    response = b""
    while b"\r\n\r\n" not in response:
        chunk = sock.recv(4096)
        if not chunk:
            raise ValueError("TrueNAS WebSocket handshake failed")
        response += chunk
        if len(response) > 16384:
            raise ValueError("TrueNAS WebSocket handshake response too large")
    status = response.split(b"\r\n", 1)[0]
    if b"101" not in status:
        raise ValueError(f"TrueNAS WebSocket upgrade rejected ({status.decode('ascii', 'replace')})")
    accept = base64.b64encode(
        hashlib.sha1((key + _WS_GUID).encode("ascii")).digest()
    ).decode("ascii")
    if accept.encode("ascii") not in response:
        raise ValueError("TrueNAS WebSocket handshake verification failed")


def _ws_rpc(ctx: AdapterContext, method: str, params: list[Any]) -> Any:
    """Call a TrueNAS middleware method over the JSON-RPC WebSocket API.

    TrueNAS 27 removed the REST ``/api/v2.0`` endpoints, so the adapter falls
    back to the middleware WebSocket at ``/api/current`` when REST returns 404.
    """
    api_key = ctx.secrets.get("api_key", "").strip()
    if not api_key:
        raise ValueError("TrueNAS api_key is required")

    url = validate_http_url(ctx.base_url.rstrip("/"))
    parsed = urlsplit(url)
    host = parsed.hostname or ""
    if not host:
        raise ValueError("TrueNAS base_url has no hostname")
    port = parsed.port or (443 if parsed.scheme == "https" else 80)
    path = f"{parsed.path.rstrip('/')}/api/current" if parsed.path.rstrip("/") else "/api/current"
    timeout = max(1.0, min(float(ctx.timeout_seconds), 30.0))

    raw = socket.create_connection((host, port), timeout=timeout)
    sock: socket.socket = raw
    try:
        if parsed.scheme == "https":
            context = ssl.create_default_context()
            if not ctx.verify_ssl:
                context.check_hostname = False
                context.verify_mode = ssl.CERT_NONE
            sock = context.wrap_socket(raw, server_hostname=host)
        sock.settimeout(timeout)
        _ws_handshake(sock, parsed.scheme, host, port, path)

        _ws_send_frame(
            sock,
            0x1,
            json.dumps(
                {
                    "jsonrpc": "2.0",
                    "msg": "method",
                    "method": "auth.login_with_api_key",
                    "params": [api_key],
                    "id": "auth",
                }
            ).encode("utf-8"),
        )
        deadline = time.monotonic() + timeout
        while True:
            if time.monotonic() > deadline:
                raise TimeoutError("TrueNAS authentication timed out")
            message = json.loads(_ws_recv_message(sock).decode("utf-8"))
            if message.get("id") != "auth":
                continue
            if message.get("error"):
                raise ValueError(f"TrueNAS authentication failed: {message['error']}")
            if message.get("result") is not True:
                raise ValueError("TrueNAS API key was rejected")
            break

        _ws_send_frame(
            sock,
            0x1,
            json.dumps(
                {
                    "jsonrpc": "2.0",
                    "msg": "method",
                    "method": method,
                    "params": params,
                    "id": "call",
                }
            ).encode("utf-8"),
        )
        deadline = time.monotonic() + timeout
        while True:
            if time.monotonic() > deadline:
                raise TimeoutError(f"TrueNAS {method} timed out")
            message = json.loads(_ws_recv_message(sock).decode("utf-8"))
            if message.get("id") != "call":
                continue
            if message.get("error"):
                raise ValueError(f"TrueNAS {method} failed: {message['error']}")
            return message.get("result")
    finally:
        try:
            _ws_send_frame(sock, 0x8, b"")
        except OSError:
            pass
        try:
            sock.close()
        except OSError:
            pass


class TrueNasAdapter(IntegrationAdapter):
    """Adapter for TrueNAS SCALE / CORE (REST v2.0 with WebSocket fallback)."""

    adapter_type = "truenas"
    display_name = "TrueNAS"
    category = "Storage"
    capabilities = ("health", "widgets", "storage")
    config_fields = ()
    secret_fields = ("api_key",)

    def _headers(self, ctx: AdapterContext) -> dict[str, str]:
        key = ctx.secrets.get("api_key", "").strip()
        if not key:
            raise ValueError("TrueNAS api_key is required")
        return {"Authorization": f"Bearer {key}"}

    def get_pools(self, ctx: AdapterContext) -> list[dict[str, Any]]:
        try:
            res = self.fetch_json(
                f"{ctx.base_url.rstrip('/')}/api/v2.0/pool",
                ctx,
                headers=self._headers(ctx),
            )
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code != 404:
                raise
            res = _ws_rpc(ctx, "pool.query", [])
        return res if isinstance(res, list) else []

    def health_check(self, ctx: AdapterContext) -> tuple[str, str]:
        pools = self.get_pools(ctx)
        healthy = sum(1 for p in pools if p.get("healthy"))
        return "healthy", f"{healthy}/{len(pools)} pools healthy"

    def collect_widgets(self, ctx: AdapterContext) -> list[WidgetMetric]:
        pools = self.get_pools(ctx)
        healthy = sum(1 for p in pools if p.get("healthy"))
        return [WidgetMetric(label="Pools", value=f"{healthy}/{len(pools)} healthy")]
