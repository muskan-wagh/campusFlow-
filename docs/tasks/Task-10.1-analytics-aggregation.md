# Task 10.1 — Analytics aggregation

**Phase:** 8 — TPO analytics, audit, admin operations  
**Depends on:** Tasks 4.2, 5.2, 6.2, 7.2  
**Blocks:** Task 10.3

## Goal / business purpose
Give TPO visibility into placement performance.

## User experience impact
- TPO sees totals and trends for drives, applications, selections, offers.

## Prerequisites / setup
- Data flowing through core workflows.

## Step-by-step implementation
1. Define metrics:
   - total students, recruiters, active drives, applications
   - shortlisted, selected, offers issued
   - applications by day
   - applications by status
2. Implement endpoints:
   - `GET /v1/admin/analytics/overview`
   - `GET /v1/admin/analytics/applications-daily?from=&to=`
   - `GET /v1/admin/analytics/applications-by-status`
3. Use efficient DynamoDB queries/GSI; add counters/aggregates only if needed.

## DB design / access patterns
- Use status/date GSI for applications.
- Optional aggregate items: `PK=ANALYTICS#GLOBAL SK=DATE#yyyy-mm-dd`.

## AWS services / configuration
- DynamoDB, Lambda.

## API endpoints
- Analytics endpoints above (TPO only).

## Web implementation
- Dashboard charts/cards.

## Mobile implementation
- Optional read-only summary (web-first).

## Tests
- Integration: metrics reflect seeded data.
- Unit: aggregation logic.

## Security / RBAC checks
- TPO only.

## Observability
- Log slow analytics queries.

## Documentation / task log updates
- Metrics definitions.

## Acceptance criteria
- TPO can view required analytics.

## Manual verification checklist
- [ ] Apply changes totals.
- [ ] Status chart updates.

## Suggested git commit
```bash
git add .
git commit -m "feat: add tpo placement analytics endpoints"
```
