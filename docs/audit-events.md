# Audit Event Schema (Task 1.2)

Audit events provide traceability for important CampusFlow actions. Audit records are append-only.

## 1) Audit event schema

```json
{
  "auditId": "aud_01J...",
  "entityType": "APPLICATION",
  "entityId": "app_123",
  "action": "APPLICATION_STATUS_CHANGED",
  "actorUserId": "usr_123",
  "actorRole": "RECRUITER",
  "requestId": "req_123",
  "occurredAt": "2026-12-04T12:00:00.000Z",
  "before": { "status": "APPLIED" },
  "after": { "status": "SHORTLISTED" },
  "metadata": {
    "driveId": "drv_123",
    "reason": null,
    "ip": "masked-or-omitted"
  }
}
```

### Required fields
- `auditId` (string, unique)
- `entityType` (enum)
- `entityId` (string)
- `action` (enum)
- `actorUserId` (string or `SYSTEM`)
- `actorRole` (`STUDENT|TPO|RECRUITER|SYSTEM`)
- `requestId` (string)
- `occurredAt` (ISO timestamp)
- `before` (object|null)
- `after` (object|null)
- `metadata` (object, non-sensitive)

## 2) Entity types

`USER`, `STUDENT_PROFILE`, `RECRUITER_PROFILE`, `COMPANY`, `DRIVE`, `APPLICATION`, `INTERVIEW_ROUND`, `OFFER`, `FILE`, `NOTIFICATION`, `PAYMENT`, `REFUND`, `ROLE_ASSIGNMENT`.

## 3) Action catalog (minimum)

### Auth/user/role
- `USER_PROVISIONED`
- `ROLE_ASSIGNED`
- `ROLE_REVOKED`
- `USER_DEACTIVATED`

### Profile/files
- `STUDENT_PROFILE_UPDATED`
- `RESUME_UPLOAD_COMPLETED`
- `OFFER_LETTER_UPLOADED`
- `FILE_DOWNLOAD_URL_ISSUED` (metadata only; no private URL stored)

### Drives
- `DRIVE_CREATED`
- `DRIVE_UPDATED`
- `DRIVE_PUBLISHED`
- `DRIVE_ARCHIVED`
- `RECRUITER_ASSIGNED_TO_DRIVE`

### Applications/interviews/offers
- `APPLICATION_SUBMITTED`
- `APPLICATION_STATUS_CHANGED`
- `INTERVIEW_SCHEDULED`
- `INTERVIEW_UPDATED`
- `OFFER_ISSUED`
- `OFFER_STATUS_CHANGED`

### Payments
- `PAYMENT_ORDER_CREATED`
- `PAYMENT_VERIFICATION_SUCCEEDED`
- `PAYMENT_VERIFICATION_FAILED`
- `PAYMENT_WEBHOOK_PROCESSED`
- `REFUND_ISSUED`
- `REFUND_FAILED`

## 4) Rules

- Audit events are **append-only** (no update/delete).
- Never store secrets, OTPs, JWTs, raw payment signatures, or private file contents.
- Status transitions must include `before.status` and `after.status`.
- Every important mutation must emit an audit event in the same business flow.
- Audit writes should be reliable; if audit cannot be written, the mutation should fail or use a clearly documented compensating strategy (prefer fail-safe for critical actions).

## 5) Storage/query access patterns (planned)

- By entity: `PK=AUDIT#<entityType>#<entityId>`, `SK=TIME#<occurredAt>#<auditId>`
- By admin time view (GSI): `GSI2PK=AUDIT_DATE#<yyyy-mm-dd>`, `GSI2SK=TIME#<occurredAt>#<auditId>`

## 6) Task 1.2 limitation

Schema defined only. No audit write/read implementation yet.
