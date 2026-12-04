# Task 7.3 — Web interview/offer UI

**Phase:** 6 — Interviews & offers  
**Depends on:** Tasks 7.1, 7.2  
**Blocks:** Task 13.4

## Goal / business purpose
Web UI for interview scheduling and offer management.

## User experience impact
- Recruiter schedules interviews/issues offers; student views them clearly.

## Prerequisites / setup
- APIs ready.

## Step-by-step implementation
1. Recruiter: schedule interview modal/form, round result update, issue offer flow.
2. Student: interviews page, offers page, application timeline shows events.
3. TPO: visibility in application monitoring.
4. Status badges and timestamps.

## DB design / access patterns
- Via APIs.

## AWS services / configuration
- S3 presigned upload/download.

## API endpoints
- Interview and offer endpoints.

## Web implementation
- Next.js pages/components.

## Mobile implementation
- None.

## Tests
- E2E smoke: schedule interview, issue offer.

## Security / RBAC checks
- Role-based UI + backend enforcement.

## Observability
- Error states.

## Documentation / task log updates
- Demo steps.

## Acceptance criteria
- Web flow supports interview and offer lifecycle.

## Manual verification checklist
- [ ] Schedule interview.
- [ ] Issue offer.
- [ ] Student sees both.

## Suggested git commit
```bash
git add .
git commit -m "feat(web): add interview and offer management ui"
```
