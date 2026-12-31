# API Conventions (Task 1.2 Baseline)

> **Updated 2026-12-18:** CampusFlow is now production-AWS-only. Local `local-*` tokens, the on-screen Local OTP and the in-memory backend were removed. The `campusflow-dev` stack now declares DynamoDB, Cognito, S3 and SES (existing resources were imported, preserving data and users). Content below marked *historical* describes the former local/demo build.


These conventions apply to all CampusFlow backend APIs. Task 1.2 defines contracts only; business endpoints are implemented in later tasks.

## 1) Naming and versioning

- **Base path:** `/v1`
- **Versioning:** URI versioning (`/v1`, future `/v2` only for breaking changes).
- **Resource names:** plural nouns, kebab-case paths: `/drives`, `/applications`, `/interview-rounds`.
- **Resource IDs:** path params: `/v1/drives/{driveId}`.
- **Sub-resources:** `/v1/drives/{driveId}/applications`.
- **Owned resources:** `/v1/students/me/profile`, `/v1/students/me/applications`.
- **Admin resources:** `/v1/admin/analytics/overview`, `/v1/admin/audit-events`.
- **Actions (when REST noun is insufficient):** explicit action subpath: `/v1/applications/{id}/shortlist`, `/v1/drives/{id}/publish`.
- **JSON fields:** camelCase.
- **Query params:** camelCase.
- **Enums:** UPPER_SNAKE_CASE (`STUDENT`, `APPLIED`).

## 2) HTTP methods

| Method | Use | Example |
|---|---|---|
| GET | Read resource/list | `GET /v1/drives` |
| POST | Create resource or explicit action | `POST /v1/drives`, `POST /v1/applications/{id}/shortlist` |
| PUT | Full replacement/update of mutable resource | `PUT /v1/students/me/profile` |
| PATCH | Partial update (limited use) | `PATCH /v1/me` |
| DELETE | Remove/deactivate when truly needed (prefer archive/deactivate) | `DELETE /v1/admin/drives/{id}` (rare; prefer archive) |

## 3) HTTP status codes

| Code | Meaning | When used |
|---:|---|---|
| 200 | OK | Successful read/update/action with response body |
| 201 | Created | Resource created |
| 202 | Accepted | Async operation accepted (rare) |
| 204 | No Content | Successful action with no body |
| 400 | Bad Request | Malformed JSON/request shape |
| 401 | Unauthorized | Missing/invalid/expired JWT |
| 403 | Forbidden | Authenticated but not allowed (role/ownership/assignment) |
| 404 | Not Found | Resource missing or hidden to prevent leakage |
| 409 | Conflict | Duplicate apply, invalid status transition, idempotency conflict, version conflict |
| 422 | Unprocessable Entity | Validation/business rule failure (e.g., ineligible apply) |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unexpected server error |

## 4) Success response format (implemented)

Handlers return the resource payload directly as JSON (no extra envelope), with the
request id in the `x-request-id` response header:

```json
{ "driveId": "drv_...", "title": "SDE Intern", "...": "..." }
```

List responses are:

```json
{ "items": [], "nextCursor": null }
```

`nextCursor` is omitted when there are no more pages.

## 5) Error response format (implemented)

