# API Conventions (Task 1.2 Baseline)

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

## 4) Success response format

All successful JSON APIs use:

```json
{
  "success": true,
  "data": {},
  "requestId": "req_..."
}
```

List response:

```json
{
  "success": true,
  "data": {
    "items": [],
    "nextCursor": null
  },
  "requestId": "req_..."
}
```

## 5) Error response format

All errors use:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human readable message",
    "details": [
      { "field": "cgpa", "message": "CGPA must be between 0 and 10" }
    ]
  },
  "requestId": "req_..."
}
```

### Error codes

- `VALIDATION_ERROR`
- `UNAUTHORIZED`
- `FORBIDDEN`
- `NOT_FOUND`
- `CONFLICT`
- `RATE_LIMITED`
- `INTERNAL_ERROR`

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
