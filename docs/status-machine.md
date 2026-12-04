# Application Status Machine (Task 1.3 - Finalized)

This document is the finalized status model for CampusFlow placement applications. Backend handlers (future tasks) must enforce it using the shared validator in `packages/contracts`.

## Statuses

| Status | Meaning | Terminal? |
|---|---|---:|
| `APPLIED` | Student submitted application | No |
| `UNDER_REVIEW` | Recruiter/TPO has started review | No |
| `SHORTLISTED` | Candidate shortlisted for next step | No |
| `REJECTED` | Application rejected | Yes |
| `INTERVIEW_SCHEDULED` | Interview round scheduled/active | No |
| `SELECTED` | Candidate selected after interview/process | No |
| `OFFERED` | Offer issued | No |
| `DECLINED` | Candidate declined / process ended after selection-offer stage | Yes |

## Allowed transitions (source of truth)

| From | Allowed to |
|---|---|
| `APPLIED` | `UNDER_REVIEW` |
| `UNDER_REVIEW` | `SHORTLISTED`, `REJECTED` |
| `SHORTLISTED` | `INTERVIEW_SCHEDULED`, `REJECTED` |
| `INTERVIEW_SCHEDULED` | `SHORTLISTED`, `SELECTED`, `REJECTED` |
| `SELECTED` | `OFFERED`, `DECLINED` |
| `OFFERED` | `DECLINED` |
| `REJECTED` | *(none - terminal)* |
| `DECLINED` | *(none - terminal)* |

## Denied transitions (complete matrix)

Legend: ✅ allowed, ❌ denied.

| From \ To | APPLIED | UNDER_REVIEW | SHORTLISTED | REJECTED | INTERVIEW_SCHEDULED | SELECTED | OFFERED | DECLINED |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **APPLIED** | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **UNDER_REVIEW** | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **SHORTLISTED** | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **INTERVIEW_SCHEDULED** | ❌ | ❌ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| **SELECTED** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| **OFFERED** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **REJECTED** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **DECLINED** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

**Denied by rule:** same-status transitions, any transition not listed as allowed, and any transition out of a terminal status (`REJECTED`, `DECLINED`).

## Validation rules (backend enforcement in future tasks)

1. **Authenticate actor** (Cognito JWT) and load active user context.
2. **Authorize action** by role + resource scope:
   - Recruiter: only assigned-drive applications.
   - TPO: institution admin/oversight actions (per endpoint policy).
   - Student: no direct status-transition endpoint (student actions happen via dedicated workflows, e.g. accept/decline flows, only when explicitly implemented).
3. **Load current application** (canonical record) and read `status` + `version`.
4. **Validate transition** with shared pure validator (`validateApplicationStatusTransition(current, requested)`).
5. **Perform conditional write** (version + current-status guard).
6. **Write audit event** (before/after status) in same business flow.
7. **Create notification(s)** and emit real-time event after successful commit/fanout path.

## Concurrency and race-condition handling

Status changes use **optimistic concurrency** with DynamoDB conditional writes:

- Application record contains `version` (integer, starts at 1).
- Client/UI reads application and submits action; backend uses current record version.
- Update condition (conceptual):
  - `attribute_exists(PK) AND attribute_exists(SK) AND version = :expectedVersion AND #status = :expectedCurrentStatus`
- Update expression (conceptual):
  - `SET #status = :nextStatus, statusUpdatedAt = :now, statusUpdatedByUserId = :actorId, version = version + 1, updatedAt = :now, GSI2PK = :nextStatusPk, GSI2SK = :nextStatusSk`
- If condition fails:
  - another actor changed the application first (or stale client), so API returns `409 CONFLICT`.
  - response instructs client to reload latest application state; no partial transition is applied.

This prevents double-shortlist / shortlist-vs-reject / stale overwrite races.

## Idempotency and side effects

- Status-transition APIs that may be retried must accept `Idempotency-Key`.
- Same key + same actor + same operation + same payload returns the original logical result.
- Same key + different payload returns `409 CONFLICT`.
- Audit/notification side effects must not create duplicates on safe retries (use idempotency record / deterministic event IDs).

## Audit / notification / real-time requirements

On every successful transition:
- Append `AuditEvent` (`APPLICATION_STATUS_CHANGED`) with `before.status` and `after.status`.
- Create in-app notification for the student (and other recipients as defined by task).
- Emit WebSocket event for affected user(s) (no-refresh UI update).

## Implementation artifact

Shared code (Task 1.3): `packages/contracts/src/status.ts`
- `ApplicationStatus` enum
- `ALLOWED_APPLICATION_TRANSITIONS`
- `validateApplicationStatusTransition(from, to)` (pure)
- `canTransitionApplicationStatus(from, to)` (pure)
