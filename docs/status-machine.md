# Application Status Machine (Draft)

This is the draft status model for CampusFlow placement applications. It will be finalized and enforced in later tasks.

## Statuses

- `APPLIED`
- `UNDER_REVIEW`
- `SHORTLISTED`
- `REJECTED`
- `INTERVIEW_SCHEDULED`
- `SELECTED`
- `OFFERED`
- `DECLINED`

## Allowed transitions (draft)

- `APPLIED -> UNDER_REVIEW`
- `UNDER_REVIEW -> SHORTLISTED | REJECTED`
- `SHORTLISTED -> INTERVIEW_SCHEDULED | REJECTED`
- `INTERVIEW_SCHEDULED -> SHORTLISTED | SELECTED | REJECTED`
- `SELECTED -> OFFERED | DECLINED`
- `OFFERED -> DECLINED`

## Rules (to enforce in backend)

- Validate current status before transition.
- Validate actor role and resource ownership/assignment.
- Reject invalid transitions (conflict/validation error).
- Write audit event for every transition.
- Create notification for relevant transitions.
- Emit real-time WebSocket event for relevant transitions.
- Use idempotency/concurrency controls to prevent race-condition corruption.
