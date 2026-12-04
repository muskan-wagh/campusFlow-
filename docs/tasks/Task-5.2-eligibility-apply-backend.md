# Task 5.2 — Eligibility & apply backend (critical)

**Phase:** 4 — Student discovery & applications  
**Depends on:** Tasks 3.1, 4.2, 5.1  
**Blocks:** Tasks 5.3, 5.4, 12.3

## Goal / business purpose
Allow eligible students to apply once per drive. Backend must enforce all business rules.

## User experience impact
- Student gets clear apply result: applied, already applied, ineligible, drive closed.
- No duplicate applications.

## Prerequisites / setup
- Student profile and drives exist.
- Idempotency middleware ready.

## Step-by-step implementation
1. **Eligibility evaluator** (backend)
   - Check drive published and not closed/expired.
   - Check branch allowed.
   - Check min CGPA.
   - Check graduation year.
   - Check profile completeness required fields.
2. **Eligibility endpoint**
   - `POST /v1/drives/{id}/eligibility-check` returns eligible boolean + reasons.
3. **Apply endpoint**
   - `POST /v1/drives/{id}/applications` (STUDENT only).
   - Require `Idempotency-Key`.
   - Validate eligibility server-side.
   - Prevent duplicates with conditional write (`PK=DRIVE#id SK=STUDENT#studentId` uniqueness marker).
   - Create Application with status `APPLIED`.
   - Create AuditEvent and Notification.
4. **Error handling**
   - 409 for duplicate/already applied.
   - 400/422 for ineligible with reasons.
   - 403 for wrong role.

## DB design / access patterns
- Application item: `PK=DRIVE#<driveId> SK=APP#<appId>`
- Student index: `GSI1PK=USER#<studentId> GSI1SK=APP#<createdAt>#<appId>`
- Uniqueness marker: `PK=DRIVE#<driveId> SK=STUDENT#<studentId>` condition attribute_not_exists.
- IdempotencyRecord for operation `APPLY_DRIVE`.

## AWS services / configuration
- DynamoDB conditional writes/transactions.
- Lambda/API Gateway.

## API endpoints
- `POST /v1/drives/{id}/eligibility-check`
- `POST /v1/drives/{id}/applications`
- `GET /v1/students/me/applications` (Task 5.3 can expose)

## Web implementation
- Apply button disabled/with reason when ineligible.
- Show success/conflict messages.

## Mobile implementation
- Same flow; offline queue uses same endpoint + idempotency key (Task 12).

## Tests
- Unit: eligibility matrix.
- Integration: eligible apply succeeds.
- Integration: duplicate apply returns 409.
- Integration: ineligible apply rejected.
- Integration: closed drive rejected.
- Integration: wrong role rejected.
- Integration: idempotent retry returns same result.

## Security / RBAC checks
- STUDENT only.
- Ownership from token; ignore studentId in body.
- Backend computes eligibility; never trust client.

## Observability
- Audit `APPLICATION_CREATED`.
- Metrics/logs for apply conflicts.

## Documentation / task log updates
- Document eligibility rules and error codes.

## Acceptance criteria
- Eligible student can apply once.
- Duplicate/ineligible/closed cases blocked.

## Manual verification checklist
- [ ] Apply succeeds.
- [ ] Second apply blocked.
- [ ] Ineligible student blocked with reason.

## Suggested git commit
```bash
git add .
git commit -m "feat: enforce eligibility and duplicate-safe drive applications"
```
