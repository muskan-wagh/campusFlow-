# CampusFlow Architecture (Task 1.1 Baseline)

## Product summary

CampusFlow is a Campus Placement Management SaaS for Students, TPOs, and Recruiters.

- **frontend-web**: Next.js (App Router) web app for all roles.
- **frontend-mobile**: React Native Expo app (same backend), student-first.
- **backend**: Shared AWS Lambda API codebase (Task 1.1 skeleton only).
- **infra/sam**: AWS SAM IaC (placeholder in Task 1.1).
- **packages/contracts**: Shared TypeScript contracts for web/mobile/backend.

## Target system (planned)

```text
Next.js Web  +  Expo Mobile
          \      /
           \    /
         API Gateway (REST + WebSocket)
                 |
              Lambda
      -----------------------------
      |       |        |         |
   Cognito DynamoDB    S3       SES
                          \
                        Razorpay (test mode)
```

## Task 1.1 boundaries

Implemented now:
- Monorepo structure and workspace tooling.
- Minimal web/mobile/backend/contracts skeletons.
- Docs skeleton.

Not implemented now (future tasks):
- Cognito email OTP auth
- DynamoDB single-table data model
- S3 file upload/download
- SES notifications
- WebSocket real-time updates
- Razorpay payments
- Business APIs and UI workflows

## Module boundaries

- `frontend-web/`: UI, routing, role-based screens, API client calls.
- `frontend-mobile/`: native UI, offline SQLite/sync (later), API client calls.
- `backend/`: handlers, domain logic, validation, RBAC, DB access.
- `packages/contracts/`: request/response types and shared enums.
- `infra/sam/`: AWS resources and deployment config.
- `tests/`: cross-package integration/E2E tests.
