# Architecture — Homelab OS

## Overview

Homelab OS is a modular client-server control center for self-hosted homelab infrastructure.

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, WebSocket client, PWA.
- **Backend:** Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2 (async) + SQLite (default) / PostgreSQL (optional), Alembic migrations.
- **Security:** Argon2/PBKDF2 password hashing, HTTP-only session cookies, CSRF origin/token protection, RBAC (`owner`, `admin`, `operator`, `viewer`), Fernet secret encryption at rest, SSRF URL validation, structured audit logging.
- **Deployment:** Multi-stage Docker build (non-root user), Docker Compose.

## Layered Architecture

1. **Presentation Layer (`frontend/`):** Responsive React SPA + PWA + Kiosk view. Never holds infrastructure credentials.
2. **API Layer (`backend/app/api/`):** Versioned REST (`/api/v1/...`) and WebSocket (`/ws/live`) endpoints with Pydantic validation.
3. **Security Layer (`backend/app/security/`):** Authentication, RBAC dependency guards, rate limiting, CSRF, secret vault, audit logger.
4. **Application Layer (`backend/app/services/`):** Dashboard aggregation, service catalog, runbooks, backup/restore, first-boot setup.
5. **Integration Layer (`backend/app/integrations/`):** Independent adapters implementing a common `IntegrationAdapter` contract (config schema, health check, timeout/retry, capability declaration).
6. **Monitoring & Workers (`backend/app/monitoring/`, `workers/`):** Background metric sampling, service health probing, retention pruning.
7. **Data Layer (`backend/app/models/`):** SQLite/PostgreSQL tables for users, sessions, settings, services, integrations (encrypted credentials), metrics, runbooks, audit logs.

## Directory Layout

```text
apps/homelab-os/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── security/
│   │   ├── services/
│   │   ├── integrations/
│   │   ├── monitoring/
│   │   └── workers/
│   ├── tests/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── stores/
│   │   └── types/
│   └── package.json
├── docs/
│   └── audit/
├── os/                  # Legacy Flask app (preserved during incremental migration)
└── ...
```
