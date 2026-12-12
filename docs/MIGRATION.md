# Migration Guide — Legacy Flask (`os/`) to Homelab OS v2

1. **Legacy preservation:** Legacy `apps/homelab-os/os/` remains untouched alongside `backend/` and `frontend/`.
2. **Service Catalog:** Import `config/services.yaml` in `/services` -> **Import YAML** (`POST /api/v1/services/import-yaml`).
3. **Network Topology:** Import `os-data/network.yaml` (dari instalasi v2 Anda sendiri; tidak disertakan pada mirror publik) in `/network` -> **Import YAML** (`POST /api/v1/network/import-yaml`).
4. **Credentials:** Do **not** copy plaintext `.env` secrets automatically. Re-enter only active integration tokens in `/integrations` so they are stored Fernet-encrypted at rest.
5. **Authentication:** Complete the First Boot Wizard to create your `owner` account with PBKDF2 hashing and RBAC.
