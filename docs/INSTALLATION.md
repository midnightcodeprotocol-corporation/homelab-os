# Installation Guide — Homelab OS v2

## Docker Compose (Recommended)

1. Copy `.env.v2.example` to `.env` inside `apps/homelab-os/`:
   ```bash
   cp .env.v2.example .env
   ```
2. Build and start the container:
   ```bash
   docker compose -f docker-compose.v2.yml up -d --build
   ```
3. Retrieve the one-time First Boot setup token (valid 30 minutes):
   ```bash
   docker exec homelab-os-v2 cat /data/setup.token
   ```
4. Open `http://<SERVER-IP>:8088` and complete the **First Boot Wizard**.

## Local Development

### Backend
```bash
cd apps/homelab-os/backend
python -m venv .venv
# Windows: .venv\Scripts\activate | Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd apps/homelab-os/frontend
npm install
npm run dev
```
Open `http://localhost:5173`.
