# Task 5.1 — Discovery/query patterns

**Phase:** 4 — Student discovery & applications  
**Depends on:** Task 4.2  
**Blocks:** Task 5.4

## Goal / business purpose
Enable students to find relevant drives quickly and safely.

## User experience impact
- Search/filter drives by branch, deadline/status, job type, location, eligibility.

## Prerequisites / setup
- Published drives exist.

## Step-by-step implementation
1. Implement `GET /v1/drives` query params: `q`, `branch`, `jobType`, `location`, `eligibleOnly`, `status` (admin), cursor/limit.
2. Student default: published + not archived.
3. Backend computes `isEligible` summary for current student (based on profile + criteria) without applying.
4. Add indexes/GSI projections needed for common filters.
5. Pagination and stable sorting (deadline/newest).

## DB design / access patterns
- GSI1: published drives by date.
- Optional denormalized search fields (lowercased title/company) for simple contains; or in-memory filter on limited result set for demo scale.
- Eligibility evaluated at read time using student profile.

## AWS services / configuration
- DynamoDB query + filter; Lambda.

## API endpoints
- `GET /v1/drives`
- `GET /v1/drives/{id}`

## Web implementation
- Search bar, filters, eligible badge.

## Mobile implementation
- Same list/filter UI, simplified.

## Tests
- Integration: student sees only published drives.
- Integration: filters return expected results.
- Unit: eligibility summary evaluator.

## Security / RBAC checks
- Students cannot see draft drives.
- TPO can see all statuses.

## Observability
- Log query latency for list endpoints.

## Documentation / task log updates
- Document supported filters.

## Acceptance criteria
- Students can search/filter published drives.
- Eligibility indicator shown.

## Manual verification checklist
- [ ] Search by company/title works.
- [ ] Ineligible drive marked clearly.

## Suggested git commit
```bash
git add .
git commit -m "feat: add drive discovery filters and eligibility summaries"
```
