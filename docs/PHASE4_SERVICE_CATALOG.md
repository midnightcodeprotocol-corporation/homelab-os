# Phase 4 Service Catalog

## Delivered scope

The Service Catalog provides a single directory for homelab services and keeps the legacy import path available.

- CRUD with grouping, tags, icons, planned state, and probe configuration.
- Partial service editing through `PATCH`, while the existing full replacement `PUT` remains supported.
- Favorite, planned, and status filters in the frontend.
- HTTP and TCP availability probes with planned services excluded.
- Legacy Homepage/Homelab OS `services.yaml` import with duplicate-safe group/name updates.
- SSRF-aware URL and probe-target validation.
- Metadata storage for additive catalog attributes.

## Compatibility contract

- Existing `POST /api/v1/services`, `PUT /api/v1/services/{id}`, delete, favorite, probe, and YAML import routes remain available.
- The frontend uses `PATCH /api/v1/services/{id}` for edits so fields introduced later can be updated without replacing unrelated values.
- Existing service rows and imported rows are not deleted by catalog synchronization.

## Verification

The backend suite covers invalid schemes/private targets, CRUD, partial updates, favorite filtering, YAML import, probing, and dashboard counts. Frontend verification uses the repository build and lint commands.
