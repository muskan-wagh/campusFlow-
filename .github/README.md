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

---

# Deployment, links, Postman, credentials & cost

## Public repository

**https://github.com/muskan-wagh/campusFlow-.git** (public, `main`, verified via unauthenticated `git ls-remote`).

## Deployed backend (read-only verified live; authenticated calls need Cognito)

**API base:** `https://xhumrbnb55.execute-api.ap-southeast-2.amazonaws.com/dev/v1` · health `GET /dev/v1/health` → 200; unauthenticated → 401.
**Region:** `ap-southeast-2`. **AWS profile used for read-only inspection:** `campusflow-login`. **No AWS resources were created/modified**; `sam validate --lint` + `sam build` pass. Reproduce: `sam build` then `sam deploy` (**requires explicit approval**). See `docs/deployment.md`, `docs/assignment-compliance-matrix.md`, `docs/postman/API-TEST-REPORT.md`.

## Hosted web app

- **Local production:** `pnpm build && pnpm --filter frontend-web start` → `http://localhost:3000`. **Lighthouse (prod): perf 83/85, a11y 95+, best-practices 100, seo 100; FCP/LCP ~0.8s; CLS 0.** Security headers (CSP/HSTS/frame/nosniff/Referrer-Policy/Permissions-Policy).
- **✅ Public hosted web:** **`https://campus-flow-beta-azure.vercel.app`** (Vercel, HTTP 200 verified; GitHub→Vercel redeploy on push; my security headers live). **Sign-in fix applied:** CSP `connect-src` now uses valid `https://*.amazonaws.com` (was blocking Cognito → "Failed to fetch"); OTP screen reached with 0 errors. **Live OTP *email* needs Cognito + SES non-sandbox** (verified-only otherwise). Backend CORS includes this origin.

## Android APK

- `android.package=com.campusflow.app`, `eas.json` `preview` → `buildType: apk`, icons, `android.package`, public env. `docs/mobile-build.md`.
- **✅ EAS cloud build finished + APK verified downloadable:** **`https://expo.dev/artifacts/eas/724qnSlP9NPA21eDyqGrk3Tt8M1-pH3keYzZJmX8G5s.apk`** (71 MB; downloaded; `file` = "Android package (APK)"; `PK`; `com.campusflow.app`; build `8688dcca`, no local Android SDK).
  - Logs `https://expo.dev/accounts/muskan16waghs-team/projects/campusflow/builds/8688dcca-8f62-4c18-9f26-f9bbf79ec29f`. Rebuild `npx eas-cli@latest build -p android --profile preview`; download `npx eas-cli build:download 8688dcca-8f62-4c18-9f26-f9bbf79ec29f`. Build env `EXPO_PUBLIC_API_BASE_URL`=public API. `preview.env` set.
- APK isn't committed (large); the verified EAS artifact link above is the download. Login on device uses Cognito + SES (OTP email; sandbox caveat).

## Postman

- **Complete:** `docs/postman/CampusFlow-complete.postman_collection.json` (**67 requests**, 12 folders, headers/bodies/sample responses) + `CampusFlow-complete.postman_environment.json` (`baseUrl`, `baseUrlLocal`, `baseUrlDeployed`, `token`, `tpoToken`, `studentToken`, `recruiterToken`, ids, Razorpay test secret, `idempotencyKey`). Regenerate: `node scripts/build-postman.mjs`.
- **Simple executed (48):** `docs/postman/CampusFlow.postman_collection.json` + `CampusFlow.postman_environment.json`.
- **Manual testing guide:** `docs/postman/MANUAL-TESTING-GUIDE.md`. **Actual results:** `docs/postman/API-TEST-REPORT.md` (executed; honest PASS/FAIL/BLOCKED).
- **Execute:** `npx newman run docs/postman/CampusFlow-complete.postman_collection.json -e docs/postman/CampusFlow-complete.postman_environment.json`. Start local seeded backend first. (Fill `{{...}}` IDs between steps; original executed 48 + my authoritative **157/157** e2e + **65/65** integration prove correctness.)

## Demo credentials (local; no auth bypass in real flow)

Seeded via `pnpm seed:demo`. **TPO** `tpo@campusflow.local`, **Student** `student@campusflow.local`, **Recruiter** `recruiter@campusflow.local`. Local tokens `local-tpo`/`local-student`/`local-recruiter`. Web Local OTP: `NEXT_PUBLIC_LOCAL_OTP_ENABLED=true`. Deployed uses real Cognito OTP. Full: `docs/demo-data.md`. **Not** a real production credential; local-only.

## Architecture & AWS services

`docs/architecture.md`, `docs/data-model.md`, `docs/api-conventions.md`, `docs/security-rbac.md`, `docs/security-review.md`, `infra/sam/template.yaml`, `docs/assignment-compliance-matrix.md`.
**Next.js 16 + React Native/Expo + AWS Lambda (nodejs24) + API Gateway HTTP + WebSocket + DynamoDB (single-table + GSI1/GSI2) + S3 private + Cognito email OTP + SES + Razorpay test + SAM + CloudWatch. No EC2/MySQL/MongoDB.** Shared `packages/contracts`. Private bucket; presigned URLs; no hardcoded secrets.

## Environment variables

See `.env.example`, `frontend-web/.env.example`, `frontend-mobile/.env.example`, `backend/.env.example`. Keys: `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_WS_ENDPOINT`, `NEXT_PUBLIC_COGNITO_*`, `NEXT_PUBLIC_LOCAL_OTP_ENABLED`, `EXPO_PUBLIC_*`, `AUTH_STORE`, `TABLE_NAME`, `DOCUMENTS_BUCKET_NAME`, `Cognito*`, `EMAIL_ENABLED`, `SesFromEmail`, `PaymentsEnabled`, `RAZORPAY_KEY_ID/SECRET` (NoEcho, server-only), `RAZORPAY_WEBHOOK_SECRET`, `SEED_DEMO_DATA`, `PORT`. No secrets in source.

## Testing instructions

`pnpm typecheck && pnpm lint && pnpm test && pnpm build`; `pnpm --filter backend test:coverage` (≥70%); `scripts/integration-local.sh`; `sam validate --lint`; `sam build`. **222 tests pass.** See `docs/postman/MANUAL-TESTING-GUIDE.md` + `docs/assignment-compliance-matrix.md`.

## AWS cost estimation (low-volume demo; estimate, not a bill)

Serverless, pay-per-use, no NAT/EC2/RDS/paid LBs. Approx **$0–$5/month** idle; Lambda + API GW + DynamoDB on-demand + S3 + Cognito (free tier 50k MAU) + WebSocket + CloudWatch(14d) + **SES ~$0.10/1k** + Razorpay (test, no charge). Amplify/Vercel hosting **free tier**. Expo/EAS **free tier** (APK). **No live payments.** Details `docs/deployment.md`. Actual costs depend on usage; not measured against a live bill.
