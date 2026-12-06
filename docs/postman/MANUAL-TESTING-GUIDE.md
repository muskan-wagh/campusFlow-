# CampusFlow — Manual API Testing Guide (Postman)

Use Postman (or any REST client). **Complete collection:** `docs/postman/CampusFlow-complete.postman_collection.json`
(67 requests, 12 folders, sample bodies + sample responses). **Environment:** `docs/postman/CampusFlow-complete.postman_environment.json`.
A simpler executed collection (48 requests, role tokens) also exists: `docs/postman/CampusFlow.postman_collection.json` + `docs/postman/CampusFlow.postman_environment.json`.

## 0. Import

1. Postman → **Import** → select `CampusFlow-complete.postman_collection.json`.
2. **Environments** → Import `CampusFlow-complete.postman_environment.json` → select **CampusFlow Complete**.

## 1. Base URL

| Mode | `baseUrl` | `token` |
|---|---|---|
| **Local** (recommended for full testing incl. OTP + local storage) | `http://localhost:4000/v1` | `local-student` / `local-tpo` / `local-recruiter` |
| **Deployed** (read-only verified live) | `https://xhumrbnb55.execute-api.ap-southeast-2.amazonaws.com/dev/v1` | real **Cognito access/id token** (see §3) |

**Run local with demo data:**
```bash
pnpm install && pnpm --filter backend dev   # seeds 1,020 records automatically
```
Then `GET {{baseUrl}}/health` → `200 {"status":"ok",...}`.

> Deployed note: in DynamoDB mode the backend uses **real Cognito JWT**, **not** `local-*` tokens. `local-*` tokens return `401`. Authenticated deployed calls require a real Cognito token (§3). The deployed table starts empty; `pnpm seed:demo` can populate it with AWS credentials.

## 2. Required headers

```
Authorization: Bearer {{token}}
Content-Type: application/json
```
- `Authorization` required on everything **except** `GET /health` and `POST /payments/webhook` (HMAC `x-razorpay-signature` instead).
- **`Idempotency-Key`** (8–200 chars) required on `POST /drives/{driveId}/applications`. Reusing the same key returns the same result; reusing for a duplicate returns `409`.
- `x-razorpay-signature` + `x-razorpay-event-id` on `POST /payments/webhook`.
- CORS: browser calls need allowed origin; Postman (non-browser) unaffected.

## 3. Authentication (Email OTP + JWT) — test manually

**Real Cognito (web/mobile, deployed + local-with-pool):**
1. `POST {{cognito}}/InitiateAuth` (`X-Amz-Target: AWSCognitoIdentityProviderService.InitiateAuth`, `AuthFlow:"USER_AUTH"`, `AuthParameters:{USERNAME, PREFERRED_CHALLENGE:"EMAIL_OTP"}`, `ClientId`). New user → `SignUp` then retry. Receive `Session`.
2. **OTP emailed** via Cognito+SES. Enter 6-digit code.
3. `POST .../RespondToAuthChallenge` (`ChallengeName:"EMAIL_OTP"`, `{USERNAME, EMAIL_OTP_CODE}`, `ClientId`, `Session`) → `AuthenticationResult.{AccessToken,IdToken,RefreshToken,ExpiresIn}`.
4. `Authorization: Bearer <AccessToken or IdToken>`. `POST .../InitiateAuth` `AuthFlow:"REFRESH_TOKEN_AUTH"` to refresh. **Logout** = discard tokens.
   - **Incorrect OTP** → `CodeMismatchException`. **Expired** → `ExpiredCodeException`. **Reused** → rejected. **Resend** → re-InitiateAuth. **Rate limit** → `TooManyRequestsException`. **Token expiry** → `401`.
   - **Live OTP email** requires live Cognito + SES; **SES sandbox verified-only**. *Blocked in this environment.*

