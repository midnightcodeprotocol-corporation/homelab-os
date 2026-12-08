# Integrations Guide — Homelab OS v2

All integrations are **optional** and independently configurable in `/integrations`.

| Adapter | Category | Capabilities | Required Secrets |
|---|---|---|---|
| `proxmox` | Virtualization | health, widgets, virtualization, storage | `token_id`, `token_secret` |
| `proxmoxbackupserver` | Backup | health, widgets, storage | `token_id`, `token_secret` |
| `truenas` | Storage | health, widgets, storage | `api_key` |
| `portainer` | Containers | health, widgets, docker | `api_key` |
| `adguard` | DNS | health, widgets | `username`, `password` |
| `npm` | Reverse Proxy | health, widgets | `identity`, `secret` |
| `crowdsec` | Security | health, widgets | `api_key` |
| `tailscale` | Network | health, widgets | `api_key` (+ `device_id` config) |
| `jellyfin` | Media | health, widgets | `api_key` |
| `immich` | Photos | health, widgets | `api_key` |
| `qbittorrent` | Download | health, widgets | `username`, `password` |
| `grafana` | Monitoring | health, widgets | `username`, `password` |
| `prometheus` | Monitoring | health, widgets | — |
| `glances` | Monitoring | health, widgets | optional `username`, `password` |
| `uptimekuma` | Availability | health, widgets | — (+ `slug` config) |
| `gotify` | Notifications | health, widgets | `api_key` |
| `gitea` | Git | health, widgets | optional `api_key` |
| `customapi` | Custom | health, widgets | optional `api_key`, `header_name` |
