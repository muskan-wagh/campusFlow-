# API Conventions (Baseline)

These conventions apply to future CampusFlow APIs. Task 1.1 does not implement business APIs.

## Base

- Base path: `/v1`
- JSON request/response bodies
- Auth (future): `Authorization: Bearer <Cognito JWT>`

## Response envelope (planned)

Success:

```json
{
  "success": true,
  "data": {},
  "requestId": "..."
}
```

Error:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human readable message",
    "details": []
  },
  "requestId": "..."
}
```

## Error codes (planned)

- `VALIDATION_ERROR` (400)
- `UNAUTHORIZED` (401)
- `FORBIDDEN` (403)
- `NOT_FOUND` (404)
- `CONFLICT` (409)
- `INTERNAL_ERROR` (500)

## Pagination/filtering (planned)

- Cursor pagination: `?limit=20&cursor=...`
- Response includes `nextCursor` when more data exists.

## Idempotency (planned)

- Required for create/submit/payment/sync operations.
- Header: `Idempotency-Key: <uuid>`
- Used for apply-to-drive, payment verify/webhook/refund, offline sync replay.

## Security rules (planned)

- Backend is source of truth.
- RBAC enforced on every endpoint.
- Ownership/assignment checks for student/recruiter resources.
- No self-role escalation.
