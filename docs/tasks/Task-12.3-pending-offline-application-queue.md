# Task 12.3 — Pending offline application queue

**Phase:** 10 — Mobile offline sync  
**Depends on:** Tasks 5.2, 12.1  
**Blocks:** Task 12.4

## Goal / business purpose
Allow students to create apply intent offline and sync later safely.

## User experience impact
- Student can submit application while offline.
- App clearly marks it as "Pending sync" (not successful server submission).

## Prerequisites / setup
- Apply API supports idempotency key.

## Step-by-step implementation
1. When offline apply is attempted:
   - validate locally using cached profile/drive data (best effort)
   - create pending operation with UUID idempotency key
   - store payload `{driveId, studentId, createdAt}`
   - mark UI as `PENDING_SYNC`
2. Prevent duplicate pending apply for same drive.
3. Show pending operations screen/section.
4. Do not create fake server Application record.

## DB design / access patterns
- `pending_operations` table.
- Unique local constraint on user+drive+type pending.

## AWS services / configuration
- None.

## API endpoints
- Later sync calls `POST /v1/drives/{id}/applications` with Idempotency-Key.

## Web implementation
- None.

## Mobile implementation
- Queue service and UI state.

## Tests
- Manual: offline apply creates pending item.
- Unit: duplicate pending prevention.

## Security / RBAC checks
- Local validation is convenience only; backend revalidates.

## Observability
- Show pending count.

## Documentation / task log updates
- Offline apply behavior.

## Acceptance criteria
- Offline apply saved locally as pending.
- No false success shown.

## Manual verification checklist
- [ ] Airplane mode apply shows Pending sync.
- [ ] No server record before sync.

## Suggested git commit
```bash
git add .
git commit -m "feat(mobile): queue offline applications for later sync"
```
