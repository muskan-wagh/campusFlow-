# Task 9.4 — Web/mobile notification UX

**Phase:** 7 — Notifications & real-time  
**Depends on:** Tasks 9.1, 9.3  
**Blocks:** Task 13.4

## Goal / business purpose
Expose notifications clearly on web and mobile.

## User experience impact
- Users can see unread count, read notifications, and receive live updates.

## Prerequisites / setup
- Notification APIs and WS events ready.

## Step-by-step implementation
1. Web: bell icon, unread badge, notifications page/dropdown, mark read.
2. Mobile: notifications screen, badge, mark read.
3. Real-time: prepend new notification on WS event; refresh unread count.
4. Empty/loading/error states.

## DB design / access patterns
- Via notification APIs.

## AWS services / configuration
- None.

## API endpoints
- `GET /v1/notifications`
- `POST /v1/notifications/{id}/read`
- `POST /v1/notifications/read-all`

## Web implementation
- Next.js components.

## Mobile implementation
- Expo screen.

## Tests
- Component/manual tests.

## Security / RBAC checks
- Own notifications only.

## Observability
- Client error handling.

## Documentation / task log updates
- UI notes.

## Acceptance criteria
- Notifications visible and real-time updates reflected.

## Manual verification checklist
- [ ] Unread badge updates.
- [ ] Mark read works.

## Suggested git commit
```bash
git add .
git commit -m "feat: add notification ui for web and mobile"
```
