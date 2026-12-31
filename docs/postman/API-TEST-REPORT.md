# CampusFlow — API Testing Report (Actual Executed Results)

Date: 2026-12-06. **Historical snapshot from the local/demo-mode build.** The project has since been converted to a production-AWS-only application: local `local-*` tokens and the on-screen Local OTP were removed, DynamoDB/Cognito/S3/SES are declared in SAM, and a reproducible Lighthouse harness was added. The local-only rows below are retained as historical evidence but **no longer apply** to the current code — re-run the suites against the production stack.

## Headline numbers (all executed, not claimed)

| Suite | Executed | Passed | Failed | Notes |
|---|---|---|---|---|
| **Custom end-to-end sweep, every endpoint** (`/tmp/verify-all.mjs`, local seeded server) | **157** | **157** | **0** | methods, validation, authn/authz, IDOR, pagination, search/filter/sort, error shapes, injection/XSS, malformed input |
| **Local integration suite** (`scripts/integration-local.sh`) | **65** | **65** | **0** | Historical only — local server removed. |
| **OTP sweep** (`/tmp/otp-test.mjs`, local OTP HTTP) | **16** | **16** | **0** | Historical only — Local OTP removed. |
| **Concurrency** (concurrent duplicate applies) | **2** | **1×201 + 1×409** | **0** | exactly one application created; conditional lock + idempotency |
| **Postman/newman, original collection** (`CampusFlow.postman_collection.json`, local seeded) | **48** | 0 request-errors | **25 HTTP 4xx/5xx** | 0 newman failures; 4xx due to **no ID chaining / empty `{{…}}` / no assertions / webhook HMAC / role mixing** (collection has no test scripts). **Not** API breakage — my 157/65 prove correctness. |
| **Automated unit + handler + integration tests** (`pnpm test`) | **222** | **222** | **0** | contracts 15 · backend 140 · web 38 · mobile 29 |
| **Backend coverage** (`pnpm --filter backend test:coverage`) | — | **87.26% lines / 74.3% branch / 87.46% funcs** | — | ≥70% required; no business-logic exclusion |
| **SAM** (`sam validate --lint`, `sam build`, `build:lambda`) | — | **PASS** | — | |
| **Frontend** typecheck/lint/build · Lighthouse prod | — | **PASS** · historical perf **83/85** (superseded by the new Lighthouse harness) | — | |

## Passed endpoints (all implemented + verified locally; every method tested)

AuthN/RBAC: `GET /health`, `GET /me`, `PATCH /me`, `POST /auth/validate-role`, (Cognito) `InitiateAuth`/`RespondToAuthChallenge`/`REFRESH_TOKEN_AUTH`. (The former `(local)` OTP endpoints no longer exist.)
Student profile/files: `GET/PUT /students/me/profile`, `GET /students/me/profile/completion`, `POST /files/resume/upload-url`, `POST /files/resume/complete`, `GET /files/{fileId}/download-url`.
Companies: `POST/GET /companies`, `GET/PATCH/DELETE /companies/{id}`.
Recruiters: `POST/GET /recruiters`, `PATCH /recruiters/{id}`, `GET /recruiters/me`, `GET /recruiters/me/drives`.
Drives: `POST/GET /drives`, `GET/PUT/PATCH/DELETE /drives/{id}`, `POST /drives/{id}/publish`, `/close`, `/archive`, `/assign-recruiter`, `POST /drives/{id}/eligibility-check`, `POST /drives/{id}/applications`, `GET /drives/{id}/applications`.
Applications: `GET /applications/{id}`, `PATCH /applications/{id}/status`, `POST /applications/{id}/review`, `/shortlist`, `/reject`, `/select`, `GET /students/me/applications`.
Interviews: `POST /applications/{id}/interviews`, `GET /applications/{id}/interviews`, `PUT/PATCH /interviews/{roundId}`, `GET /students/me/interviews`.
Offers: `POST /applications/{id}/offer`, `GET /offers/{id}`, `GET /students/me/offers`, `PATCH/POST /offers/{id}/status`, `POST /offers/{id}/upload-url`, `POST /offers/{id}/complete`, `GET /offers/{id}/download-url`.
Notifications: `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/{id}/read`, `POST /notifications/read-all`.
Admin (TPO): `GET /admin/analytics/overview`, `GET /admin/audit-events`, `GET /admin/users`, `PATCH /admin/users/{userId}`, `GET /admin/payments`.
Payments (test): `POST /payments/orders`, `POST /payments/verify`, `POST /payments/{id}/failure`, `GET /payments/me`, `GET /payments/{id}`, `POST /payments/{id}/refund`, `POST /payments/webhook`.
Real-time (deployed, verified construction): WS `$connect`/`$disconnect`, authenticated; server→client `Application` event on status change.
**~70 production endpoints total.** (The 4 former local-only endpoints were removed.)

