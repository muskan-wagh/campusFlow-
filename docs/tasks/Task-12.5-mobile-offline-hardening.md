# Task 12.5 — Mobile offline hardening

**Phase:** 10 — Mobile offline sync  
**Depends on:** Task 12.4  
**Blocks:** Task 13.4

## Goal / business purpose
Make offline sync robust enough for demo and real use.

## User experience impact
- Fewer stuck states, clearer sync feedback.

## Prerequisites / setup
- Sync engine working.

## Step-by-step implementation
1. Add retry/backoff limits and manual retry.
2. Handle app restart mid-sync.
3. Handle token expiry during sync.
4. Scope cache by user; clear on logout.
5. Add sync status screen (pending/synced/failed).
6. Performance pass for lists.

## DB design / access patterns
- pending ops state transitions.

## AWS services / configuration
- None.

## API endpoints
- Existing.

## Web implementation
- None.

## Mobile implementation
- Sync state machine and UX polish.

## Tests
- Manual edge cases (restart, expired session, duplicate).

## Security / RBAC checks
- No cross-user cache leakage.

## Observability
- Sync diagnostics screen/logs (dev).

## Documentation / task log updates
- Known limitations.

## Acceptance criteria
- Offline flow reliable in demo scenarios.

## Manual verification checklist
- [ ] Restart app keeps pending op.
- [ ] Logout/login does not leak cache.

## Suggested git commit
```bash
git add .
git commit -m "chore(mobile): harden offline sync and cache isolation"
```
