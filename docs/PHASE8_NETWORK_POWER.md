# Phase 8 Network & Power

## Delivered scope

- Network topology tree with IP/MAC inventory, service-to-IP discovery, optional TCP reachability probes, and legacy `network.yaml` import.
- Wake-on-LAN node inventory with configurable private broadcast address.
- Proxmox host shutdown/reboot controls with typed target-name confirmation and operation history.
- Role-aware UI controls for network administration, Wake-on-LAN, and destructive power actions.

## Safety contract

- Network and power mutations require an authenticated owner/admin session with CSRF protection; Wake-on-LAN additionally permits operators.
- Network device and power node schemas validate IP addresses, MAC addresses, ports, slugs, broadcast targets, and Proxmox node names.
- Topology refresh does not probe public IP addresses, avoiding use as a public-network port scanner.
- WoL packets accept only normalized six-byte MAC addresses and global/private broadcast targets permitted by the schema; power node execution revalidates the broadcast address.
- Proxmox power nodes must reference an enabled Proxmox integration. Runtime control dispatches through the adapter registry, so disabled adapter feature flags also disable host power control.
- Shutdown and reboot actions require exact-name confirmation, are allowlisted, and record both successful and failed operations in the power log and audit log.
- Legacy YAML import remains additive/idempotent by device slug and rejects malformed entries instead of partially persisting invalid values.

## Compatibility

Existing topology, device CRUD, YAML import, power-node CRUD, Wake-on-LAN, and Proxmox power endpoint paths remain unchanged. The changes add boundary validation and capability-aware dispatch without changing response shapes.

## Verification

The Phase 8 regression suite covers authentication, invalid MAC and broadcast rejection, legacy topology import, duplicate-safe topology behavior, mocked WoL, confirmation protection, and mocked Proxmox power execution. No WoL packet or live Proxmox request is sent during tests.
