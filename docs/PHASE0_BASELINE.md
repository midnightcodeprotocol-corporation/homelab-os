# Phase 0 Baseline and Compatibility Record

## Scope

Phase 0 verifies that the existing Homelab OS v2 contract remains usable while phase 1 adds durable launcher preferences, raster background assets, shortcuts, partial updates, and stricter URL validation.

## Baseline commands

Run from `apps/homelab-os/backend`:

```text
python -m compileall -q app tests
python -m pytest -q
```

Run from `apps/homelab-os/frontend`:

```text
npm run build
npm run lint
```

The lint command may report existing React effect warnings; warnings do not fail the command.

## Compatibility guarantees

- Existing `/api/v1/settings` remains available for legacy application settings.
- New appearance data is served from `/api/v1/dashboard/preferences` and does not overwrite unrelated `AppSetting` values.
- If a legacy `ui_preferences` record exists, the first authenticated read lazily copies safe appearance fields into the per-user `user_preferences` row.
- Existing `PUT` integration and service endpoints remain available. `PATCH` adds partial-edit compatibility rather than replacing `PUT`.
- Existing integration secrets are preserved when an update receives `null`, an empty string, `********`, or `••••••••`.
- `init_db()` continues to create missing tables and applies only additive schema changes. It records `phase1-additive-schema` in an idempotent `schema_migrations` table.
- A pre-phase-one `integration_configs` table without `poll_interval_sec` is upgraded with a default value while existing rows remain intact.
- `python-multipart` is included because background upload uses FastAPI multipart parsing.

## Phase 1 synchronization contract

Phase 1 is considered compatible only when this baseline passes first. Its implementation therefore:

1. runs `init_db()` against both empty and legacy SQLite schemas;
2. preserves the legacy `/api/v1/settings`, `PUT` integration, and `PUT` service contracts;
3. uses the migrated per-user preference row as the source for new dashboard preference reads;
4. keeps additive migration records idempotent before phase-one endpoints are used;
5. includes regression tests for legacy values and new endpoint behavior in the same backend suite.

## Verification status

The compatibility checks are executable in `backend/tests/test_phase0_compatibility.py` and the phase-one behavior checks are in `backend/tests/test_phase1_core.py`.

No upload, push, or deployment is performed by these checks.
