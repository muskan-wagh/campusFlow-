# CampusFlow Security Review

> **Updated 2026-12-18:** CampusFlow is now production-AWS-only. Local `local-*` tokens, the on-screen Local OTP and the in-memory backend were removed. The `campusflow-dev` stack now declares DynamoDB, Cognito, S3 and SES (existing resources were imported, preserving data and users). Content below marked *historical* describes the former local/demo build.


Date: 2026-12-05
Scope: backend (`backend/`), web (`frontend-web/`), mobile (`frontend-mobile/`),
infrastructure template (`infra/sam/template.yaml`).
Method: code review + automated tests (92 backend tests, 90.12% line coverage at
the time of this review) + repository secret scan. No deployed environment was
available (AWS changes are forbidden without approval), so runtime AWS checks are
marked as blocked/pending rather than verified.

Severity scale: **P0** critical, **P1** high, **P2** medium, **P3** low/informational.

## Findings summary

| # | Area | Result | Severity of residual risk |
|---|---|---|---|
| 1 | Cognito JWT verification | Pass | P3 |
| 2 | RBAC and ownership | Pass | P3 |
| 3 | Input validation | Pass | P3 |
| 4 | Injection prevention | Pass | P3 |
| 5 | XSS | Pass | P3 |
| 6 | CORS | Pass (allowlist) | P3 |
| 7 | Rate limiting | Partial | P2 |
| 8 | File upload/download and S3 privacy | Pass (code) | P2 until bucket settings verified |
| 9 | Payment signature verification | Pass | P3 |
| 10 | Webhook replay/idempotency | Pass | P3 |
| 11 | Secrets management | Pass | P3 |
| 12 | Logging without sensitive data | Pass (PII masking added) | P3 |
| 13 | Error handling and observability | Pass | P3 |
| 14 | Mobile offline data storage | Accepted risk | P2 |
| 15 | Email notifications (SES) | Disabled by design | P3 |

## 1. Cognito JWT verification - PASS

Evidence: `backend/src/auth/jwt.ts`.

- Tokens are verified with `jose` against the pool JWKS (`jwtVerify`), with the
  issuer pinned to `COGNITO_JWT_ISSUER`.
- `token_use` must be `access` or `id`; `sub` is required.
- When `COGNITO_CLIENT_IDS` is set, the token's `client_id`/`aud` must match the
  configured web or mobile app client.
- `Bearer` scheme is parsed strictly; extra segments are rejected.
- Roles come only from `cognito:groups` (`mapGroupsToRole`); self-signup defaults
  to STUDENT. Client-supplied roles are never trusted.

Residual: access tokens are bearer credentials; revocation relies on Cognito
`EnableTokenRevocation`. No additional audience check for the WebSocket token
beyond the same verifier.

## 2. RBAC and ownership - PASS

Evidence: `backend/src/services/placement-service.ts`
(`authorizeApplicationAccess`, `authorizeApplicationManagement`,
`authorizeOfferAccess`, `requireAssignedRecruiter`), `payment-service.ts`
(owner checks, TPO-only refunds), `resume-files.ts`, `auth/rbac.ts`.

- Students can only read their own applications, interviews, offers, payments.
- Recruiters can only act on drives they are assigned to (assignment record
  checked on every access), and cannot change statuses outside the state machine.
- TPO-only endpoints (`/v1/admin/*`, company/drive writes, refunds) reject other
  roles with 403.
- Cross-role and cross-owner denials are covered by automated tests
  (`placement-service.test.ts`, `payment-service.test.ts`, `core-api.test.ts`,
  `resume-files.test.ts`).

## 3. Input validation - PASS

Evidence: `backend/src/lib/validate.ts` and service-level validators.

- Strings, emails, URLs, ISO dates, numbers, booleans and string arrays are
  validated with length/range bounds; enum values are checked against contracts.
- Invalid JSON bodies return `VALIDATION_ERROR` instead of crashing.
- Pagination `limit` is clamped (1-100); cursor decoding is defensive.
- File names are sanitized; offer/resume content types and sizes are validated.
- Drive deadlines must be in the future on create; interview times cannot be in
  the past; `scheduledEndAt` must follow `scheduledAt`.

Residual: validation is hand-written rather than schema-based; tests cover the
main paths.

## 4. Injection prevention - PASS

- DynamoDB access uses the AWS SDK with key conditions and expression attribute
  values; no string-concatenated expressions.
- No SQL database and no shell execution in request paths.
- S3 keys are built from generated ids and sanitized file names, scoped to
  `resumes/` and `offers/` prefixes.
- No `eval`/dynamic code execution.

## 5. XSS - PASS

- Web and mobile render user content through React/React Native, which escape by
  default; no `dangerouslySetInnerHTML` or `innerHTML` usage exists (`grep`).
- The API only returns JSON with `content-type: application/json`.

Residual (P3): Next.js does not set a Content-Security-Policy header in this
repo. Adding one is recommended for production.

## 6. CORS - PASS

