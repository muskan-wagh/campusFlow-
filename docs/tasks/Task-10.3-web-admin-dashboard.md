# Task 10.3 — Web admin dashboard

**Phase:** 8 — TPO analytics, audit, admin operations  
**Depends on:** Tasks 10.1, 10.2  
**Blocks:** Task 13.4

## Goal / business purpose
Give TPO a single operational dashboard.

## User experience impact
- TPO monitors placement activity and system actions.

## Prerequisites / setup
- Analytics/audit APIs ready.

## Step-by-step implementation
1. Dashboard overview cards (totals).
2. Charts: applications by day, applications by status.
3. Tables: recent drives, recent applications, audit events.
4. Filters and date range.
5. Links to drives/students/recruiters/applications management.

## DB design / access patterns
- Via APIs.

## AWS services / configuration
- None.

## API endpoints
- Analytics + audit + list endpoints.

## Web implementation
- Next.js TPO dashboard route.

## Mobile implementation
- Not required.

## Tests
- Component/smoke tests.
- Manual visual check.

## Security / RBAC checks
- TPO only.

## Observability
- Display data freshness timestamps.

## Documentation / task log updates
- Dashboard screenshot notes.

## Acceptance criteria
- TPO dashboard shows required metrics.

## Manual verification checklist
- [ ] Metrics load.
- [ ] Charts render.
- [ ] Audit log visible.

## Suggested git commit
```bash
git add .
git commit -m "feat(web): add tpo analytics and audit dashboard"
```
