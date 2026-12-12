"""Planner tasks and focus sessions: CRUD, validation, and per-user isolation."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_planner_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'planner_test.db').as_posix()}"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models.auth import User  # noqa: E402
from app.security.crypto import hash_password  # noqa: E402
from app.security.rate_limit import login_rate_limiter  # noqa: E402


def _login(client: TestClient, username: str, role: str = "owner") -> str:
    login_rate_limiter.reset("testclient")
    with SessionLocal() as db:
        if not db.query(User).filter(User.username == username).first():
            db.add(User(username=username, password_hash=hash_password("StrongPassword123!"), role=role))
            db.commit()
    r = client.post("/api/v1/auth/login", json={"username": username, "password": "StrongPassword123!"})
    assert r.status_code == 200
    return r.json()["csrf_token"]


def test_planner_tasks_and_focus_sessions():
    with TestClient(app) as client:
        assert client.get("/api/v1/planner/tasks").status_code == 401
        csrf = _login(client, "plannerowner")
        h = {"X-CSRF-Token": csrf}

        assert client.post(
            "/api/v1/planner/tasks", json={"title": "No CSRF"}
        ).status_code == 403

        first = client.post(
            "/api/v1/planner/tasks",
            json={"title": "  Patch NAS firmware  ", "priority": "high", "due_date": "2026-12-10"},
            headers=h,
        )
        assert first.status_code == 201, first.text
        task = first.json()
        assert task["title"] == "Patch NAS firmware"
        assert task["status"] == "todo"
        assert task["priority"] == "high"
        assert task["due_date"] == "2026-12-10"
        assert task["completed_at"] is None

        second = client.post(
            "/api/v1/planner/tasks",
            json={"title": "Backup configs", "due_date": "2026-12-09"},
            headers=h,
        )
        assert second.status_code == 201
        undated = client.post("/api/v1/planner/tasks", json={"title": "Someday"}, headers=h)
        assert undated.status_code == 201

        listing = client.get("/api/v1/planner/tasks", headers=h).json()["tasks"]
        assert [item["title"] for item in listing] == [
            "Backup configs",
            "Patch NAS firmware",
            "Someday",
        ]

        completed = client.patch(
            f"/api/v1/planner/tasks/{task['id']}",
            json={"status": "done"},
            headers=h,
        )
        assert completed.status_code == 200
        assert completed.json()["completed_at"] is not None

        reopened = client.patch(
            f"/api/v1/planner/tasks/{task['id']}",
            json={"status": "doing", "notes": "waiting on vendor"},
            headers=h,
        )
        assert reopened.status_code == 200
        assert reopened.json()["completed_at"] is None
        assert reopened.json()["notes"] == "waiting on vendor"

        assert client.patch(
            f"/api/v1/planner/tasks/{task['id']}", json={"title": "   "}, headers=h
        ).status_code == 422
        assert client.patch(
            f"/api/v1/planner/tasks/{task['id']}", json={"status": "blocked"}, headers=h
        ).status_code == 422
        assert client.post(
            "/api/v1/planner/tasks", json={"title": "x" * 201}, headers=h
        ).status_code == 422

        done_only = client.get("/api/v1/planner/tasks?status=done", headers=h).json()["tasks"]
        assert done_only == []
        assert len(client.get("/api/v1/planner/tasks?status=doing", headers=h).json()["tasks"]) == 1

        dela = client.post("/api/v1/planner/tasks", json={"title": "Delete me"}, headers=h).json()
        assert client.delete(f"/api/v1/planner/tasks/{dela['id']}", headers=h).status_code == 200
        assert client.delete(f"/api/v1/planner/tasks/{dela['id']}", headers=h).status_code == 404

        assert client.post("/api/v1/planner/focus", json={"minutes": 25}, headers=h).status_code == 201
        assert client.post("/api/v1/planner/focus", json={"minutes": 15}, headers=h).status_code == 201
        assert client.post("/api/v1/planner/focus", json={"minutes": 0}, headers=h).status_code == 422
        focus = client.get("/api/v1/planner/focus", headers=h).json()
        assert focus["today_minutes"] == 40
        assert focus["today_sessions"] == 2


def test_backup_snapshot_contains_and_restores_planner_tasks():
    with TestClient(app) as client:
        csrf = _login(client, "plannerbackup")
        h = {"X-CSRF-Token": csrf}

        created = client.post(
            "/api/v1/planner/tasks",
            json={"title": "Backup me", "due_date": "2026-12-20", "priority": "low"},
            headers=h,
        )
        assert created.status_code == 201
        task_id = created.json()["id"]

        from app.core.database import SessionLocal
        from app.services.backup import build_snapshot, export_backup, restore_backup

        with SessionLocal() as db:
            snapshot = build_snapshot(db)
            rows = [row for row in snapshot["planner_tasks"] if row["title"] == "Backup me"]
            assert rows and rows[0]["due_date"] == "2026-12-20"
            filename = export_backup(db, prefix="planner-test")

        assert client.delete(f"/api/v1/planner/tasks/{task_id}", headers=h).status_code == 200

        with SessionLocal() as db:
            owner = db.query(User).filter(User.username == "plannerbackup").one()
            result = restore_backup(db, filename, target_user_id=owner.id)
        assert result["restored"]["planner_tasks"] == 1

        restored = client.get("/api/v1/planner/tasks", headers=h).json()["tasks"]
        assert any(task["title"] == "Backup me" and task["due_date"] == "2026-12-20" for task in restored)


def test_planner_isolation_between_users():
    with TestClient(app) as owner_client:
        owner_csrf = _login(owner_client, "plannerowner")
        owner_headers = {"X-CSRF-Token": owner_csrf}
        owned = owner_client.post(
            "/api/v1/planner/tasks",
            json={"title": "Owner only"},
            headers=owner_headers,
        )
        assert owned.status_code == 201
        task_id = owned.json()["id"]

    with TestClient(app) as other_client:
        other_csrf = _login(other_client, "plannerother", role="viewer")
        oh = {"X-CSRF-Token": other_csrf}
        listed = other_client.get("/api/v1/planner/tasks", headers=oh).json()["tasks"]
        assert all(task["title"] != "Owner only" for task in listed)
        assert other_client.patch(
            f"/api/v1/planner/tasks/{task_id}", json={"status": "done"}, headers=oh
        ).status_code == 404
        assert other_client.delete(f"/api/v1/planner/tasks/{task_id}", headers=oh).status_code == 404
        assert other_client.get("/api/v1/planner/focus", headers=oh).json()["today_minutes"] == 0
