# CampusFlow

CampusFlow is a Campus Placement Management SaaS built for the Cybernetics
Software Pvt. Ltd. assessment (Problem A: Campus Placement Tracker SaaS).

## Roles

- **Student**: profile + resume, discover drives, apply (online or queued
  offline), track applications, interviews, offers and workshop payments.
- **TPO (Training & Placement Officer)**: companies, recruiters, drives,
  analytics, audit log, payments/refunds and user administration.
- **Recruiter**: review applicants for assigned drives, schedule interviews and
  issue offers.

## Tech stack

- **Frontend Web:** Next.js 16 (App Router) + TypeScript (`frontend-web/`)
- **Frontend Mobile:** React Native + Expo (`frontend-mobile/`)
- **Backend:** AWS Lambda API in TypeScript (`backend/`)
- **Infra:** AWS SAM (`infra/sam/`)
- **Contracts:** Shared TypeScript contracts (`packages/contracts/`)
- **AWS target:** Cognito (email OTP), API Gateway (HTTP + WebSocket), Lambda,
  DynamoDB, S3, SES (disabled), CloudWatch - all in `ap-southeast-2` (Sydney)
- **Payments:** Razorpay test mode only

## Repository structure

```text
CampusFlow/
├── frontend-web/       # Next.js App Router dashboards
├── frontend-mobile/    # React Native Expo app (role shell + offline sync)
├── backend/            # Lambda handlers, services, repositories, tests
├── infra/sam/          # AWS SAM template, params and config
├── packages/contracts/ # Shared TypeScript API contracts
├── docs/               # API, security, deployment, tasks, reports
└── tests/              # Workspace-level test placeholders
```

## Quick start

```bash
pnpm install
pnpm dev:backend   # local API on http://localhost:4000/v1 (no AWS needed)
pnpm dev:web       # Next.js on http://localhost:3000
pnpm dev:mobile    # Expo dev server
```

Local backend uses an in-memory store and `local-*` dev tokens
(`local-student`, `local-tpo`, `local-recruiter`) unless AWS env vars are set.
If Cognito email is not arriving, use the dev-only **Local OTP (no email)**
card on `/login` (`NEXT_PUBLIC_LOCAL_OTP_ENABLED=true`); the code is displayed
on screen and in the backend terminal. See `docs/run-local.md` for details.

## Verification

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

Current results (2026-12-06):

| Package | Tests | Notes |
|---|---|---|
| `packages/contracts` | 15 | status machine + key builders |
| `backend` | 133 | handlers, services, auth, local OTP, payments, S3 presign, SES email |
| `frontend-web` | 38 | Cognito/local OTP auth, profile, roles, application actions |
| `frontend-mobile` | 29 | OTP helpers, profile/offline utilities, role tabs |

Total: **215** automated tests. Backend line coverage is measured with
`pnpm --filter backend test:coverage`.

SAM checks (no AWS changes): `sam validate --lint -t infra/sam/template.yaml`
and `sam build -t infra/sam/template.yaml` both pass. Local API integration:
65/65 HTTP checks pass (`scripts/integration-local.sh`).

The deployment targets `ap-southeast-2` (Sydney) for Lambda, API Gateway,
DynamoDB, Cognito and S3. The existing DynamoDB table is referenced through
`TableName`/`TableArn` parameters and is never created or imported by the stack.

## Documentation

- `docs/architecture.md` - system overview
- `docs/api-conventions.md` - API conventions + full endpoint reference
- `docs/security-rbac.md`, `docs/security-review.md` - security model and review
- `docs/deployment.md` - SAM deployment plan, blockers and manual checklist
- `docs/postman/` - Postman collection + local environment
- `docs/demo-walkthrough.md` - end-to-end demo script
- `docs/acceptance-report.md` - final assessment status
- `docs/task-log.md` - per-task implementation log

## Zero-cost notes

- Razorpay stays in test mode; no real transactions or merchant KYC.
- Email is log-only unless an approved free SES identity exists.
- No NAT Gateway, EC2, RDS, paid load balancers or paid AI APIs are used.
- AWS resources are never created or modified without explicit approval.

## Demo data for company presentation

```bash
pnpm seed:demo            # or: pnpm --filter backend seed:demo
```

Generates an **idempotent, realistic dataset** (no hardcoded dashboards):
**1,020 applications**, 201 students, 8 companies, 8 drives, 4 recruiters, all
application statuses, interviews, offers, notifications and audit history.
Demo accounts + full walkthrough in `docs/demo-data.md`. In local mode the
server seeds automatically (`SEED_DEMO_DATA=false` to disable).

**Current verification (2026-12-06):** `pnpm typecheck`, `pnpm lint`, `pnpm build`
and `pnpm test` all pass — **222 automated tests** (contracts 15, backend 140,
web 38, mobile 29); backend coverage **87.26% lines / 74.3% branches**; local
integration **65/65**; end-to-end sweep **157/157**; `sam validate` + `sam build`
pass. Full evidence + honest `BLOCKED` items in
`docs/assignment-compliance-matrix.md`.
