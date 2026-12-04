# Task 4.4 — Mobile drive visibility & role-aware shell

**Phase:** 3 — Placement drives, companies, recruiter assignment  
**Depends on:** Task 4.2  
**Blocks:** Task 5.4

## Goal / business purpose
Make published drives visible on mobile and ensure role-aware navigation is honest.

## User experience impact
- Student can browse drives on mobile.
- Unimplemented recruiter/TPO mobile admin actions are not falsely shown.

## Prerequisites / setup
- Drive list/detail APIs.

## Step-by-step implementation
1. Student mobile screens: Drives list, Drive detail.
2. Fetch published drives from API.
3. Show key info: company, role, package, deadline, eligibility summary.
4. Role-aware shell:
   - Student: full student tabs.
   - Recruiter/TPO: limited implemented screens or explicit web-only message.
5. Pull-to-refresh and loading/empty states.

## DB design / access patterns
- Read via API; cache in Task 12.

## AWS services / configuration
- API Gateway.

## API endpoints
- `GET /v1/drives`
- `GET /v1/drives/{id}`

## Web implementation
- None.

## Mobile implementation
- Native list/detail components.
- Deep link-ready route structure (optional).

## Tests
- Manual: published drive appears.
- Unit: drive card mapping.

## Security / RBAC checks
- Only published drives for students.

## Observability
- Client error state.

## Documentation / task log updates
- Document mobile scope (student-first).

## Acceptance criteria
- Student sees published drives on mobile.
- No fake admin actions.

## Manual verification checklist
- [ ] Publish drive on web, see on mobile.
- [ ] Draft drive not visible to student.

## Suggested git commit
```bash
git add .
git commit -m "feat(mobile): add student drive discovery screens"
```