**Local OTP (local backend only, `NEXT_PUBLIC_LOCAL_OTP_ENABLED`):**
- `POST /auth/local/request-otp {email, role}` → `200 {code, expiresAt, delivery:"local-console"}` (code shown + terminal; 5-min TTL; max-5 attempts; **rate-limited 5/60s**).
- `POST /auth/local/verify-otp {email, code}` → `200 {accessToken,...}`; **incorrect `400`, expired `400`, reused `400`, attempts `400`, resend re-issues`. `local:ROLE:email` token.
- *Not mounted in deployed Lambda.*

**Local dev tokens (local backend only):** `local-student`, `local-tpo`, `local-recruiter`, `local:ROLE:email`.

## 4. Role-Based Access (RBAC) — test manually

Set `{{token}}` to each role token and hit the same endpoint.

| `{{token}}` | `/me` | `/admin/users` | `POST /companies` | `POST /drives` | `/students/me/applications` | `/recruiters/me/drives` |
|---|---|---|---|---|---|---|
| student | 200 STUDENT | **403** | **403** | **403** | 200 | **403** |
| tpo | 200 TPO | 200 | 201 | 201 | **403** | **403** |
| recruiter | 200 RECRUITER | **403** | **403** | **403** | **403** | 200 (assigned only) |
| none | **401** | **401** | **401** | **401** | **401** | **401** |

- Backend-enforced; `403` for wrong role; `401` unauthenticated. **IDOR** → `403`. Recruiter only on **assigned** drives/applications. `PATCH /admin/users/{id}` TPO-only + no self-role-change. Unknown ids `404`.

## 5. Endpoint inventory (all methods + samples)

**Auth-level:** `GET /health`, `GET /me`, `PATCH /me`.
**Local-only:** `POST /auth/local/request-otp`, `POST /auth/local/verify-otp`, `PUT/POST /local-files/upload`, `GET /local-files/download`.
**Student:** `GET /students/me/profile`, `PUT /students/me/profile`, `GET /students/me/profile/completion`, `GET /students/me/applications`, `GET /students/me/interviews`, `GET /students/me/offers`, `POST /students/me/profile`, `GET /students/me/profile`, `POST /files/resume/upload-url`, `POST /files/resume/complete`, `GET /files/{fileId}/download-url`, `PATCH/POST /offers/{id}/status`, `POST /drives/{driveId}/eligibility-check`, `POST /drives/{driveId}/applications`.
**Companies:** `POST/GET /companies`, `GET/PATCH/DELETE /companies/{id}`.
**Recruiters:** `POST/GET /recruiters`, `PATCH /recruiters/{id}`, `GET /recruiters/me`, `GET /recruiters/me/drives`.
**Drives:** `POST/GET /drives`, `GET/PUT/PATCH/DELETE /drives/{id}`, `POST /drives/{id}/publish`, `/close`, `/archive`, `/assign-recruiter`.
**Applications:** `GET /applications/{id}`, `PATCH /applications/{id}/status`, `POST /applications/{id}/review`, `/shortlist`, `/reject`, `/select`, `GET /drives/{id}/applications`.
**Interviews:** `POST /applications/{id}/interviews`, `GET /applications/{id}/interviews`, `PUT/PATCH /interviews/{roundId}`, `GET /students/me/interviews`.
**Offers:** `POST /applications/{id}/offer`, `GET /offers/{id}`, `GET /students/me/offers`, `PATCH/POST /offers/{id}/status`, `POST /offers/{id}/upload-url`, `POST /offers/{id}/complete`, `GET /offers/{id}/download-url`.
**Notifications:** `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/{id}/read`, `POST /notifications/read-all`.
**Admin (TPO):** `GET /admin/analytics/overview`, `GET /admin/audit-events`, `GET /admin/users`, `PATCH /admin/users/{userId}`, `GET /admin/payments`.
**Payments (Razorpay test):** `POST /payments/orders`, `POST /payments/verify`, `POST /payments/{id}/failure`, `GET /payments/me`, `GET /payments/{id}`, `POST /payments/{id}/refund`, `POST /payments/webhook`.
**WebSocket (deployed):** `WSS .../{stage}?token=<jwt>`, `$connect`/`$disconnect`; events pushed server→client. (Not in Postman HTTP.)

## 6. Common payloads

```jsonc
// PUT /students/me/profile
{ "fullName":"Sam Student","phone":"+919999999999","department":"CSE","graduationYear":2026,"cgpa":8.5,"skills":["TypeScript","React"] }
// POST /companies (TPO)
{ "name":"Acme Corp","industry":"Software","location":"Bengaluru" }
// POST /recruiters (TPO)
{ "email":"recruiter@x.local","fullName":"Rita","companyId":"{{companyId}}","designation":"Hiring Manager" }
// POST /drives (TPO)
{ "companyId":"{{companyId}}","title":"SDE Intern","description":"...","applicationDeadline":"2026-12-30T00:00:00.000Z",
  "eligibility":{ "minCgpa":7,"allowedDepartments":["CSE","IT"],"allowedGraduationYears":[2026,2027],"requireResume":false } }
