# Task 13.2 — Security & observability pass

**Phase:** 11 — Hardening, testing, deployment, demo  
**Depends on:** All feature tasks  
**Blocks:** Task 13.4

## Goal / business purpose
Harden the system for safe demo and interview defense.

## User experience impact
- Fewer leaks/errors; clearer operational behavior.

## Prerequisites / setup
- All features implemented.

## Step-by-step implementation
1. IAM least-privilege review.
2. S3 bucket policy/CORS/presign expiry review.
3. Auth/RBAC audit of all endpoints.
4. Input validation coverage review.
5. CloudWatch alarms/dashboard: API 5xx, Lambda errors, DLQ/failures.
6. Secrets review: no keys in code/git.
7. Rate limiting/throttling where supported.

## DB design / access patterns
- Verify no sensitive public reads.

## AWS services / configuration
- IAM, S3, CloudWatch, API Gateway, Secrets Manager/SSM.

## API endpoints
- All.

## Web implementation
- Error handling/security headers basics.

## Mobile implementation
- Secure storage and cache cleanup.

## Tests
- Security regression tests.

## Security / RBAC checks
- Full checklist.

## Observability
- Dashboards/alarms/log retention.

## Documentation / task log updates
- Security checklist.

## Acceptance criteria
- No critical security gaps in demo scope.

## Manual verification checklist
- [ ] Unauthorized access denied.
- [ ] Private files protected.
- [ ] Logs visible.

## Suggested git commit
```bash
git add .
git commit -m "chore: security and observability hardening"
```
