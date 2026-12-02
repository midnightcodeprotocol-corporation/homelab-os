"""Runbook Markdown rendering, checklist toggling, and slug helpers."""
import json
import re
import unicodedata
import markdown

from app.models.operations import Runbook
from app.schemas.operations import RunbookOut
from app.security.html_sanitizer import sanitize_html

_TASK_RE = re.compile(r"^(\s*[-*+]\s+)\[([ xX])\]", re.MULTILINE)


def slugify_title(title: str) -> str:
    """Create a URL-safe slug from a runbook title."""
    norm = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode("ascii").lower()
    return re.sub(r"[^a-z0-9]+", "-", norm).strip("-")[:80] or "runbook"


def render_safe_markdown(text: str) -> str:
    """Render Markdown to sanitized HTML."""
    raw_html = markdown.markdown(text, extensions=["fenced_code", "tables", "sane_lists"])
    return sanitize_html(raw_html)


def count_tasks(text: str) -> tuple[int, int]:
    """Return (total_tasks, completed_tasks) in Markdown content."""
    matches = _TASK_RE.findall(text)
    total = len(matches)
    done = sum(1 for _, mark in matches if mark.lower() == "x")
    return total, done


def toggle_task_in_markdown(text: str, index: int, checked: bool) -> str:
    """Toggle the Nth Markdown checkbox in text."""
    counter = [0]

    def _replace(m: re.Match) -> str:
        cur = counter[0]
        counter[0] += 1
        if cur == index:
            return f"{m.group(1)}[{'x' if checked else ' '}]"
        return m.group(0)

    return _TASK_RE.sub(_replace, text)


def to_runbook_out(rb: Runbook) -> RunbookOut:
    """Convert Runbook ORM model to response schema with sanitized HTML."""
    try:
        tags = json.loads(rb.tags_json)
        if not isinstance(tags, list):
            tags = []
    except json.JSONDecodeError:
        tags = []
    total, done = count_tasks(rb.content)
    return RunbookOut(
        id=rb.id,
        slug=rb.slug,
        title=rb.title,
        category=rb.category,
        tags=[str(t) for t in tags],
        content=rb.content,
        html=render_safe_markdown(rb.content),
        tasks_total=total,
        tasks_done=done,
        author=rb.author,
        updated_at=rb.updated_at,
    )