// POST /drives/{id}/applications (+ header Idempotency-Key)   { "coverNote":"..." }
// PATCH /applications/{id}/status   { "status":"SHORTLISTED","note":"..." }
// POST /applications/{id}/interviews { "roundType":"Technical","scheduledAt":"2026-12-20T10:00:00.000Z","meetingLink":"https://meet.example.com/x" }
// PATCH /interviews/{roundId}   { "status":"COMPLETED","rating":4,"outcome":"SELECTED" }
// POST /applications/{id}/offer   { "title":"SDE Intern","ctc":"12 LPA","currency":"INR" }
// PATCH /offers/{id}/status    { "status":"ACCEPTED" }
// POST /payments/orders   { "purpose":"WORKSHOP_FEE" }
// PATCH /admin/users/{userId}  { "role":"RECRUITER","status":"ACTIVE" }
```

## 7. Pagination / search / filtering / sorting

Query: `limit` (1–100), `cursor` (opaque `nextCursor`), `q` (search), `status`, `eligibleOnly`, `minCgpa`, `maxCgpa`, `role`, `entityType`, `entityId`, `actor`, `action`, `from`, `to`. Response `{ items, nextCursor }`. No full-table scans.

## 8. Files (S3 presigned, private, 5MB, PDF/JPG/PNG)

1. `POST /files/resume/upload-url {fileName,contentType,sizeBytes}` → `uploadUrl` (+`requiredHeaders`).
2. `PUT <uploadUrl>` raw bytes with matching `Content-Type`. (server verifies size via headObject.)
3. `POST /files/resume/complete {fileId}`. `GET /files/{fileId}/download-url`. Offer letters: `/offers/{id}/upload-url`,`/offers/{id}/complete`,`/offers/{id}/download-url`. Invalid ext/MIME `400`, >5MB `400`, unauthorized `401/403`, expired URL rejected, cross-user `403`. **No public URLs; no AWS keys.**

## 9. Execute automated (newman)

```bash
npx newman run docs/postman/CampusFlow-complete.postman_collection.json \
  -e docs/postman/CampusFlow-complete.postman_environment.json --env-var token=local-student
```
Fill `{{companyId}}`, `{{driveId}}`, `{{applicationId}}`, etc. between runs (or add test scripts to chain). See **`docs/postman/API-TEST-REPORT.md`** for actual executed results + independent **157/157** e2e + **65/65** integration evidence.

## 10. Error model

`{ "error": { "code","message","requestId","details?" } }`. `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 CONFLICT`, `422 NOT_ELIGIBLE`, `503 PAYMENTS_NOT_CONFIGURED`, `502/504`, `500 INTERNAL_ERROR`. No secrets/PII in errors.
