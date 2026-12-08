# Phase 9 Runbooks & Notifications

## Delivered scope

- Markdown runbooks with categories, tags, search, checklists, sanitized HTML preview, and revision history.
- Role-aware runbook CRUD: owner/admin/operator can create and edit; owner/admin can delete; authenticated users can read, preview, and inspect revisions.
- Notification channels for Web, Gotify, and Telegram with encrypted secret storage.
- Masked channel responses exposing only configured secret key names.
- In-app notification event history, read markers, severity levels, and dispatch results.
- Automation integration for notification delivery and Wake-on-LAN remains available.

## Safety contract

- Markdown is rendered through a strict HTML allowlist; scripts, embedded objects, unsafe links, event attributes, and non-checkbox input attributes are removed before frontend rendering.
- Runbook title, category, content, and tag payloads are bounded and blank values are rejected.
- Gotify URLs use the internal URL policy and reject metadata, loopback, link-local, multicast, and malformed targets.
- Gotify and Telegram delivery does not follow HTTP redirects automatically.
- Gotify and Telegram channel configuration validates required fields and bounded secret sizes before encryption.
- Notification delivery failures are isolated per channel and recorded with generic user-visible error detail that never contains tokens, URLs, or provider exception text.
- Channel mutations and notification dispatch retain authentication, RBAC, CSRF protection, and audit logging.

## Compatibility

Existing runbook CRUD, preview, checklist, revision, notification channel, dispatch, event history, and automation paths remain available. Secret values remain encrypted at rest and are never returned by the API.

## Verification

The Phase 9 regression suite covers unauthenticated access, XSS-safe Markdown preview, runbook CRUD/checklists/revisions, encrypted secret masking, unsafe Gotify URL rejection, mocked notification dispatch, and event read state. No external Gotify or Telegram endpoint is contacted by tests.
