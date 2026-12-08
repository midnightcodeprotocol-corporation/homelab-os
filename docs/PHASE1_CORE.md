# Phase 1 Durable Dashboard Core

## Dependency on Phase 0

Phase 1 depends on the completed Phase 0 compatibility baseline in `PHASE0_BASELINE.md`. The phase is not considered valid against a new empty database only; it must also work with the legacy schemas and settings data covered by `test_phase0_compatibility.py`.

## Delivered contract

- Additive, idempotent schema initialization for new dashboard tables and legacy integration columns.
- Lazy migration of safe legacy `ui_preferences` appearance data into per-user `user_preferences`.
- Legacy `/api/v1/settings` retained for application settings compatibility.
- Durable `/api/v1/dashboard/preferences` for launcher appearance and layout.
- Raster background upload/fetch/delete with local static paths and external URL SSRF validation.
- Per-user launcher shortcut CRUD and reorder.
- Partial integration and service updates while retaining existing PUT endpoints.
- Secret preservation for blank and masked update values.
- Four-second bounded parallel monitoring collection.
- `python-multipart` dependency required by the upload endpoint.

## Acceptance checks

From `apps/homelab-os/backend`:

```text
python -m compileall -q app tests
python -m pytest -q
```

The test suite includes both Phase 0 compatibility tests and Phase 1 feature tests. Frontend verification remains:

```text
npm run build
npm run lint
```

No deployment or external upload is part of Phase 1 verification.
