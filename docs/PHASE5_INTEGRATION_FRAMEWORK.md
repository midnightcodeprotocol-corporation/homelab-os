# Phase 5 Integration Framework

## Delivered contract

- Every adapter implements the shared `IntegrationAdapter` contract and exposes capabilities, configuration fields, and secret fields through the registry.
- Adapter HTTP calls use the configured timeout, TLS verification setting, JSON request payloads, and bounded redirect handling.
- Each redirect target is revalidated with the internal URL policy before the next request, preventing redirects to metadata or unsafe targets.
- Widget collection remains parallel and uses per-integration TTL caching with explicit invalidation after configuration changes.
- Adapter feature flags can disable individual adapter types with `HOMELAB_DISABLED_INTEGRATION_ADAPTERS=type1,type2` without deleting registered code or existing database rows.
- Health checks persist bounded status messages and never expose decrypted secrets through response schemas.

## Compatibility

- Existing integration CRUD, legacy PUT updates, PATCH updates, widget collection, and adapter registry names remain available when no feature flags are configured.
- Disabled adapters are omitted from the adapter creation catalog and treated as unavailable for new health/widget work; their stored configuration remains intact and can be re-enabled by removing the flag.

## Verification

The Phase 5 tests cover adapter registration, encrypted secret handling, health checks, widget cache behavior, feature flags, and unsafe redirect rejection. No external integration endpoint is contacted by the test suite.
