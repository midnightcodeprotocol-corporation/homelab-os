"""Personal planner API: tasks for the calendar/kanban/task-list widgets and focus sessions."""
from datetime import date, datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.auth import User
from app.models.planner import FocusSession, PlannerTask
from app.schemas.planner import (
    FocusSessionCreate,
    FocusSessionOut,
    PlannerTaskCreate,
    PlannerTaskOut,
    PlannerTaskUpdate,
)
from app.security.deps import get_current_user
from app.services.audit import record_audit

router = APIRouter(tags=["planner"])


def _owned_task(db: Session, user: User, task_id: int) -> PlannerTask:
    task = db.execute(
        select(PlannerTask).where(PlannerTask.id == task_id, PlannerTask.user_id == user.id)
    ).scalar_one_or_none()
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


@router.get("/planner/tasks")
def list_tasks(
    status_filter: str | None = Query(default=None, alias="status"),
    due_from: date | None = None,
    due_to: date | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """List the current user's planner tasks ordered by due date and manual order."""
    query = select(PlannerTask).where(PlannerTask.user_id == user.id)
    if status_filter in {"todo", "doing", "done"}:
        query = query.where(PlannerTask.status == status_filter)
    if due_from is not None:
        query = query.where(PlannerTask.due_date >= due_from)
    if due_to is not None:
        query = query.where(PlannerTask.due_date <= due_to)
    query = query.order_by(
        PlannerTask.due_date.is_(None),
        PlannerTask.due_date,
        PlannerTask.sort_order,
        PlannerTask.id,
    )
    tasks = db.execute(query).scalars().all()
    return {"tasks": [PlannerTaskOut.model_validate(task).model_dump(mode="json") for task in tasks]}


@router.post("/planner/tasks", status_code=status.HTTP_201_CREATED)
def create_task(
    payload: PlannerTaskCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Create a task for the signed-in user."""
    task = PlannerTask(
        user_id=user.id,
        title=payload.title,
        notes=payload.notes,
        status=payload.status,
        priority=payload.priority,
        due_date=payload.due_date,
        sort_order=payload.sort_order,
        completed_at=datetime.now(timezone.utc) if payload.status == "done" else None,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    record_audit(db, actor=user.username, action="planner.task_create", target=str(task.id))
    return PlannerTaskOut.model_validate(task).model_dump(mode="json")


@router.patch("/planner/tasks/{task_id}")
def update_task(
    task_id: int,
    payload: PlannerTaskUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Update title, notes, status, priority, due date, or manual order."""
    task = _owned_task(db, user, task_id)
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(task, field, value)
    if "status" in changes:
        task.completed_at = datetime.now(timezone.utc) if task.status == "done" else None
    db.commit()
    db.refresh(task)
    record_audit(db, actor=user.username, action="planner.task_update", target=str(task.id))
    return PlannerTaskOut.model_validate(task).model_dump(mode="json")


@router.delete("/planner/tasks/{task_id}")
def delete_task(
    task_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Delete one of the current user's tasks."""
    task = _owned_task(db, user, task_id)
    db.delete(task)
    db.commit()
    record_audit(db, actor=user.username, action="planner.task_delete", target=str(task_id))
    return {"ok": True}


def _today_start_utc() -> datetime:
    """Focus sessions are grouped by the UTC calendar day for a stable summary."""
    now = datetime.now(timezone.utc)
    return now.replace(hour=0, minute=0, second=0, microsecond=0)


def _as_utc(value: datetime) -> datetime:
    """SQLite returns naive datetimes; treat stored values as UTC."""
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


@router.get("/planner/focus")
def focus_summary(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Return today's focus totals plus the most recent sessions."""
    sessions = db.execute(
        select(FocusSession)
        .where(FocusSession.user_id == user.id)
        .order_by(FocusSession.created_at.desc())
        .limit(30)
    ).scalars().all()
    today = _today_start_utc()
    todays = [s for s in sessions if s.created_at and _as_utc(s.created_at) >= today]
    return {
        "today_minutes": sum(s.minutes for s in todays),
        "today_sessions": len(todays),
        "recent": [FocusSessionOut.model_validate(s).model_dump(mode="json") for s in sessions[:10]],
    }


@router.post("/planner/focus", status_code=status.HTTP_201_CREATED)
def log_focus_session(
    payload: FocusSessionCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Record a completed focus interval for the daily summary."""
    session = FocusSession(user_id=user.id, minutes=payload.minutes)
    db.add(session)
    db.commit()
    db.refresh(session)
    return FocusSessionOut.model_validate(session).model_dump(mode="json")
