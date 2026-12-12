# Phase 10 Automation

## Delivered scope

- Allowlisted automation actions for service probing, host metric collection, notification dispatch, and Wake-on-LAN.
- Manual execution for operator-capable users.
- Interval-based schedule worker with bounded polling and graceful failure isolation.
- Secret-protected webhook triggers using `X-Webhook-Secret`.
- Enable/disable controls, deletion for owner/admin users, and execution history.
- Frontend forms for action-specific notification and Wake-on-LAN configuration.

## Safety contract

- Validation rejects unsupported actions, unknown action configuration fields, invalid notification severity, oversized messages, missing WoL targets, and weak webhook secrets.
- Webhook rules require a secret of at least 12 characters; secrets are stored as hashes and never returned.
- Webhook requests are rate-limited per rule and source address, including valid requests, to reduce replay floods.
- Non-webhook rules cannot carry webhook secrets.
- Scheduler executes only enabled `schedule` rules and honors each rule's interval.
- Per-rule locks prevent overlapping execution; concurrent attempts are recorded as `skipped` rather than executed twice.
- Executor errors are recorded with generic user-facing detail so internal exception text and sensitive endpoint data do not enter execution history.
- No shell or arbitrary command execution is available; all actions delegate to existing bounded service, monitoring, notification, and WoL safeguards.
- Manual and configuration mutations retain authentication, RBAC, CSRF protection, and audit logging.

## Compatibility

Existing automation rule CRUD, toggle, manual run, webhook trigger, execution history, and action names remain available. Scheduled rules now execute through the application lifecycle worker without changing the API response shape.

## Verification

The automation regression suite covers authentication, unsupported action rejection, weak webhook secret rejection, valid webhook execution, manual execution, and execution history. Backend compile/tests and frontend build/lint are run without contacting external systems.
