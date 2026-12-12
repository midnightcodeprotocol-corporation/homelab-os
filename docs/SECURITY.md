# Security Architecture — Homelab OS v2

## Controls Implemented
- **First Boot Setup Token**: One-time token with 30-minute expiration, stored hashed (SHA-256) and deleted upon completion.
- **Password Hashing**: PBKDF2-HMAC-SHA256 (`600,000` iterations, random 16-byte salt).
- **Session Management**: Server-side DB sessions (`user_sessions`) with `HttpOnly`, `SameSite=Lax` cookies.
- **CSRF & Origin Protection**: Per-session `X-CSRF-Token` header + `Origin` host validation on all mutating requests.
- **RBAC**: Enforced server-side for `owner`, `admin`, `operator`, and `viewer`.
- **Rate Limiting**: Sliding-window IP rate limiter on login (`8`/5m) and setup (`5`/5m).
- **Secrets at Rest**: Integration and notification credentials encrypted with Fernet (`master.key`, `0o600`), never returned in API responses.
- **SSRF Guardrails**: URLs validated to `http`/`https` only; link-local and cloud metadata hosts blocked.
- **XSS Prevention**: Runbook Markdown rendered through a strict tag/attribute allowlist sanitizer (`html_sanitizer.py`).
- **Audit Logging**: All auth, admin, power, virtualization, Docker, and configuration changes recorded in `audit_logs`.
- **Container Hardening**: `Dockerfile.v2` runs as non-root user `homelab`.
