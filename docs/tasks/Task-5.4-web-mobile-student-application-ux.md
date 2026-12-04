# Task 5.4 — Web & mobile student application UX

**Phase:** 4 — Student discovery & applications  
**Depends on:** Tasks 5.1-5.3, 4.3, 4.4  
**Blocks:** Task 13.4 demo

## Goal / business purpose
Complete the student discovery-to-apply journey on web and mobile.

## User experience impact
- Student browses drives, checks eligibility, applies, and tracks status.

## Prerequisites / setup
- APIs ready.

## Step-by-step implementation
1. **Web**
   - Drives list/detail pages.
   - Eligibility check UI with reasons.
   - Apply button with confirmation and loading.
   - My Applications page with status timeline.
2. **Mobile**
   - Drives list/detail screens.
   - Apply flow.
   - Applications list/detail screens.
   - Local pending marker when offline (hook for Task 12).
3. **States**
   - Empty, loading, error, already applied, ineligible, closed.

## DB design / access patterns
- Via APIs.

## AWS services / configuration
- None new.

## API endpoints
- `GET /v1/drives`, `GET /v1/drives/{id}`
- `POST /v1/drives/{id}/eligibility-check`
- `POST /v1/drives/{id}/applications`
- `GET /v1/students/me/applications`

## Web implementation
- Next.js student routes.

## Mobile implementation
- Expo screens; cache reads later.

## Tests
- E2E web smoke: browse -> apply -> see application.
- Manual mobile: same flow.

## Security / RBAC checks
- Student-only apply action.

## Observability
- Track client errors.

## Documentation / task log updates
- Demo steps.

## Acceptance criteria
- Student can apply from web and mobile.
- Application appears in tracking views.

## Manual verification checklist
- [ ] Web apply works.
- [ ] Mobile apply works.
- [ ] Duplicate apply shows friendly conflict.

## Suggested git commit
```bash
git add .
git commit -m "feat: add student drive application flows for web and mobile"
```
