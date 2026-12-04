# Task 7.1 — Interview rounds domain/API

**Phase:** 6 — Interviews & offers  
**Depends on:** Task 6.2  
**Blocks:** Tasks 7.3, 7.4, 9.1

## Goal / business purpose
Manage interview scheduling and round outcomes.

## User experience impact
- Recruiter schedules interviews; student sees schedule and updates.

## Prerequisites / setup
- Status transitions working.

## Step-by-step implementation
1. Define InterviewRound schema: roundName, mode, scheduledAt, location/link, notes (non-sensitive), status/result.
2. Endpoints:
   - `POST /v1/applications/{id}/interviews` (schedule)
   - `PUT /v1/interviews/{id}` (update/result)
   - `GET /v1/applications/{id}/interviews`
   - `GET /v1/students/me/interviews`
3. On schedule: transition application to `INTERVIEW_SCHEDULED` (if valid), audit, notify.
4. On result: record feedback/result; transition to `SHORTLISTED`/`SELECTED`/`REJECTED` as appropriate.

## DB design / access patterns
- `PK=APP#<appId> SK=ROUND#<roundId>`
- Student interview list via GSI by studentId/date.

## AWS services / configuration
- DynamoDB, Lambda.

## API endpoints
- Interview endpoints above.

## Web implementation
- Recruiter schedule form; student schedule view.

## Mobile implementation
- Student interview list/detail.

## Tests
- Integration: schedule creates round and status update.
- Integration: unauthorized recruiter blocked.
- Unit: round validation.

## Security / RBAC checks
- Recruiter assigned/TPO only for writes.
- Student read own only.

## Observability
- Audit interview scheduled/updated.

## Documentation / task log updates
- API docs.

## Acceptance criteria
- Interview can be scheduled and viewed by student.

## Manual verification checklist
- [ ] Recruiter schedules interview.
- [ ] Student sees it.

## Suggested git commit
```bash
git add .
git commit -m "feat: add interview round scheduling and results"
```
