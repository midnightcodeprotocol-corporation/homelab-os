"""Strict allowlist HTML sanitizer to prevent XSS in rendered Markdown."""
from html import escape
from html.parser import HTMLParser
from urllib.parse import urlparse

_ALLOWED_TAGS = {
    "h1", "h2", "h3", "h4", "h5", "h6",
    "p", "br", "hr", "strong", "b", "em", "i", "code", "pre",
    "ul", "ol", "li", "blockquote",
    "table", "thead", "tbody", "tr", "th", "td",
    "a", "input",
}
_VOID_TAGS = {"br", "hr", "input"}
_DROP_CONTENT_TAGS = {"script", "style", "iframe", "object", "embed", "svg"}


def _safe_href(href: str) -> str | None:
    cleaned = href.strip()
    if cleaned.startswith("/") and not cleaned.startswith("//"):
        return cleaned
    parsed = urlparse(cleaned)
    if parsed.scheme in ("http", "https", "mailto"):
        return cleaned
    return None


class _Sanitizer(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self._drop_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        if t in _DROP_CONTENT_TAGS:
            self._drop_depth += 1
            return
        if self._drop_depth > 0 or t not in _ALLOWED_TAGS:
            return

        attr_map = {k.lower(): (v or "") for k, v in attrs}
        rendered_attrs: list[str] = []
        if t == "a":
            safe = _safe_href(attr_map.get("href", ""))
            if safe:
                rendered_attrs.append(f'href="{escape(safe, quote=True)}"')
                rendered_attrs.append('rel="noopener noreferrer"')
                if safe.startswith("http"):
                    rendered_attrs.append('target="_blank"')
        elif t == "input":
            if attr_map.get("type", "").lower() != "checkbox":
                return
            rendered_attrs.append('type="checkbox"')
            if "checked" in attr_map:
                rendered_attrs.append("checked")
            if "disabled" in attr_map:
                rendered_attrs.append("disabled")

        attr_str = (" " + " ".join(rendered_attrs)) if rendered_attrs else ""
        self.parts.append(f"<{t}{attr_str}>")

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in _DROP_CONTENT_TAGS:
            if self._drop_depth > 0:
                self._drop_depth -= 1
            return
        if self._drop_depth > 0 or t not in _ALLOWED_TAGS or t in _VOID_TAGS:
            return
        self.parts.append(f"</{t}>")

    def handle_data(self, data: str) -> None:
        if self._drop_depth == 0:
            self.parts.append(escape(data))


def sanitize_html(raw_html: str) -> str:
    """Sanitize HTML using a strict tag/attribute allowlist."""
    parser = _Sanitizer()
    parser.feed(raw_html)
    parser.close()
    return "".join(parser.parts)
