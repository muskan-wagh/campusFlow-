# Task 9.1 — In-app notifications

**Phase:** 7 — Notifications & real-time  
**Depends on:** Tasks 5.2, 6.2, 7.1, 7.2  
**Blocks:** Task 9.4

## Goal / business purpose
Keep users informed about placement activity inside the product.

## User experience impact
- Users see drive/application/interview/offer updates in notification center.

## Prerequisites / setup
- Event-producing workflows exist.

## Step-by-step implementation
1. Define notification types: `DRIVE_PUBLISHED`, `APPLICATION_SUBMITTED`, `APPLICATION_SHORTLISTED`, `APPLICATION_REJECTED`, `INTERVIEW_SCHEDULED`, `SELECTION_ANNOUNCED`, `OFFER_ISSUED`.
2. Create notification service/helper used by domain handlers.
3. Endpoints:
   - `GET /v1/notifications`
   - `POST /v1/notifications/{id}/read`
   - `POST /v1/notifications/read-all`
   - `GET /v1/notifications/unread-count`
4. Store read/unread state.

## DB design / access patterns
- `PK=USER#<userId> SK=NOTIF#<createdAt>#<id>`
- Optional GSI for unread.

## AWS services / configuration
- DynamoDB.

## API endpoints
- Notification endpoints above.

## Web implementation
- Notification bell/list.

## Mobile implementation
- Notification screen/badge.

## Tests
- Integration: action creates notification.
- Integration: mark read works.

## Security / RBAC checks
- User can only read own notifications.

## Observability
- Log notification creation failures.

## Documentation / task log updates
- Notification type catalog.

## Acceptance criteria
- Key events produce in-app notifications.

## Manual verification checklist
- [ ] Apply creates notification.
- [ ] Shortlist creates notification.

## Suggested git commit
```bash
git add .
git commit -m "feat: add in-app notifications"
```
