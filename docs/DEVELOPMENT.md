# Development Guide — Homelab OS v2

## Running Tests
```bash
cd apps/homelab-os/backend
.venv\Scripts\python.exe -m pytest tests/ -v
```

## Building Frontend
```bash
cd apps/homelab-os/frontend
npm run build
```

## Adding a New Integration Adapter
1. Create a subclass of `IntegrationAdapter` in `backend/app/integrations/`.
2. Define `adapter_type`, `display_name`, `category`, `capabilities`, `config_fields`, `secret_fields`.
3. Implement `health_check(ctx)` and `collect_widgets(ctx)` using `self.fetch_json(...)`.
4. Register an instance in `backend/app/integrations/registry.py`.
5. Add unit tests with mocked HTTP responses in `backend/tests/`.
