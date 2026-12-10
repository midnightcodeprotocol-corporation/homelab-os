"""Runbooks API endpoints (Markdown, sanitized preview, checklists, and revisions)."""
import json
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.auth import User
from app.models.operations import Runbook, RunbookRevision
from app.schemas.operations import (
    ChecklistToggleRequest,
    RunbookCreate,
    RunbookOut,
    RunbookPreviewRequest,
    RunbookRevisionOut,
    RunbookUpdate,
)
from app.security.deps import get_current_user, require_roles
from app.services.audit import record_audit
from app.services.runbooks import (
    render_safe_markdown,
    slugify_title,
    to_runbook_out,
    toggle_task_in_markdown,
)

router = APIRouter(tags=["runbooks"])


@router.get("/runbooks", response_model=list[RunbookOut])
def list_runbooks(
    q: str = Query(default=""),
    category: str = Query(default=""),
    tag: str = Query(default=""),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[RunbookOut]:
    """List runbooks with optional search, category, and tag filters."""
    rows = db.execute(select(Runbook).order_by(desc(Runbook.updated_at))).scalars().all()
    items = [to_runbook_out(r) for r in rows]
    if category.strip():
        items = [r for r in items if r.category.lower() == category.strip().lower()]
    if tag.strip():
        items = [r for r in items if any(t.lower() == tag.strip().lower() for t in r.tags)]
    if q.strip():
        needle = q.strip().lower()
        items = [
            r
            for r in items
            if needle in r.title.lower() or needle in r.content.lower() or needle in r.category.lower()
        ]
    return items


@router.post("/runbooks/preview")
def preview_markdown(
    payload: RunbookPreviewRequest,
    _user: User = Depends(get_current_user),
) -> dict:
    """Render Markdown to XSS-sanitized HTML."""
    return {"html": render_safe_markdown(payload.content)}


@router.post("/runbooks", response_model=RunbookOut, status_code=status.HTTP_201_CREATED)
def create_runbook(
    payload: RunbookCreate,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> RunbookOut:
    """Create a new runbook and initial revision."""
    base = slugify_title(payload.title)
    slug = base
    idx = 2
    while db.execute(select(Runbook).where(Runbook.slug == slug)).scalar_one_or_none() is not None:
        slug = f"{base}-{idx}"
        idx += 1

    rb = Runbook(
        slug=slug,
        title=payload.title.strip(),
        category=payload.category.strip() or "General",
        tags_json=json.dumps([t.strip() for t in payload.tags if t.strip()]),
        content=payload.content,
        author=user.username,
    )
    db.add(rb)
    db.flush()
    db.add(RunbookRevision(runbook_id=rb.id, content=rb.content, edited_by=user.username))
    db.commit()
    db.refresh(rb)
    record_audit(db, actor=user.username, action="runbook.create", target=rb.slug)
    return to_runbook_out(rb)


@router.put("/runbooks/{slug}", response_model=RunbookOut)
def update_runbook(
    slug: str,
    payload: RunbookUpdate,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> RunbookOut:
    """Update a runbook and record a new revision."""
    rb = db.execute(select(Runbook).where(Runbook.slug == slug)).scalar_one_or_none()
    if rb is None:
        raise HTTPException(status_code=404, detail="Runbook not found")

    rb.title = payload.title.strip()
    rb.category = payload.category.strip() or "General"
    rb.tags_json = json.dumps([t.strip() for t in payload.tags if t.strip()])
    rb.content = payload.content
    db.add(RunbookRevision(runbook_id=rb.id, content=payload.content, edited_by=user.username))
    db.commit()
    db.refresh(rb)
    record_audit(db, actor=user.username, action="runbook.update", target=rb.slug)
    return to_runbook_out(rb)


@router.post("/runbooks/{slug}/checklist", response_model=RunbookOut)
def toggle_checklist(
    slug: str,
    payload: ChecklistToggleRequest,
    user: User = Depends(require_roles("owner", "admin", "operator")),
    db: Session = Depends(get_db),
) -> RunbookOut:
    """Toggle a checklist item in a runbook."""
    rb = db.execute(select(Runbook).where(Runbook.slug == slug)).scalar_one_or_none()
    if rb is None:
        raise HTTPException(status_code=404, detail="Runbook not found")
    rb.content = toggle_task_in_markdown(rb.content, payload.index, payload.checked)
    db.commit()
    db.refresh(rb)
    return to_runbook_out(rb)


@router.get("/runbooks/{slug}/revisions", response_model=list[RunbookRevisionOut])
def list_revisions(
    slug: str,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[RunbookRevisionOut]:
    """Return revision history for a runbook."""
    rb = db.execute(select(Runbook).where(Runbook.slug == slug)).scalar_one_or_none()
    if rb is None:
        raise HTTPException(status_code=404, detail="Runbook not found")
    revs = (
        db.execute(
            select(RunbookRevision)
            .where(RunbookRevision.runbook_id == rb.id)
            .order_by(desc(RunbookRevision.id))
            .limit(30)
        )
        .scalars()
        .all()
    )
    return [
        RunbookRevisionOut(id=r.id, edited_by=r.edited_by, content=r.content, created_at=r.created_at)
        for r in revs
    ]


@router.delete("/runbooks/{slug}")
def delete_runbook(
    slug: str,
    user: User = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
) -> dict:
    """Delete a runbook."""
    rb = db.execute(select(Runbook).where(Runbook.slug == slug)).scalar_one_or_none()
    if rb is None:
        raise HTTPException(status_code=404, detail="Runbook not found")
    db.delete(rb)
    db.commit()
    record_audit(db, actor=user.username, action="runbook.delete", target=slug)
    return {"ok": True}
