# CampusFlow Live Integration & Deployment Runbook

> **Updated 2026-12-18:** CampusFlow is now production-AWS-only. Local `local-*` tokens, the on-screen Local OTP and the in-memory backend were removed. The `campusflow-dev` stack now declares DynamoDB, Cognito, S3 and SES (existing resources were imported, preserving data and users). Content below marked *historical* describes the former local/demo build.


Date: 2026-12-05
AWS account: `245530645972`, caller `arn:aws:iam::245530645972:user/campusflow-developer`
Regions: everything in `ap-southeast-2` (Sydney). Earlier revisions of this document put DynamoDB/Lambda/API in `ap-south-1`; that is superseded - see the note below.

> **Region note (2026-12-05):** the deployment was consolidated on
> `ap-southeast-2`. The DynamoDB table, Cognito pool and S3 bucket are all in
> Sydney, and the SAM stack targets Sydney. `ap-south-1` is not used (an
> Organizations SCP restricts DynamoDB there). Any `ap-south-1` reference below
> is historical.

This document records what was verified live, what is blocked, and the exact
external action needed. Nothing in AWS was created, modified or deleted.

## Phase 0 - Repository and environment audit

| Check | Result |
|---|---|
| Branch | `main`, remote `origin` = `https://github.com/muskan-wagh/campusFlow-.git` |
| Commits pushed | Yes - `b998eb5..77d98de` pushed during this phase |
| Working tree | Clean except untracked `posthog-warehouse-report.md` (not part of the project) |
| Tests | contracts 15, backend 92 (99 after this phase), web 18, mobile 18 - pass |
| Typecheck / lint / build | All four packages pass |
| Environment files | `backend/.env`, `frontend-web/.env.local`, `frontend-mobile/.env` exist and are gitignored |
| Env values | Correct pool `ap-southeast-2_zw9E6Z13B`, web client `4b8civ9f1e403i2ntprfq73r5v`, mobile client `1ojrtiqjd91e4ge4iv6mj8vf8d`, table `CampusFlow-dev` and Cognito `ap-southeast-2` |
| Secrets in git | None found (only `.env.example` files are tracked) |

## Phase 1 - Local integration verification (completed)

Commands:

```bash
pnpm --filter backend exec tsx src/local.ts   # http://localhost:4000/v1 (in-memory + dev tokens)
pnpm --filter frontend-web dev                # http://localhost:3000
```

The backend local server uses in-memory repositories and accepts
`a real Cognito student token`, `a real Cognito TPO token`, `a real Cognito recruiter token` bearer tokens (it never accepts
those in deployed AWS mode).

The integration script (`scripts/integration-local.sh`, run against a fresh
backend process)
executed 65 HTTP checks across all roles and every workflow, **65 passed,
0 failed**:

- auth: health 200, missing token 401, role from token
- profile: save, validation (CGPA 11 → 400), completion
- resume: presign, type rejection (.exe → 400), real byte upload to the local
  presigned URL, HeadObject completion, download URL, byte-for-byte download
  comparison, other-student 403, unassigned-recruiter 403
- TPO: company create/duplicate 409/RBAC 403/list, recruiter create + link,
  drive create, assign, publish
- student: eligible-only discovery, detail, eligibility check, apply,
  idempotent retry returns the same application, duplicate apply 409
- recruiter: applicant list with filters, review, shortlist, invalid transition
  409, student forbidden 403, other student 403
- interviews/offers: schedule, student list, outcome SELECTED, issue offer,
  student accept, other student 403
- notifications: list, unread count, mark all read
- analytics/audit/users: TPO 200 with correct counts, student 403
- payments: order 503 without Razorpay keys, payment list still 200,
  applications unaffected

Web frontend: `/`, `/login`, `/dashboard/student` return HTTP 200 from the dev
server. Authenticated browser flows need a real Cognito session (see Phase 2).

Mobile: typecheck and 18 node tests pass. Running the app on a device/emulator
is not possible in this environment.

## Phase 2 - Cognito integration (BLOCKED by IAM)

Read-only inspection was attempted and denied:

```
aws cognito-idp describe-user-pool --user-pool-id ap-southeast-2_zw9E6Z13B --region ap-southeast-2
→ AccessDeniedException: not authorized to perform cognito-idp:DescribeUserPool
```

Code-side verification (already implemented and tested):
`backend/src/auth/jwt.ts` verifies signatures against the pool JWKS, pins the
issuer, checks `token_use` (access/id), the client id against the web/mobile
clients, requires `sub`, and maps roles only from `cognito:groups`
(`backend/src/auth/rbac.ts`). Unauthorized/expired tokens return 401 (tested).

