# CampusFlow Architecture (Task 1.1 Baseline)

> **Updated 2026-12-18:** CampusFlow is now production-AWS-only. Local `local-*` tokens, the on-screen Local OTP and the in-memory backend were removed. The `campusflow-dev` stack now declares DynamoDB, Cognito, S3 and SES (existing resources were imported, preserving data and users). Content below marked *historical* describes the former local/demo build.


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
         API Gateway (HTTP API + WebSocket API)
                 |
              Lambda
      -----------------------------
      |       |        |         |
   Cognito DynamoDB    S3       SES
                          \
                        Razorpay (test mode)
```

## Task 1.4 baseline (prepared, not deployed)

- **API style:** Amazon API Gateway HTTP API (v2) selected for baseline REST endpoints (lower latency/cost; WebSocket API will be added separately for realtime).
- **Health endpoint:** `GET /v1/health` backed by Lambda (`backend/src/handlers/health.ts`).
- **Observability:** structured JSON logs with request correlation (`x-request-id` / API Gateway requestId), CloudWatch log group retention, baseline alarms (Lambda errors/throttles, API 5xx).
- **IaC:** `infra/sam/template.yaml` defines baseline resources. DynamoDB table resource is import-ready for the existing manual `CampusFlow-dev` table (Retain/no-replace). No deploy/import performed without explicit approval.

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
