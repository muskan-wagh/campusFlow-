# Task 13.3 — Deployment & runbooks

**Phase:** 11 — Hardening, testing, deployment, demo  
**Depends on:** Task 1.4 and feature tasks  
**Blocks:** Task 13.4

## Goal / business purpose
Make deployment reproducible.

## User experience impact
- Stable demo environment.

## Prerequisites / setup
- AWS credentials, SAM, domain/env decisions.

## Step-by-step implementation
1. Finalize SAM params for dev/demo.
2. Deploy backend stack.
3. Deploy web (Vercel/AWS Amplify/etc., document choice).
4. Build mobile app with EAS/expo build for demo.
5. Create seed script for demo users/drives.
6. Write runbooks: deploy, rollback, reseed, rotate keys.

## DB design / access patterns
- Seed data scripts.

## AWS services / configuration
- SAM stack, Cognito, DynamoDB, S3, SES, WS API.

## API endpoints
- Smoke test after deploy.

## Web implementation
- Production env config.

## Mobile implementation
- Production API/Cognito config.

## Tests
- Post-deploy smoke tests.

## Security / RBAC checks
- Prod secrets in secret stores.

## Observability
- Verify alarms active.

## Documentation / task log updates
- `docs/deployment.md` and runbooks.

## Acceptance criteria
- One-command/documented deploy path exists.

## Manual verification checklist
- [ ] Fresh deploy works.
- [ ] Web/mobile point to same backend.

## Suggested git commit
```bash
git add .
git commit -m "docs: add deployment runbooks and demo environment setup"
```
