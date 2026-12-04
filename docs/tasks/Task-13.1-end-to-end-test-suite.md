# Task 13.1 — End-to-end test suite

**Phase:** 11 — Hardening, testing, deployment, demo  
**Depends on:** All feature tasks  
**Blocks:** Task 13.4

## Goal / business purpose
Prove the product works as an integrated system.

## User experience impact
- Reduces regressions in critical flows.

## Prerequisites / setup
- Test env deployed.

## Step-by-step implementation
1. Backend integration tests: auth/RBAC, eligibility, apply duplicate, status transitions, file access, payments, idempotency.
2. Web E2E smoke (Playwright/Cypress): TPO create drive -> student apply -> recruiter shortlist -> realtime update.
3. Mobile E2E/manual checklist: login, browse, apply, offline queue, sync.
4. Seed **1,000+ realistic records** (students/drives/applications as applicable) and verify CRUD, pagination, searching, and filtering.
5. Run performance measurements: mobile/desktop load <2s for key screens; Lighthouse >85; capture actual evidence.
6. Add CI command(s).

## DB design / access patterns
- Test data seeded/cleaned.

## AWS services / configuration
- Dev/test stack.

## API endpoints
- Critical endpoints covered.

## Web implementation
- E2E tests.

## Mobile implementation
- Manual/E2E checklist.

## Tests
- This is the test task.

## Security / RBAC checks
- Include forbidden/ownership tests.

## Observability
- Capture logs for failures.

## Documentation / task log updates
- Test report.

## Acceptance criteria
- Critical flows pass.
- 1,000+ record pagination/search/filter/CRUD verified.
- Performance evidence recorded (load <2s, Lighthouse >85).

## Manual verification checklist
- [ ] Web E2E passes.
- [ ] Mobile offline scenario passes.
- [ ] 1,000+ records seeded; pagination/search/filter verified.
- [ ] Lighthouse/load measurements recorded.

## Suggested git commit
```bash
git add .
git commit -m "test: add end-to-end coverage for critical campusflow flows"
```
