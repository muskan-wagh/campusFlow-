# Task 6.3 — Web recruiter/TPO applicant management UI

**Phase:** 5 — Recruiter applicant management & status machine  
**Depends on:** Tasks 6.2, 3.2  
**Blocks:** Task 13.4 demo

## Goal / business purpose
Give recruiters and TPO tools to manage applicants efficiently.

## User experience impact
- Recruiter can review applicants, open profiles/resumes, shortlist/reject.

## Prerequisites / setup
- Applicant/status APIs ready.

## Step-by-step implementation
1. Recruiter dashboard: assigned drives, stats.
2. Drive applicants page: table, filters (status, branch, CGPA, skills), search.
3. Candidate detail drawer/page: profile, resume link, application timeline.
4. Actions: shortlist, reject (reason), move to review.
5. TPO views: all drives/applications monitoring.

## DB design / access patterns
- Via APIs.

## AWS services / configuration
- S3 presigned resume downloads.

## API endpoints
- `GET /v1/recruiters/me/drives`
- `GET /v1/drives/{id}/applications`
- `GET /v1/applications/{id}`
- status action endpoints

## Web implementation
- Next.js recruiter/TPO routes.
- Tables with clear status badges.

## Mobile implementation
- Optional scoped subset (Task 6.4).

## Tests
- E2E smoke: recruiter shortlists applicant.
- Component tests for action dialogs.

## Security / RBAC checks
- Role/assignment enforced by backend.

## Observability
- UI shows actionable errors.

## Documentation / task log updates
- Demo script update.

## Acceptance criteria
- Recruiter can manage assigned applicants end-to-end.

## Manual verification checklist
- [ ] Open applicant profile.
- [ ] Download resume (authorized).
- [ ] Shortlist/reject updates status.

## Suggested git commit
```bash
git add .
git commit -m "feat(web): add recruiter and tpo applicant management ui"
```
