# API Reference — Homelab OS v2 (`/api/v1`)

All endpoints except `/health`, `/system/info`, `/auth/setup`, `/auth/login`, and `/automation/webhook/{slug}` require an authenticated session cookie. Mutating requests require `X-CSRF-Token`.

- **System**: `GET /api/v1/health`, `GET /api/v1/system/info`
- **Auth & Audit**: `POST /api/v1/auth/setup`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, `GET /api/v1/audit-logs`
- **Dashboard & Settings**: `GET/PUT /api/v1/settings`, `GET /api/v1/dashboard/weather`, `GET /api/v1/dashboard/overview`, `GET/POST /api/v1/quick-notes`, `DELETE /api/v1/quick-notes/{id}`
- **Service Catalog**: `GET/POST /api/v1/services`, `PUT/DELETE /api/v1/services/{id}`, `PATCH /api/v1/services/{id}/favorite`, `POST /api/v1/services/probe`, `POST /api/v1/services/import-yaml`
- **Integrations & Widgets**: `GET /api/v1/integrations/types`, `GET/POST /api/v1/integrations`, `PUT/DELETE /api/v1/integrations/{id}`, `PATCH /api/v1/integrations/{id}/toggle`, `POST /api/v1/integrations/{id}/test`, `GET /api/v1/widgets`
- **Virtualization, Docker & Storage**: `GET /api/v1/virtualization/overview`, `POST /api/v1/virtualization/{id}/guests/{node}/{type}/{vmid}/{action}`, `GET /api/v1/docker/overview`, `POST /api/v1/docker/{id}/containers/{ep}/{cid}/{action}`, `GET /api/v1/storage/overview`
- **Monitoring**: `GET/POST /api/v1/monitor/hosts`, `DELETE /api/v1/monitor/hosts/{id}`, `POST /api/v1/monitor/collect`, `GET /api/v1/monitor/hosts/{id}/history`, `WS /api/v1/ws/monitor`
- **Network & Power**: `GET /api/v1/network/topology`, `POST /api/v1/network/devices`, `DELETE /api/v1/network/devices/{id}`, `POST /api/v1/network/import-yaml`, `GET/POST /api/v1/power/nodes`, `DELETE /api/v1/power/nodes/{id}`, `POST /api/v1/power/nodes/{id}/wake`, `POST /api/v1/power/nodes/{id}/power`
- **Runbooks & Notifications**: `GET/POST /api/v1/runbooks`, `PUT/DELETE /api/v1/runbooks/{slug}`, `POST /api/v1/runbooks/preview`, `POST /api/v1/runbooks/{slug}/checklist`, `GET /api/v1/runbooks/{slug}/revisions`, `GET/POST /api/v1/notifications/channels`, `POST /api/v1/notifications/dispatch`, `GET /api/v1/notifications/events`
- **Automation**: `GET/POST /api/v1/automation/rules`, `PATCH /api/v1/automation/rules/{id}/toggle`, `POST /api/v1/automation/rules/{id}/run`, `POST /api/v1/automation/webhook/{slug}`, `GET /api/v1/automation/executions`
- **Admin & Assistant**: `GET/POST /api/v1/admin/users`, `PATCH /api/v1/admin/users/{id}`, `GET /api/v1/admin/backups`, `POST /api/v1/admin/backups/export`, `POST /api/v1/admin/backups/restore`, `GET /api/v1/admin/diagnostics`, `POST /api/v1/assistant/ask`
