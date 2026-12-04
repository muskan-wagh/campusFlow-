# Task 6.4 — Mobile recruiter scoped views/actions

**Phase:** 5 — Recruiter applicant management & status machine  
**Depends on:** Task 6.2  
**Blocks:** None (optional scope)

## Goal / business purpose
Provide limited recruiter mobile visibility if time allows, without faking unsupported admin features.

## User experience impact
- Recruiter can quickly check assigned drives/applicants on mobile.

## Prerequisites / setup
- Recruiter APIs ready.

## Step-by-step implementation
1. Decide scope (document): read-only recommended for v1 mobile.
2. If read-only: assigned drives list, applicant list, applicant detail.
3. If actions included: shortlist/reject with confirmation and audit-safe API calls.
4. Hide unimplemented features.

## DB design / access patterns
- Via APIs.

## AWS services / configuration
- None.

## API endpoints
- Recruiter read/status endpoints as scoped.

## Web implementation
- None.

## Mobile implementation
- Role-aware recruiter stack.

## Tests
- Manual role-based navigation.
- Integration if actions enabled.

## Security / RBAC checks
- Same backend enforcement.

## Observability
- Standard client errors.

## Documentation / task log updates
- Explicitly document what is web-only vs mobile.

## Acceptance criteria
- No fake recruiter actions on mobile.
- Implemented scope works.

## Manual verification checklist
- [ ] Recruiter sees assigned drives only.
- [ ] No dead buttons.

## Suggested git commit
```bash
git add .
git commit -m "feat(mobile): add scoped recruiter views"
```
