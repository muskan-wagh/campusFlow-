# Task 7.4 — Mobile interview/offer UI

**Phase:** 6 — Interviews & offers  
**Depends on:** Tasks 7.1, 7.2  
**Blocks:** Task 13.4

## Goal / business purpose
Mobile student access to interview schedule and offers.

## User experience impact
- Student gets interview details and can open offer letter on mobile.

## Prerequisites / setup
- APIs ready.

## Step-by-step implementation
1. Interviews screen (upcoming/past).
2. Offer screen with secure download/open.
3. Application detail shows timeline.
4. Cache for offline viewing (Task 12 integration).

## DB design / access patterns
- Via APIs/local cache.

## AWS services / configuration
- S3 presigned download.

## API endpoints
- `GET /v1/students/me/interviews`
- `GET /v1/students/me/offers`
- `GET /v1/files/{id}/download-url`

## Web implementation
- None.

## Mobile implementation
- Expo screens, file open handling.

## Tests
- Manual: view interview and offer.

## Security / RBAC checks
- Authorized download only.

## Observability
- Client error handling.

## Documentation / task log updates
- Mobile demo notes.

## Acceptance criteria
- Student can view interviews and offers on mobile.

## Manual verification checklist
- [ ] Interview visible.
- [ ] Offer downloads/opens.

## Suggested git commit
```bash
git add .
git commit -m "feat(mobile): add interview and offer screens"
```
