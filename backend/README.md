# CampusFlow Backend

Shared backend package for CampusFlow.

## Task 1.1 scope

- Minimal TypeScript package skeleton.
- Local health endpoint for smoke testing (`GET /v1/health`).
- No AWS Lambda wiring, no DynamoDB, no Cognito, no business APIs yet.

## Commands

```bash
pnpm --filter backend dev
pnpm --filter backend build
pnpm --filter backend test
```
