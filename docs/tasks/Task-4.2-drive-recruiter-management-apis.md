# Task 4.2 — Drive/recruiter management APIs

**Phase:** 3 — Placement drives, companies, recruiter assignment  
**Depends on:** Task 4.1, Task 2.2  
**Blocks:** Tasks 4.3, 5.1

## Goal / business purpose
Let TPO manage placement drives and assign recruiters. This is the admin core workflow.

## User experience impact
- TPO can create/publish drives; students later see them; recruiters see assigned drives.

## Prerequisites / setup
- TPO role bootstrap working.

## Step-by-step implementation
1. **Company APIs** (TPO)
   - `POST /v1/companies`
   - `GET /v1/companies`
   - `GET /v1/companies/{id}`
2. **Recruiter management** (TPO)
   - `POST /v1/recruiters` (invite/register flow as designed; may create recruiter profile record and role assignment process)
   - `GET /v1/recruiters`
   - `PATCH /v1/recruiters/{id}` (activate/deactivate)
3. **Drive APIs**
   - `POST /v1/drives` (TPO, draft)
   - `PUT /v1/drives/{id}` (TPO)
   - `POST /v1/drives/{id}/publish` (TPO)
   - `POST /v1/drives/{id}/archive` (TPO)
   - `POST /v1/drives/{id}/assign-recruiter` (TPO)
   - `GET /v1/drives` (role-filtered)
   - `GET /v1/drives/{id}`
4. **Business rules**
   - Only published drives visible to students.
   - Closed/expired drives cannot accept applications (enforced later in apply).
   - Audit all mutations.

## DB design / access patterns
- Company/Drive/Assignment items as Task 4.1.
- Query published drives by `GSI1PK=DRIVE_STATUS#PUBLISHED`.
- Query recruiter drives by `PK=USER#<recruiterId> SK begins_with DRIVE#`.

## AWS services / configuration
- Lambda, API Gateway, DynamoDB.
- Cognito admin actions only if recruiter invite requires group assignment (secure backend only).

## API endpoints
See step 1-3.

## Web implementation
- TPO drive management screens consume these APIs.

## Mobile implementation
- Student drive list consumes `GET /v1/drives`.

## Tests
- Integration: TPO creates/publishes drive.
- Integration: student cannot create/publish drive.
- Integration: recruiter sees only assigned drives.
- Unit: validation.

## Security / RBAC checks
- TPO-only mutations.
- Recruiter list filtered by assignment.
- No role escalation in recruiter creation.

## Observability
- Audit events for create/edit/publish/archive/assign.

## Documentation / task log updates
- API docs and examples.

## Acceptance criteria
- TPO can create and publish drive.
- Published drive visible to students.
- Recruiter assignment stored and enforced.

## Manual verification checklist
- [ ] TPO creates draft drive.
- [ ] Publish makes it visible.
- [ ] Student cannot call publish endpoint.

## Suggested git commit
```bash
git add .
git commit -m "feat: add tpo drive and recruiter management apis"
```
