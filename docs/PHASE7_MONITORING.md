# Phase 7 Monitoring

## Delivered scope

- Local `/proc`, Proxmox node, and Prometheus node-exporter collection paths.
- Bounded parallel collection with per-cycle timeout and isolated host errors.
- Persisted metric samples with configurable retention:
  - `HOMELAB_MONITOR_RETENTION_HOURS` defaults to 24 hours;
  - values are bounded to 1–168 hours.
- Historical queries are bounded to 300 seconds–24 hours and downsampled to at most 240 points while preserving range boundaries.
- CPU, memory, disk thresholds and offline state are exposed as active alerts.
- Authenticated WebSocket snapshots at `/api/v1/ws/monitor`.
- UI fallback polling at 15 seconds when a WebSocket upgrade is unavailable.

## Safety and compatibility

- Proxmox and Prometheus monitor hosts must reference an enabled integration of the matching adapter type.
- Disabled or missing adapters produce an isolated offline sample instead of contacting an unintended endpoint.
- WebSocket clients require a valid, unexpired session cookie, an active user, and a same-origin or configured CORS origin.
- Existing monitoring REST paths and response shapes remain available; added metric byte fields are additive.
- Collection timeout is configurable with `HOMELAB_MONITOR_COLLECTION_TIMEOUT_SECONDS` and bounded to 1–30 seconds.

## Verification

The monitoring tests cover authentication, collection, mocked Proxmox metrics, threshold alerts, historical retrieval, WebSocket snapshots, and source/integration mismatch rejection. Frontend build and lint are also run as part of Phase 7 verification.
