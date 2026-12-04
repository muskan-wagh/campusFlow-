# Task 12.2 — Read caching & offline UX

**Phase:** 10 — Mobile offline sync  
**Depends on:** Task 12.1  
**Blocks:** Task 12.5

## Goal / business purpose
Allow students to view previously loaded data without internet.

## User experience impact
- Drives/applications/profile/notifications available offline.
- Clear offline indicator.

## Prerequisites / setup
- Cache layer ready.

## Step-by-step implementation
1. On successful API fetch, save to SQLite.
2. On app load/fetch failure, read from SQLite fallback.
3. Show banners/states: offline, showing cached data, last synced time.
4. Disable actions that require server when offline except queueable apply.

## DB design / access patterns
- Local cache tables.

## AWS services / configuration
- None.

## API endpoints
- Existing read endpoints.

## Web implementation
- None.

## Mobile implementation
- Network state hook (`@react-native-community/netinfo` or Expo equivalent).
- Cache-first/fallback strategy.

## Tests
- Manual: load online, go airplane mode, reopen/view.

## Security / RBAC checks
- Cache scoped to logged-in user.

## Observability
- Show sync timestamp.

## Documentation / task log updates
- Offline UX notes.

## Acceptance criteria
- Cached drives/applications visible offline.

## Manual verification checklist
- [ ] Airplane mode shows cached drives.
- [ ] Cached applications visible.

## Suggested git commit
```bash
git add .
git commit -m "feat(mobile): cache reads and add offline viewing ux"
```
