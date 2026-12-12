"""Phase 10 tests for allowlisted automation rules, manual execution, and webhook triggers."""
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DIR = tempfile.mkdtemp(prefix="homelab_os_v2_p10_test_")
os.environ["HOMELAB_DATA_DIR"] = _TMP_DIR
os.environ["HOMELAB_DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR) / 'p10_test.db').as_posix()}"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models.auth import User  # noqa: E402
from app.security.crypto import hash_password  # noqa: E402
from app.security.rate_limit import login_rate_limiter  # noqa: E402
from app.api.v1.automation import webhook_rate_limiter  # noqa: E402
from app.models.automation import AutomationRule  # noqa: E402
from app.services import automation as automation_service  # noqa: E402


def _auth_owner(client: TestClient) -> str:
    login_rate_limiter.reset("testclient")
    token_file = Path(_TMP_DIR) / "setup.token"
    if token_file.exists():
        tok = token_file.read_text(encoding="utf-8").strip()
        r = client.post(
            "/api/v1/auth/setup",
            json={
                "setup_token": tok,
                "username": "p10owner",
                "password": "StrongPassword123!",
                "timezone": "Asia/Jakarta",
                "language": "en",
            },
        )
        assert r.status_code == 201
        return r.json()["csrf_token"]

    with SessionLocal() as db:
        if not db.query(User).filter(User.username == "p10owner").first():
            db.add(User(username="p10owner", password_hash=hash_password("StrongPassword123!"), role="owner"))
            db.commit()
    r = client.post("/api/v1/auth/login", json={"username": "p10owner", "password": "StrongPassword123!"})
    assert r.status_code == 200
    return r.json()["csrf_token"]


def test_automation_allowlist_manual_run_and_webhook():
    with TestClient(app) as client:
        assert client.get("/api/v1/automation/rules").status_code == 401
        csrf = _auth_owner(client)

        # Arbitrary / unsupported action is rejected
        bad = client.post(
            "/api/v1/automation/rules",
            json={"name": "Bad", "trigger_type": "manual", "action_type": "shell_exec"},
            headers={"X-CSRF-Token": csrf},
        )
        assert bad.status_code == 422

        bad_webhook = client.post(
            "/api/v1/automation/rules",
            json={
                "name": "Weak Webhook",
                "trigger_type": "webhook",
                "action_type": "collect_metrics",
                "webhook_secret": "short",
            },
            headers={"X-CSRF-Token": csrf},
        )
        assert bad_webhook.status_code == 422

        bad_config = client.post(
            "/api/v1/automation/rules",
            json={
                "name": "Invalid Notification",
                "trigger_type": "manual",
                "action_type": "send_notification",
                "action_config": {"severity": "debug"},
            },
            headers={"X-CSRF-Token": csrf},
        )
        assert bad_config.status_code == 422

        # Create webhook rule for collect_metrics
        rule = client.post(
            "/api/v1/automation/rules",
            json={
                "name": "Webhook Collect Metrics",
                "trigger_type": "webhook",
                "action_type": "collect_metrics",
                "webhook_secret": "hook-secret-123",
            },
            headers={"X-CSRF-Token": csrf},
        )
        assert rule.status_code == 201
        rid = rule.json()["id"]
        slug = rule.json()["slug"]
        assert rule.json()["has_webhook_secret"] is True

        # Wrong webhook secret rejected
        assert (
            client.post(
                f"/api/v1/automation/webhook/{slug}",
                headers={"X-Webhook-Secret": "wrong"},
            ).status_code
            == 401
        )

        # Valid webhook secret executes
        ok_hook = client.post(
            f"/api/v1/automation/webhook/{slug}",
            headers={"X-Webhook-Secret": "hook-secret-123"},
        )
        assert ok_hook.status_code == 200
        assert ok_hook.json()["status"] == "success"
        assert ok_hook.json()["trigger_source"] == "webhook"

        # A webhook endpoint is bounded against replay/request floods.
        # The invalid-secret attempt above is also counted, so 28 more valid
        # attempts reach the 30-request window before the next request fails.
        for _ in range(28):
            assert client.post(
                f"/api/v1/automation/webhook/{slug}",
                headers={"X-Webhook-Secret": "hook-secret-123"},
            ).status_code == 200
        assert client.post(
            f"/api/v1/automation/webhook/{slug}",
            headers={"X-Webhook-Secret": "hook-secret-123"},
        ).status_code == 429

        # The bucket is per rule, not per connected source address. Two
        # clients rotating addresses still hit the same replay limit.
        webhook_rate_limiter.reset(f"rule:{rid}")
        with TestClient(app, client=("10.0.0.1", 1001)) as client_a, TestClient(
            app, client=("10.0.0.2", 1002)
        ) as client_b:
            for index in range(30):
                source_client = client_a if index % 2 == 0 else client_b
                assert source_client.post(
                    f"/api/v1/automation/webhook/{slug}",
                    headers={"X-Webhook-Secret": "hook-secret-123"},
                ).status_code == 200
            assert client_a.post(
                f"/api/v1/automation/webhook/{slug}",
                headers={"X-Webhook-Secret": "hook-secret-123"},
            ).status_code == 429

        # Unknown slugs share a bounded bucket rather than creating one key
        # for every attacker-controlled slug.
        webhook_rate_limiter.reset("unknown")
        for index in range(30):
            assert client.post(f"/api/v1/automation/webhook/unknown-{index}").status_code == 404
        assert client.post("/api/v1/automation/webhook/unknown-final").status_code == 429

        # Manual run
        ok_man = client.post(
            f"/api/v1/automation/rules/{rid}/run",
            headers={"X-CSRF-Token": csrf},
        )
        assert ok_man.status_code == 200
        assert ok_man.json()["trigger_source"] == "manual"

    execs = client.get("/api/v1/automation/executions").json()
    assert len(execs) >= 2


def test_rule_locks_are_released_after_execution(monkeypatch):
    """Deleting/executing many rules must not retain one lock per rule forever."""
    automation_service._RULE_LOCKS.clear()
    with SessionLocal() as db:
        rules = []
        for index in range(3):
            rule = AutomationRule(
                name=f"Lock cleanup {index}",
                slug=f"lock-cleanup-{index}",
                trigger_type="manual",
                action_type="collect_metrics",
                action_config_json="{}",
            )
            db.add(rule)
            rules.append(rule)
        db.commit()
        monkeypatch.setattr(automation_service, "collect_all_hosts", lambda _db: 0)
        for rule in rules:
            automation_service.execute_rule(db, rule, "manual", "test")
    assert automation_service._RULE_LOCKS == {}


def test_scheduler_isolates_rule_failures(monkeypatch):
    """A failed rule transaction must not prevent later scheduled rules."""
    automation_service._RULE_LOCKS.clear()
    with SessionLocal() as db:
        for index in range(2):
            db.add(
                AutomationRule(
                    name=f"Scheduler isolation {index}",
                    slug=f"scheduler-isolation-{index}",
                    trigger_type="schedule",
                    action_type="collect_metrics",
                    action_config_json="{}",
                )
            )
        db.commit()

    called: list[int] = []
    original_execute = automation_service.execute_rule

    def execute(db, rule, trigger_source, actor):
        called.append(rule.id)
        if len(called) == 1:
            raise RuntimeError("simulated rule failure")
        return original_execute(db, rule, trigger_source, actor)

    monkeypatch.setattr(automation_service, "execute_rule", execute)
    monkeypatch.setattr(automation_service, "collect_all_hosts", lambda _db: 0)
    worker = automation_service.AutomationWorker()
    worker._run_once()
    assert len(called) == 2


def test_failed_action_rolls_back_before_recording_failure(monkeypatch):
    """An action's failed transaction must not poison the execution record."""
    with SessionLocal() as db:
        rule = AutomationRule(
            name="Rollback action",
            slug="rollback-action",
            trigger_type="manual",
            action_type="collect_metrics",
            action_config_json="{}",
        )
        db.add(rule)
        db.commit()

        def broken_action(session):
            session.add(
                automation_service.AutomationExecution(
                    rule_id=rule.id,
                    rule_name=rule.name,
                    trigger_source="internal",
                    actor="internal",
                    status="success",
                    detail="must be rolled back",
                )
            )
            session.flush()
            raise ValueError("boom")

        monkeypatch.setattr(automation_service, "collect_all_hosts", broken_action)
        event = automation_service.execute_rule(db, rule, "manual", "test")
        assert event.status == "failed"
        assert event.id is not None
        rows = db.query(automation_service.AutomationExecution).filter_by(rule_id=rule.id).all()
        assert len(rows) == 1
        assert rows[0].id == event.id
        assert rows[0].status == "failed"
