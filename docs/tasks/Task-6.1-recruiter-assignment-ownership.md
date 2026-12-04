# Task 6.1 — Recruiter assignment/ownership enforcement

**Phase:** 5 — Recruiter applicant management & status machine  
**Depends on:** Tasks 4.2, 5.3  
**Blocks:** Task 6.2

## Goal / business purpose
Ensure recruiters only access drives/applicants assigned to them.

## User experience impact
- Recruiter sees only relevant drives/applicants.
- Prevents data leaks across companies.

## Prerequisites / setup
- Recruiter assignment data exists.

## Step-by-step implementation
1. Add `requireAssignedRecruiter(driveId)` policy helper.
2. Resolve assignment by recruiter userId + driveId.
3. Apply to applicant list, candidate detail, resume download, status updates, interviews, offers.
4. TPO override allowed for institution management (audited).
5. Student access remains own-data only.

## DB design / access patterns
- `PK=DRIVE#<driveId> SK=RECRUITER#<recruiterId>`
- `PK=USER#<recruiterId> SK=DRIVE#<driveId>`

## AWS services / configuration
- DynamoDB Get/Query in middleware/policy layer.

## API endpoints
- Policy applied to existing/future endpoints; add `GET /v1/recruiters/me/drives`.

## Web implementation
- Recruiter dashboard shows assigned drives only.

## Mobile implementation
- Same.

## Tests
- Integration: assigned recruiter allowed.
- Integration: unassigned recruiter gets 403.
- Integration: recruiter cannot access other company applicants.

## Security / RBAC checks
- Deny by default.
- Ownership/assignment checked before returning data.

## Observability
- Log authorization denials with actor/drive/resource IDs.

## Documentation / task log updates
- RBAC matrix updated.

## Acceptance criteria
- No cross-company recruiter access.

## Manual verification checklist
- [ ] Recruiter A cannot open Recruiter B drive applicants.

## Suggested git commit
```bash
git add .
git commit -m "feat: enforce recruiter drive assignment ownership checks"
```
