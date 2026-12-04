# Task 6.2 — Application status transitions (audited)

**Phase:** 5 — Recruiter applicant management & status machine  
**Depends on:** Tasks 1.3, 6.1  
**Blocks:** Tasks 7.1, 7.2, 9.1, 9.3

## Goal / business purpose
Implement the controlled application lifecycle with auditability and notifications.

## User experience impact
- Recruiter can shortlist/reject/move candidates.
- Student sees trustworthy status updates.

## Prerequisites / setup
- Status machine spec finalized.

## Step-by-step implementation
1. Implement transition validator (`canTransition(from,to,role,context)`).
2. Endpoints (explicit actions preferred):
   - `POST /v1/applications/{id}/review`
   - `POST /v1/applications/{id}/shortlist`
   - `POST /v1/applications/{id}/reject` (optional reason)
   - `POST /v1/applications/{id}/select` (or via interview result)
3. For each transition:
   - load application
   - check role + assignment/ownership
   - validate current status
   - conditional update status + version + timestamps
   - append AuditEvent
   - create Notification
   - emit realtime event (Task 9.3 hook)
4. Store status history/timeline entries.

## DB design / access patterns
- Update Application item conditionally.
- Append AuditEvent.
- Optional StatusHistory item: `PK=APP#<id> SK=STATUS#<timestamp>`.

## AWS services / configuration
- DynamoDB TransactWriteItems where appropriate.
- DynamoDB Streams optional for fanout.

## API endpoints
- Status action endpoints above.

## Web implementation
- Recruiter actions with confirmation and reason modal.

## Mobile implementation
- Read-only status timeline for student; recruiter actions only if scoped.

## Tests
- Unit: full transition matrix (allowed/denied).
- Integration: shortlist creates audit+notification.
- Integration: invalid transition returns 409.
- Integration: unauthorized role/assignment denied.

## Security / RBAC checks
- Only authorized recruiter (assigned) or TPO where allowed.
- Students cannot change status.

## Observability
- Audit event for every transition.
- Metric for status transitions/failures.

## Documentation / task log updates
- Update status-machine doc with final implemented rules.

## Acceptance criteria
- Only valid transitions succeed.
- Every success creates audit record.

## Manual verification checklist
- [ ] Shortlist works.
- [ ] Invalid transition blocked.
- [ ] Audit event visible.

## Suggested git commit
```bash
git add .
git commit -m "feat: implement audited application status transitions"
```
