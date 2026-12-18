# CampusFlow

CampusFlow is a Campus Placement Management SaaS built for the Cybernetics
Software Pvt. Ltd. assessment (Problem A: Campus Placement Tracker SaaS).

**Production status (2026-12-18):** the app runs entirely on AWS — Cognito email
OTP, API Gateway, Lambda, DynamoDB, private S3 and SES. There is **no local/demo
auth path**: no `local-*` tokens, no on-screen OTP and no in-memory backend.
All data and identity resources are declared in the SAM stack (the previously
manual resources were imported, so existing records and Cognito users were
preserved). The live `campusflow-dev` stack is `UPDATE_COMPLETE`.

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
- **AWS services:** Cognito (email OTP), API Gateway (HTTP + WebSocket), Lambda,
  DynamoDB, S3, SES, CloudWatch — `ap-southeast-2` (Sydney)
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
└── scripts/            # Postman generator, AWS inspection
```

## Quick start (production AWS)

Configure env vars from the `campusflow-dev` stack outputs (see `.env.example`
and the package-specific `.env.example` files), then:

```bash
pnpm install
pnpm dev:web       # Next.js on http://localhost:3000
pnpm dev:mobile    # Expo dev server
```

Sign in with a real Cognito email OTP. To run the backend locally you call the
deployed API — there is no in-process backend. `pnpm seed:demo` targets DynamoDB
and needs AWS credentials; seeded `@campusflow.local` accounts are data only and
still require a corresponding Cognito user to sign in.

## Verification

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
sam validate --lint -t infra/sam/template.yaml
sam build -t infra/sam/template.yaml
```

Current results (2026-12-18): contracts **15** tests, backend **174**, web **61**,
mobile suite passing; typecheck, lint and production build all pass; SAM
validate/build pass. Historical pre-production numbers (222 tests, 157/157 e2e,
65/65 local integration, 87.26% coverage) came from the now-removed local mode
and are retained only in `docs/postman/API-TEST-REPORT.md` as clearly labelled
history.

Lighthouse (mobile, production build, median of 3 runs via
`pnpm --filter frontend-web lighthouse`): landing **91**, login **95** (target
≥85). Reports are written to `frontend-web/.lighthouse/` (gitignored).

## Deployment & live links

- **Stack:** `campusflow-dev`, `ap-southeast-2`, `UPDATE_COMPLETE` (2026-12-18).
  The stack declares the DynamoDB table, private S3 bucket + bucket policy,
  Cognito pool + web/mobile clients + `STUDENT`/`TPO`/`RECRUITER` groups, the SES
  identity, and (when `EmailEnabled=true`) a scoped `ses:SendEmail` policy.
- **API:** `https://xhumrbnb55.execute-api.ap-southeast-2.amazonaws.com/dev/v1`
  · `GET /dev/v1/health` → `200`; unauthenticated protected routes → `401`.
- **WebSocket:** `wss://srf2w8ekhd.execute-api.ap-southeast-2.amazonaws.com/dev`
- **Web app:** `https://campus-flow-beta-azure.vercel.app` (Vercel, GitHub→Vercel
  redeploy on push).
- **Android APK:** EAS artifact link in `docs/mobile-build.md`.
- **Deploy:** review every change set before execution:
  `sam deploy --config-file infra/sam/samconfig.toml --config-env dev --no-execute-changeset`.
  `CAPABILITY_IAM` and `CAPABILITY_NAMED_IAM` are required (named SES policy).

## Email / OTP

Cognito sends sign-in OTPs with its own default sender (`COGNITO_DEFAULT`), so
email OTP does not require account SES production access. Backend notification
emails use the stack-managed SES identity `muskanwagh1608@gmail.com` (verified)
with `EMAIL_ENABLED=true`; **arbitrary recipients still require SES production
access**, which is currently sandboxed. See `docs/ses-email-setup.md`.

## Postman

The collection is production-only (real Cognito tokens, 65 requests, 11
folders) and self-contained with collection-level variables.

- **Import collection from URL:** `https://raw.githubusercontent.com/muskan-wagh/campusFlow-/main/docs/postman/CampusFlow-complete.postman_collection.json`
- **Import environment from URL:** `https://raw.githubusercontent.com/muskan-wagh/campusFlow-/main/docs/postman/CampusFlow-complete.postman_environment.json`

> Do **not** use a GitHub `/blob/` URL — it returns an HTML viewer page that
> Postman cannot import. Use **Import → From URL** with the `raw.githubusercontent.com`
> links above. Set `studentToken`, `tpoToken` and `recruiterToken` to real Cognito
> access tokens before running.

Regenerate the collection with `node scripts/build-postman.mjs`. Manual guide:
`docs/postman/MANUAL-TESTING-GUIDE.md`.

## Security

Backend-enforced RBAC, ownership and drive-assignment checks; JWT signature /
issuer / client / `token_use` validation; scoped IAM policies; private S3 with
presigned URLs only; conditional writes and idempotency; append-only audit log;
security headers and CSP. See `docs/security-review.md` and
`docs/security-rbac.md`.

## Documentation

- `docs/architecture.md` — system overview
- `docs/api-conventions.md` — API conventions + endpoint reference
- `docs/security-rbac.md`, `docs/security-review.md` — security model
- `docs/deployment.md`, `docs/deployment-checklist.md` — deployment runbooks
- `docs/assignment-compliance-matrix.md` — compliance evidence
- `docs/guides` links — `docs/run-local.md` (running against AWS), `docs/demo-data.md`
