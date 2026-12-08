# Phase 3 Frontend UI Components

## Scope

Phase 3 turns the Phase 1 backend contract and Phase 2 API/store layer into user-facing controls without removing the existing launcher workflows.

## Delivered UI

- Background Studio remains in Settings and now gives logged-in users a persistent upload, server-side URL fetch, recent asset selection, glass controls, and Save & Apply flow.
- Launcher Shortcuts manager is available from Settings with create, edit, favorite, delete, and move-up/move-down ordering controls.
- Favorite shortcuts are surfaced in the Launcher as a compact glass panel and remain non-blocking when the API is unavailable.
- Integrations now have an editor for partial updates, polling/timeout/cache controls, adapter configuration fields, and masked secret entry.
- Integration Test Draft sends the unsaved draft to the backend and does not persist it.
- Existing PUT-based create/update flows, legacy application settings, and local-storage launcher fallback remain available.

## Compatibility and safety

- Empty secret fields are omitted from PATCH requests, preserving encrypted values on the server.
- All state-changing requests carry the existing CSRF token.
- Shortcut and integration URLs continue to be validated by the backend policy.
- The frontend accepts the API's opacity ratios while preserving the existing UI's percentage-based controls.

## Verification

From `apps/homelab-os/frontend`:

```text
npm run build
npm run lint
```

The build passes. Lint exits successfully with existing React effect/dependency warnings. Backend compatibility and feature tests remain the release gate for the API contract.