### What you must do in the AWS Console (ap-southeast-2)

1. Cognito → User pools → `ap-southeast-2_zw9E6Z13B` → **Sign-in experience**:
   confirm passwordless **email OTP** (USER_AUTH / EMAIL_OTP) is enabled.
2. **App clients**: confirm
   - web `4b8civ9f1e403i2ntprfq73r5v` (no client secret),
   - mobile `1ojrtiqjd91e4ge4iv6mj8vf8d` (no client secret),
   - both allow `ALLOW_USER_AUTH` + refresh-token auth, and the web callback/logout URLs include `http://localhost:3000`.
3. **Groups**: confirm `STUDENT`, `TPO`, `RECRUITER` exist and assign your test users.
4. **Authentication → Message delivery**: confirm the OTP email sender and that
   your test addresses can receive codes.
5. Then run: open http://localhost:3000/login, request a code, sign in as each role.

Optional IAM grant to let the agent inspect: attach a read-only policy with
`cognito-idp:DescribeUserPool`, `ListUserPoolClients`, `ListGroups`,
`AdminGetUser` (read-only) to the `campusflow-developer` user.

## Phase 3 - DynamoDB and S3 integration (BLOCKED by IAM)

Denied read-only calls:

- `dynamodb:DescribeTable` on `CampusFlow-dev` (ap-south-1 at the time; the table is in ap-southeast-2)
- `s3:HeadBucket`, `s3:GetBucketPublicAccessBlock`, `s3:GetBucketCORS` on
  `campusflow-dev-documents-muskan` (ap-southeast-2)

Code-side verification: `backend/src/lib/config.ts` keeps `region`
(DynamoDB), `cognitoRegion` and `documentsBucketRegion` independent;
`docs/deployment.md` records the expected table schema; resume access control is
tested (owner/TPO/assigned recruiter only). SAM IAM scopes S3 to
`resumes/*` and `offers/*`.

### What you must do

1. Console → DynamoDB → `CampusFlow-dev` (ap-southeast-2): confirm PK/SK, GSI1/GSI2
   ACTIVE, TTL `ttl`, Streams `NEW_AND_OLD_IMAGES`, on-demand billing.
2. Console → S3 → `campusflow-dev-documents-muskan` (ap-southeast-2): Block
   Public Access ON, CORS allows `PUT, GET, HEAD` from `http://localhost:3000`
   (and the deployed web origin later).
3. For live backend tests, grant the IAM user scoped access (e.g.
   `dynamodb:GetItem/PutItem/Query/DescribeTable` on the table and
   `s3:PutObject/GetObject/HeadObject` on `resumes/*`/`offers/*`).
4. Then run the backend with real AWS env (`AUTH_STORE=dynamodb`, real table/bucket)
   and a real Cognito token; data persists in `CampusFlow-dev`.

Never delete/recreate the table. Import into CloudFormation only after approval.

## Phase 4 - Notifications and email

- In-app notifications verified locally (list/unread/read-all) and in the
  1,000-record/tests suites; persisted in the same DynamoDB table in AWS mode.
- WebSocket: `$connect`/`$disconnect` handling is tested (`ws.test.ts`), the web
  bell auto-reconnects every 10 s after a close, and connections carry a 24 h
  TTL. Live delivery requires a deployed WebSocket API (Phase 6/7).
- **Email templates implemented**: `backend/src/services/email-templates.ts`
  with application-status, interview, offer-issued, offer-response and payment
  templates, resolved automatically by notification type and covered by 6
  tests. The provider abstraction (`EmailService`) keeps a log-only local
  provider and an SES provider.

### SES without a custom domain

SES can verify an **individual email address** (no domain purchase needed):
Console → SES → Verified identities → Create identity → Email address →
click the verification link. In the SES sandbox you can then send **to verified
addresses only** (including your own), with a daily quota. That is free at demo
volume; production access and dedicated domains are not required. Set
`EMAIL_ENABLED=true`, `SES_FROM_EMAIL=<verified address>` and optionally
`SES_REGION` (defaults to the deployment region, `ap-southeast-2`). Email is not claimed as working until an
actual message is received.

## Phase 5 - Razorpay (TEST MODE)

Code verified by 12 payment tests: order creation, HMAC signature
verification, provider amount/order cross-check, webhook signature + replay
dedupe, failure handling, partial/full refunds, ownership checks. Credentials
are missing, which is expected.