- API Gateway CORS is an explicit allowlist parameter
  (`CorsAllowedOrigins`), with allowed headers/methods limited to what the app
  uses (`infra/sam/template.yaml`).
- The local dev server reflects an origin only when it is in the allowlist;
  otherwise it returns the first configured origin (`backend/src/local.ts`).
- No wildcard with credentials in deployed configuration.

## 7. Rate limiting - PARTIAL (P2)

- API Gateway throttling is configured in SAM
  (`ThrottlingBurstLimit: 100`, `ThrottlingRateLimit: 50`).
- There is no per-user quota, WAF, or application-level rate limiting, and no
  alarm on 4XX/5XX throttling metrics.
- Recommendation for production: add a usage plan or WAF rate-based rule and a
  429 alarm. Not implemented because it affects AWS resources/cost and requires
  approval.

## 8. File upload/download and S3 privacy - PASS in code, settings pending

Evidence: `backend/src/handlers/resume-files.ts`,
`backend/src/services/placement-service.ts` (offer letters),
`backend/src/services/s3-presign.ts`, SAM IAM policies.

- Uploads use short-lived presigned PUT URLs with content type and length
  constraints; completion re-checks `HeadObject` (existence, size, content type).
- Downloads use short-lived presigned GET URLs; the raw bucket/key is never
  exposed. Access requires ownership, TPO role, or recruiter assignment evidence.
- IAM is scoped to `resumes/*` and `offers/*` in the documents bucket only.
- Files are private by default (no public ACLs are set).

Pending (blocked on AWS approval): verify Block Public Access, bucket policy,
versioning/encryption and CORS on `campusflow-dev-documents-muskan` in the
console. These are documented in `docs/deployment.md`.

## 9. Payment signature verification - PASS

Evidence: `backend/src/services/razorpay.ts`, `payment-service.ts`.

- Payment signatures are HMAC-SHA256 over `order_id|payment_id`, compared with
  `timingSafeEqual` (length-checked).
- The backend re-fetches the payment from Razorpay and checks order id, amount and
  status before marking CAPTURED. Frontend-reported success is never trusted.
- Webhook signatures are HMAC over the raw body with a separate webhook secret,
  also timing-safe.
- Keys live only on the backend; the client receives only the public key id.
- Payment failures never block job applications (tested).

## 10. Webhook replay and idempotency - PASS

- Webhook events are deduplicated by `x-razorpay-event-id` (or event+entity id)
  with a processed record and TTL; duplicate deliveries return
  `{ processed: false }`.
- Final payment states (CAPTURED/FAILED/REFUNDED) are not overwritten by later
  webhooks; captured events with a mismatched amount are ignored.
- Application submissions are idempotent via `Idempotency-Key` scoped to
  actor+operation, and a uniqueness lock prevents duplicate applications.
- Offline mobile retries reuse the stored idempotency key.

## 11. Secrets management - PASS

- Repository scan for AWS keys, Razorpay secrets and private keys found none.
- Only `.env.example` files are tracked; real `.env*` files are ignored.
- SAM parameters for secrets use `NoEcho`.
- The Razorpay secret and webhook secret are read from environment variables and
  never returned to clients.

## 12. Logging without sensitive data - PASS

- Structured JSON logs include request id, method, path, status and duration.
- Authorization headers, tokens, passwords and card data are never logged.
- The disabled-email logger previously logged the raw recipient address; it now
  masks the local part (`a***@domain`) - fixed in this review.
- `sourceIp` is logged for request tracing; acceptable for an internal API but
  can be dropped if privacy requirements demand it.

## 13. Error handling and observability - PASS

- Errors are normalized (`AppError`) with stable codes; 5xx details are not
  leaked to clients (generic `INTERNAL_ERROR`).
- 4xx/5xx are logged with request id; CloudWatch log groups have 14-day retention
  and error alarms are defined in SAM.
- Audit events record actor, request id and before/after state for important
  mutations (application status, offers, payments, companies, drives,
  recruiters).

## 14. Mobile offline storage - accepted risk (P2)

- Cached student data and the pending application queue live in SQLite on the
  device. They are protected by OS app sandboxing, not app-level encryption.
- No tokens are stored in SQLite; Cognito tokens use `expo-secure-store`.
- Pending operations store only drive/application payloads and idempotency keys.
- Recommendation: enable SQLCipher or purge the cache on logout for
  higher-sensitivity deployments. `clearOfflineCache` exists for this purpose.

## 15. Email notifications - disabled by design (zero-cost)

- SES sending is disabled unless `EMAIL_ENABLED=true` and a verified sender is
  configured; otherwise emails are logged (masked) and in-app notifications
  remain the delivery channel.
- No paid email provider is used.

## Blocked / not verifiable in this environment

- Real Cognito sign-in and JWT acceptance against the deployed pool.
- Real S3 presigned upload/download and bucket policy checks.
- Razorpay test-mode checkout against the real provider.
- API Gateway throttling, WAF and CloudWatch alarms in a deployed stack.

These are listed in `docs/deployment.md` and the final acceptance report as
manual actions after AWS approval.
