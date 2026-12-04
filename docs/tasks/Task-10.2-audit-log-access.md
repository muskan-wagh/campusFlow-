# Task 10.2 — Audit log access

**Phase:** 8 — TPO analytics, audit, admin operations  
**Depends on:** Task 6.2 (and all mutating tasks)  
**Blocks:** Task 13.4

## Goal / business purpose
Provide traceability for all important placement actions.

## User experience impact
- TPO can investigate who changed what and when.

## Prerequisites / setup
- Audit events being written.

## Step-by-step implementation
1. Ensure audit writes exist for: drive CRUD/publish, recruiter assignment, application create/status change, interview schedule/result, offer issue, file access metadata where appropriate, payment/refund, admin actions.
2. Endpoint: `GET /v1/admin/audit-events?entityType=&entityId=&from=&to=&cursor=`
3. Add filters and pagination.
4. Web audit log page with detail view (before/after JSON).

## DB design / access patterns
- `PK=AUDIT#<entityType>#<entityId> SK=TIME#<iso>#<id>`
- `GSI2` for time-based admin listing.

## AWS services / configuration
- DynamoDB.

## API endpoints
- `GET /v1/admin/audit-events` (TPO only)

## Web implementation
- Audit table and detail panel.

## Mobile implementation
- Not required.

## Tests
- Integration: status change produces audit entry.
- Integration: student cannot access audit endpoint.

## Security / RBAC checks
- TPO only.
- Audit records immutable (no update/delete API).

## Observability
- Audit is primary trace; also CloudWatch logs.

## Documentation / task log updates
- Audit event catalog.

## Acceptance criteria
- Important actions visible in audit log.

## Manual verification checklist
- [ ] Shortlist creates audit record.
- [ ] Offer issue creates audit record.

## Suggested git commit
```bash
git add .
git commit -m "feat: add audit log storage and admin access"
```