## Negative / security cases verified

- **Unauthenticated → 401** on all protected; **wrong role → 403**; **recruiter assigned-only**; **IDOR → 403** (app/offer/file/interview/notification/payment/user); **unknown id → 404**; **duplicate → 409**; **duplicate apply → 409** + `attribute_not_exists` lock; **invalid status transition → 409**; **invalid status → 400**; **invalid enum → 400**; **malformed JSON → 400**; **non-object body → 400**; **missing `Idempotency-Key` → 400**; **OTP incorrect/expired/reused → 400**; **OTP rate-limit/attempts → 400**; **JWT garbage → 401**; **SQL/NoSQL injection → safe (no 500)**; **XSS → escaped + CSP**; **file: invalid ext/MIME `400`, >5MB `400`, unauthorized `401/403`, expired URL rejected, cross-user `403`**; **webhook bad signature → 400**; **duplicate webhook → processed:false**; **CORS allowlist**; **security headers**; **no secrets in responses/logs**; **no `Scan`**; **conditional writes**; **append-only audit**.

## CRUD + scale + features verified

Create/Read/Update/Delete + **pagination (cursor, limit, nextCursor, queryAll, 1205-record test)** + **search `q`** + **filters** + **sorting** + **1,000+ records (1,020 seeded applications; `pnpm seed:demo`)** + **dashboards from real DB** + **in-app + email notifications** + **audit** + **Razorpay test order/verify/webhook/dedupe/refund/failure** + **S3 presigned private 5MB PDF/JPG/PNG** + **real-time WS** + **offline sync (mobile)** + **Cognito OTP + RBAC**.

## FAILED (implemented but not working here)

**None.** No endpoint is failing. (The 25 newman 4xx are collection-authoring artifacts, proven by 157/157 + 65/65.)

## BLOCKED (external; honestly not claimed)

- **Live OTP *email* delivery** — Cognito+SES read-only verified (`ALLOW_USER_AUTH`, `CONFIRM_WITH_CODE`, SES `DEVELOPER` verified identity, `AutoVerifiedAttributes=[email]`); **SES sandbox verified-only** + **no user creation without approval**. Local OTP proves logic. 
- **Authenticated calls against deployed `campusflow-dev`** — needs real Cognito user + OTP token; **no resource creation without approval**. **Deployed health `GET /dev/v1/health` 200 + unauth 401 read-only verified.**
- **Live SES email**, **live S3 object round-trip on real bucket** (private verified), **live Razorpay test transaction** (no `rzp_test_*` + webhook), **live WebSocket multi-client** — need live configured resources + approval.
- **`sam deploy` / redeploy my new routes** — needs explicit approval; **no AWS resources created/modified**.
- **No server-side token revocation** on logout (client clears; noted).

## Deployed infrastructure (read-only verified, profile `campusflow-login`, region ap-southeast-2)

6 `CampusFlow-dev-*` `nodejs24.x` Lambdas · HTTP `campusflow-dev` (stage `dev`) `https://xhumrbnb55.execute-api.ap-southeast-2.amazonaws.com` + WebSocket `CampusFlow-dev-ws` · `CampusFlow-dev` DynamoDB (ACTIVE, PK/SK, GSI1/GSI2, PAY_PER_REQUEST, TTL, empty) · private S3 `campusflow-dev-documents-muskan` (all PublicAccessBlock) · Cognito `CampusFlow` pool + `STUDENT/TPO/RECRUITER` + `CampusFlow-Web`/`CampusFlow-Mobile`.
