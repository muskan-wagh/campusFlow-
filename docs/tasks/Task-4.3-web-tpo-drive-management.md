# Task 4.3 — Web TPO drive management UI

**Phase:** 3 — Placement drives, companies, recruiter assignment  
**Depends on:** Task 4.2  
**Blocks:** Task 13.4 demo

## Goal / business purpose
Provide TPO a usable admin interface to manage placement drives.

## User experience impact
- TPO can create, edit, publish, archive drives and assign recruiters from web dashboard.

## Prerequisites / setup
- Drive APIs complete.

## Step-by-step implementation
1. TPO dashboard shell pages: Drives list, Create drive, Edit drive, Drive detail.
2. Form fields: company, title, description, job type, location, package, eligibility, branches, min CGPA, grad year, deadline.
3. Actions: save draft, publish, archive, assign recruiter.
4. Confirm destructive actions (archive/remove access).
5. Table/list with search/filter.
6. Loading/empty/error states.

## DB design / access patterns
- Via APIs.

## AWS services / configuration
- None new.

## API endpoints
- Company/Recruiter/Drive endpoints from Task 4.2.

## Web implementation
- Next.js TPO routes.
- Reusable table/form components.
- Responsive desktop-first admin layout.

## Mobile implementation
- Not required for TPO admin in v1 (document).

## Tests
- Component tests for form validation.
- E2E smoke: create/publish drive.

## Security / RBAC checks
- TPO-only routes.
- Backend enforces final auth.

## Observability
- Show request errors with requestId when available.

## Documentation / task log updates
- Manual demo steps.

## Acceptance criteria
- TPO can complete drive lifecycle on web.
- Published drive appears in student list.

## Manual verification checklist
- [ ] Create drive draft.
- [ ] Publish drive.
- [ ] Assign recruiter.

## Suggested git commit
```bash
git add .
git commit -m "feat(web): add tpo placement drive management ui"
```
