# Phase 6 Initial Integrations

## Delivered scope

The initial integration set now has consistent registry metadata, read-only inventory paths, and explicitly authorized control paths:

- Proxmox VE: nodes, VMs, LXCs, widget metrics, and allowlisted start/shutdown/reboot actions.
- Proxmox Backup Server: datastore usage and widget summary.
- TrueNAS: pool health and widget summary.
- Portainer/Docker: endpoint/container inventory, widget summary, and allowlisted start/stop/restart actions.
- AdGuard Home: protection status, query count, blocked percentage, and health check.

## Safety contract

- Inventory endpoints only query enabled integrations and return an isolated error record when one adapter fails.
- Control endpoints require an authenticated operator-capable role, CSRF protection, an enabled integration of the expected adapter type, and allowlisted action/type values.
- Proxmox VMIDs and Docker endpoint IDs must be positive; adapter-level node/container validation remains enforced.
- Control actions are recorded in the audit log, including failed attempts.
- Capability checks use the registry, so disabling an adapter feature flag also disables its inventory/control route without deleting stored configuration.

## Compatibility

Existing integration CRUD, widget routes, Proxmox, storage, and Docker endpoint paths remain unchanged. The changes are additive validation and registry dispatch improvements only.

## Verification

The isolated Phase 6 test suite uses mocked HTTP responses and verifies adapter descriptors, inventory output, widget parity, allowlisted actions, and invalid VMID rejection. No live homelab endpoint is contacted.
