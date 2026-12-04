# Task 12.4 — Sync engine & reconciliation

**Phase:** 10 — Mobile offline sync  
**Depends on:** Task 12.3  
**Blocks:** Task 13.4

## Goal / business purpose
Reliably sync pending offline operations when connectivity returns.

## User experience impact
- Pending applications auto-sync and update to real status.

## Prerequisites / setup
- NetInfo connectivity detection.
- Idempotent backend apply endpoint.

## Step-by-step implementation
1. Detect connectivity regain/app foreground.
2. Process pending operations FIFO.
3. For each apply op:
   - call backend with same idempotency key
   - handle success: mark synced, store returned application
   - handle duplicate/already applied: mark synced/resolved
   - handle ineligible/closed: mark failed with reason
   - handle network/server retryable: keep pending with backoff
4. Refresh local caches after sync.
5. Show sync success/failure UI and retry action.

## DB design / access patterns
- Update `pending_operations` status.
- Upsert `cached_applications`.

## AWS services / configuration
- API Gateway/Lambda/DynamoDB idempotency.

## API endpoints
- `POST /v1/drives/{id}/applications` (idempotent)
- optional sync status endpoints if needed.

## Web implementation
- None.

## Mobile implementation
- Sync service, retry/backoff, conflict messaging.

## Tests
- Manual: offline apply -> reconnect -> auto sync.
- Integration: replay same op twice no duplicate.
- Conflict case: drive closed before sync.

## Security / RBAC checks
- Backend revalidates eligibility/ownership/deadline.

## Observability
- Local sync logs + backend idempotency logs.

## Documentation / task log updates
- Sync/conflict rules.

## Acceptance criteria
- Pending offline apply syncs automatically.
- Duplicates/conflicts handled safely.

## Manual verification checklist
- [ ] Reconnect triggers sync.
- [ ] Application becomes real on backend.
- [ ] Duplicate replay safe.

## Suggested git commit
```bash
git add .
git commit -m "feat(mobile): sync offline applications with idempotent reconciliation"
```
