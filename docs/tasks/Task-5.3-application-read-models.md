# Task 5.3 — Application read models

**Phase:** 4 — Student discovery & applications  
**Depends on:** Task 5.2  
**Blocks:** Tasks 6.3, 9.1

## Goal / business purpose
Provide application visibility for students, recruiters, and TPO.

## User experience impact
- Student tracks applications and statuses.
- Recruiter/TPO can view applicants by drive.

## Prerequisites / setup
- Applications exist.

## Step-by-step implementation
1. `GET /v1/students/me/applications` — student own list.
2. `GET /v1/applications/{id}` — detail with ownership/assignment/TPO checks.
3. `GET /v1/drives/{id}/applications` — recruiter assigned or TPO.
4. Include timeline/status history summary.
5. Add filters: status, branch, CGPA range, search (where supported).

## DB design / access patterns
- Student apps via GSI1PK=`USER#<studentId>`.
- Drive apps via `PK=DRIVE#<driveId> SK begins_with APP#`.
- Detail by app id (store lookup item if needed).

## AWS services / configuration
- DynamoDB queries.

## API endpoints
- `GET /v1/students/me/applications`
- `GET /v1/applications/{id}`
- `GET /v1/drives/{id}/applications`

## Web implementation
- Student applications table/timeline.
- Recruiter applicants table.

## Mobile implementation
- Student applications list/detail.

## Tests
- Integration: student sees only own apps.
- Integration: recruiter sees assigned drive apps only.
- Integration: TPO sees all.

## Security / RBAC checks
- Strict ownership/assignment enforcement.

## Observability
- Audit read not required; log access denials.

## Documentation / task log updates
- API docs.

## Acceptance criteria
- All roles see correct application scope.

## Manual verification checklist
- [ ] Student sees own apps.
- [ ] Recruiter cannot see unrelated drive apps.

## Suggested git commit
```bash
git add .
git commit -m "feat: add application read models and scoped access"
```