All errors use:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human readable message",
    "requestId": "req_...",
    "details": { "field": "cgpa", "message": "CGPA must be between 0 and 10" }
  }
}
```

### Error codes

- `VALIDATION_ERROR` (400)
- `UNAUTHORIZED` (401)
- `FORBIDDEN` (403)
- `NOT_FOUND` (404)
- `CONFLICT` (409)
- `NOT_ELIGIBLE` (422, application-specific)
- `PAYMENTS_NOT_CONFIGURED` (503)
- `INVALID_WEBHOOK_SIGNATURE` (400)
- `INTERNAL_ERROR` (500)

## 6) Request validation conventions

- Validate at API boundary (schema validation) before business logic.
- Reject unknown/unsafe fields where practical.
- Return field-level `details` for validation errors.
- Normalize enums and dates (ISO 8601).
- Server computes derived fields (eligibility, completion %, status timestamps, audit actor).
- Never trust client-supplied `userId`, `role`, `status` transitions without checks.

## 7) Pagination, filtering, searching

### Pagination (cursor-based)
- Query: `?limit=20&cursor=<opaque>`
- Default `limit`: 20; max `limit`: 100.
- Response: `data.nextCursor` (`null` when no more).

### Filtering
- Exact filters via query params: `?status=PUBLISHED&branch=CSE`
- Date ranges: `?from=2026-01-01&to=2026-01-31`

### Searching
- Free-text search: `?q=company+name`
- Search fields are endpoint-specific and documented.

### Sorting
- `?sort=createdAt&order=desc` (only allowed fields per endpoint).

## 8) Idempotency conventions

Required for create/submit/payment/sync operations that may be retried.

- Header: `Idempotency-Key: <uuid-v4>`
- Scope key in backend by: `actorUserId + operation + idempotencyKey`.
- Same key + same payload => return same logical result.
- Same key + different payload => `409 CONFLICT`.
- Store idempotency record with status/response reference/expiry.

Operations requiring idempotency:
- `POST /v1/drives/{id}/applications` (apply)
- Payment create/verify/webhook/refund processing
- Offline sync replay operations

## 9) Security headers / transport (baseline)

- HTTPS only in deployed environments.
- CORS allowlist (no wildcard in production).
- `Authorization: Bearer <JWT>` for protected endpoints.
- No secrets/tokens in URLs.

## 10) Performance-related API rules

- List endpoints must support pagination (no unbounded full-table responses).
- Search/filter must be backed by defined access patterns/indexes.
- 1,000+ record testing is required for list/search/filter endpoints before demo.
- API responses should avoid over-fetching; return fields needed by UI.

## 11) Not implemented in Task 1.2

- No real endpoints/business logic.
- No JWT verification implementation.
- No rate-limit infrastructure.
- No DynamoDB queries.

## 12) Resume file endpoints (Task 3.2 - repo-side)

Implemented (backend/local handler + SAM route scaffold; no AWS deployment performed):

- `POST /v1/files/resume/upload-url` (STUDENT)
  - Request: `{ fileName, contentType, sizeBytes }`
  - Validates: PDF/JPG/PNG only (MIME + extension match), max 5 MB, non-empty filename. DOCX/others rejected.
  - Response: `{ fileId, uploadUrl, method:"PUT", expiresInSeconds, requiredHeaders, maxSizeBytes, allowedContentTypes }`
  - Client uploads file bytes directly to S3 using the presigned PUT URL and `Content-Type` header.
- `POST /v1/files/resume/complete` (STUDENT)
  - Request: `{ fileId }`
  - Backend verifies S3 object exists (HeadObject), checks uploaded size/content-type metadata match and allowed type, stores FileMetadata, sets student profile `resumeFileId`.
- `GET /v1/files/{fileId}/download-url` (authenticated)
  - Authorization: file owner student, TPO, or recruiter with proven applicant/assignment access (secure default deny).
  - Returns short-lived presigned GET URL; does not expose raw S3 key.

### File constraints (Task 3.2)
- Allowed types: `application/pdf`, `image/jpeg` (`.jpg`/`.jpeg`), `image/png` (`.png`)
- Max size: 5 MB (enforced on presign request and upload completion metadata)
- Bucket must remain private; uploads/downloads only via short-lived presigned URLs.
- S3 CORS must allow browser PUT/GET/HEAD from approved frontend origins (SAM template includes baseline CORS rule; real bucket config applies only when deployed/approved).

## 13) Endpoint reference (implemented)

Auth: `Authorization: Bearer <Cognito access token>` on every route except
`GET /v1/health` and `POST /v1/payments/webhook` (Razorpay signature instead).

### System and identity

| Method | Path | Roles |
|---|---|---|
| GET | `/v1/health` | public |
| GET | `/v1/me` | any authenticated |
| PATCH | `/v1/me` | any authenticated |

### Student profile and files

| Method | Path | Roles |
|---|---|---|
| GET | `/v1/students/me/profile` | STUDENT |
| PUT | `/v1/students/me/profile` | STUDENT |
| GET | `/v1/students/me/profile/completion` | STUDENT |
| POST | `/v1/files/resume/upload-url` | STUDENT |
| POST | `/v1/files/resume/complete` | STUDENT |
| GET | `/v1/files/{fileId}/download-url` | owner, TPO, assigned recruiter with access evidence |

### Companies and recruiters

| Method | Path | Roles |
|---|---|---|
| POST | `/v1/companies` | TPO |
| GET | `/v1/companies` | any authenticated |
| GET | `/v1/companies/{companyId}` | any authenticated |
| PATCH | `/v1/companies/{companyId}` | TPO |
| POST | `/v1/recruiters` | TPO |
| GET | `/v1/recruiters` | TPO |
| GET | `/v1/recruiters/me` | RECRUITER |
| GET | `/v1/recruiters/me/drives` | RECRUITER |
| PATCH | `/v1/recruiters/{recruiterId}` | TPO |

### Drives

| Method | Path | Roles |
|---|---|---|
| POST | `/v1/drives` | TPO |
| GET | `/v1/drives` | any (students see published only; recruiters see assigned only) |
| GET | `/v1/drives/{driveId}` | any (scoped as above) |
| PUT/PATCH | `/v1/drives/{driveId}` | TPO |
| POST | `/v1/drives/{driveId}/publish` | TPO |
| POST | `/v1/drives/{driveId}/close` | TPO |
| POST | `/v1/drives/{driveId}/archive` | TPO |
| POST | `/v1/drives/{driveId}/assign-recruiter` | TPO |
| POST | `/v1/drives/{driveId}/eligibility-check` | STUDENT |
| POST | `/v1/drives/{driveId}/applications` | STUDENT (`Idempotency-Key` required) |
| GET | `/v1/drives/{driveId}/applications` | TPO, assigned RECRUITER |

Query parameters for drive lists: `q`, `status`, `branch`, `location`, `jobType`,
`companyId`, `eligibleOnly`, `limit`, `cursor`.

### Applications, interviews and offers

| Method | Path | Roles |
|---|---|---|
| GET | `/v1/students/me/applications` | STUDENT |
| GET | `/v1/applications/{applicationId}` | owner student, TPO, assigned recruiter |
| PATCH | `/v1/applications/{applicationId}/status` | TPO, assigned RECRUITER |
| POST | `/v1/applications/{applicationId}/review` | TPO, assigned RECRUITER |
| POST | `/v1/applications/{applicationId}/shortlist` | TPO, assigned RECRUITER |
| POST | `/v1/applications/{applicationId}/reject` | TPO, assigned RECRUITER |
| POST | `/v1/applications/{applicationId}/select` | TPO, assigned RECRUITER |
| POST/GET | `/v1/applications/{applicationId}/interviews` | management / access as above |
| POST | `/v1/applications/{applicationId}/offer` | TPO, assigned RECRUITER |
| GET | `/v1/students/me/interviews` | STUDENT |
| PUT/PATCH | `/v1/interviews/{roundId}` | TPO, assigned RECRUITER |
| GET | `/v1/students/me/offers` | STUDENT |
| GET | `/v1/offers/{offerId}` | owner student, TPO, assigned recruiter |
| PATCH/POST | `/v1/offers/{offerId}/status` | student (accept/decline), TPO/recruiter (withdraw) |
| POST | `/v1/offers/{offerId}/upload-url` | TPO, assigned RECRUITER |
| POST | `/v1/offers/{offerId}/complete` | TPO, assigned RECRUITER |
| GET | `/v1/offers/{offerId}/download-url` | owner student, TPO, assigned recruiter |

### Notifications

| Method | Path | Roles |
|---|---|---|
| GET | `/v1/notifications` | own notifications (`unreadOnly`, `limit`, `cursor`) |
| GET | `/v1/notifications/unread-count` | own |
| POST | `/v1/notifications/read-all` | own |
| POST | `/v1/notifications/{notificationId}/read` | own |

### Payments (Razorpay test mode)

| Method | Path | Roles |
|---|---|---|
| POST | `/v1/payments/orders` | STUDENT |
| POST | `/v1/payments/verify` | STUDENT (owner) |
| GET | `/v1/payments/me` | STUDENT |
| GET | `/v1/payments/{paymentId}` | owner student, TPO |
| POST | `/v1/payments/{paymentId}/refund` | TPO |
| POST | `/v1/payments/{paymentId}/failure` | owner student |
| POST | `/v1/payments/webhook` | Razorpay signature (`x-razorpay-signature`, `x-razorpay-event-id`) |
| GET | `/v1/admin/payments` | TPO |

### Admin

| Method | Path | Roles |
|---|---|---|
| GET | `/v1/admin/analytics/overview` | TPO |
| GET | `/v1/admin/audit-events` | TPO (`entityType`, `action`, `actorUserId`, `from`, `to`, `limit`, `cursor`) |
| GET | `/v1/admin/users` | TPO (`role`) |

### WebSocket

- `wss://.../$connect?token=<Cognito access token>` stores the connection.
- `$disconnect` removes it.
- The core API publishes notification events via `postToConnection`.
