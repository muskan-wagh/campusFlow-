# Task 9.3 — WebSocket real-time updates

**Phase:** 7 — Notifications & real-time  
**Depends on:** Tasks 6.2, 9.1  
**Blocks:** Task 13.4

## Goal / business purpose
Push important updates to connected users without refresh.

## User experience impact
- Student sees shortlist/interview/offer updates live.

## Prerequisites / setup
- API Gateway WebSocket support in SAM.

## Step-by-step implementation
1. Add WebSocket API routes: `$connect`, `$disconnect`, optional `$default`.
2. Authenticate connection (token in query/header as supported; document method).
3. Store connection records: userId, connectionId, connectedAt, TTL.
4. On domain events (status change, interview scheduled, offer issued), publish to target user's connections.
5. Remove stale connections on gone exceptions.
6. Client reconnect/backoff strategy.

## DB design / access patterns
- `PK=WS#USER#<userId> SK=CONN#<connectionId>`
- Lookup connections by userId.

## AWS services / configuration
- API Gateway WebSocket API.
- Lambda handlers.
- DynamoDB.
- IAM `execute-api:ManageConnections`.

## API endpoints
- WS routes + event payload schema:
  - `application.status_changed`
  - `interview.scheduled`
  - `offer.issued`

## Web implementation
- WS client hook; update UI state/query cache on event.

## Mobile implementation
- WS client with reconnect; update screens.

## Tests
- Integration: status change emits event to correct user.
- Integration: unauthorized connection rejected.
- Manual: two browsers/devices.

## Security / RBAC checks
- Auth required for connect.
- Events only sent to authorized user connections.

## Observability
- Logs for connect/disconnect/publish failures.

## Documentation / task log updates
- WS event contract doc.

## Acceptance criteria
- Real-time status update visible without refresh.

## Manual verification checklist
- [ ] Recruiter shortlists; student UI updates live.

## Suggested git commit
```bash
git add .
git commit -m "feat: add websocket realtime application updates"
```