To get test keys: create a Razorpay account at dashboard.razorpay.com, stay in
**Test mode**, go to Account & Settings → API keys → generate a **Test key**.
No PAN, bank details or KYC are required for test-mode keys; KYC is only for
live payments. Put `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` in `backend/.env`
(never commit) and optionally a webhook secret under Developers → Webhooks.

### Exact credentials needed for a future sandbox integration

| Variable | Where it comes from | Secret? |
|---|---|---|
| `RAZORPAY_KEY_ID` | Dashboard → Account & Settings → API Keys (Test mode), e.g. `rzp_test_…` | No (sent to checkout) |
| `RAZORPAY_KEY_SECRET` | Same page, shown once | **Yes - backend only** |
| `RAZORPAY_WEBHOOK_SECRET` | Dashboard → Developers → Webhooks → create webhook with your own secret | **Yes - backend only** |

### Webhook to configure in Razorpay after backend deployment

- **Endpoint (POST):**
  `https://<HttpApiId>.execute-api.ap-southeast-2.amazonaws.com/dev/v1/payments/webhook`
  - `<HttpApiId>` is the `HttpApiId` stack output (or API Gateway → APIs).
  - With a custom domain, use `https://<custom-domain>/v1/payments/webhook`; the
    path `/v1/payments/webhook` is the route the backend serves.
  - Local dev is `http://localhost:4000/v1/payments/webhook`; Razorpay cannot
    reach localhost, so use a tunnel or send a signed request manually.
- **Events to subscribe:** `payment.captured`, `payment.failed`,
  `refund.processed`. These are the events the backend acts on; others are
  acknowledged and ignored.
- **Signing secret:** enter a secret in Razorpay's webhook form and set the same
  value as `RAZORPAY_WEBHOOK_SECRET` (SAM parameter `RazorpayWebhookSecret`).
  This is **separate** from `RAZORPAY_KEY_SECRET`: webhook signatures are
  HMAC-SHA256 of the raw request body with the webhook secret, while checkout
  payment signatures use the API key secret.
- Razorpay sends `X-Razorpay-Signature` and `X-Razorpay-Event-Id`; the backend
  verifies the former against the raw body and uses the latter for replay
  dedupe.

Set `PAYMENTS_ENABLED=true` only when key id, key secret **and** webhook secret
are all configured and the webhook is reachable; keep it `false` otherwise.
Until then, order creation returns 503 `PAYMENTS_NOT_CONFIGURED` and webhook
calls are rejected (fail closed) without affecting job applications or local
mock-payment tests. Use SSM Parameter Store / Secrets Manager for the secrets
when deploying, not `sam deploy --parameter-overrides` on a shared shell.
Do **not** submit PAN, business KYC or bank details for this assessment.

## Phase 6 - Deployment package (prepared, not deployed)

- `pnpm --filter backend build:lambda` → `backend/dist-lambda` (pass)
- `sam validate --lint -t infra/sam/template.yaml` → valid
- `sam build -t infra/sam/template.yaml` → Build Succeeded
- Change set: `sam deploy --no-execute-changeset` **was not run** - it requires
  AWS write permissions and explicit approval, and the Cognito template
  reconciliation (below) must happen first.

### Template reconciliation (done)

The template no longer declares Cognito resources. The existing Sydney pool and
both app clients are referenced through parameters (`CognitoRegion`,
`CognitoUserPoolId`, `CognitoUserPoolClientId`, `CognitoMobileClientId`,
`CognitoJwtIssuer`), so a deploy cannot create a duplicate pool. Remaining
pre-deploy blockers: DynamoDB import, artifact bucket cost, and the deploying
IAM principal's permissions.

Cost estimate: only Lambda, HTTP/WebSocket API, DynamoDB, S3, CloudWatch and
Cognito - all free-tier/negligible at demo volume. No NAT, EC2, RDS, ALB or SES
production. The SAM artifact S3 bucket is the only new storage cost (pennies).

## Phase 7 - Deployment: waiting on approval

Exact command sequence after approval and reconciliation:

```bash
pnpm --filter backend build:lambda
sam build -t infra/sam/template.yaml
sam deploy --config-file infra/sam/samconfig.toml --config-env dev --no-execute-changeset
# review change set: no Replace on CampusFlow-dev
sam deploy --config-file infra/sam/samconfig.toml --config-env dev
```

## Phase 8 - Final acceptance

The acceptance report (`docs/acceptance-report.md`) is updated with the live
integration status. Live website URL, APK link, production API URL and Postman
runs against the deployed stack remain pending deployment.
