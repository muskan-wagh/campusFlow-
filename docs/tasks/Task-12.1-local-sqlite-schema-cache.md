# Task 12.1 — Local SQLite schema & cache layer

**Phase:** 10 — Mobile offline sync  
**Depends on:** Tasks 3.4, 5.4  
**Blocks:** Tasks 12.2-12.4

## Goal / business purpose
Provide local persistence for offline-first student mobile experience.

## User experience impact
- Previously viewed drives/applications remain available offline.

## Prerequisites / setup
- Expo app working.
- Install `expo-sqlite`.

## Step-by-step implementation
1. Create SQLite DB and migrations.
2. Tables:
   - `cached_drives`
   - `cached_applications`
   - `cached_profile`
   - `cached_notifications`
   - `pending_operations` (idempotencyKey, type, payload, status, createdAt, retryCount, lastError)
   - `sync_meta`
3. Build repository functions (upsert/list/get/delete).
4. Version migrations.

## DB design / access patterns
- Local read by userId and entity id.
- Pending ops ordered by createdAt.

## AWS services / configuration
- None.

## API endpoints
- None.

## Web implementation
- None.

## Mobile implementation
- SQLite module/service.

## Tests
- Unit: migration and repository functions.

## Security / RBAC checks
- Store only necessary data; no secrets.
- Clear local cache on logout (or scope by user).

## Observability
- Dev logs for sync/cache errors.

## Documentation / task log updates
- Local schema doc.

## Acceptance criteria
- SQLite initializes and stores cached data.

## Manual verification checklist
- [ ] App creates DB without errors.

## Suggested git commit
```bash
git add .
git commit -m "feat(mobile): add sqlite cache and pending operations schema"
```
