# CampusFlow DynamoDB Data Model (Task 1.3)

This document finalizes the **single-table DynamoDB design** for CampusFlow (single college, `ap-southeast-2`, AWS SAM/Lambda backend). It is a design/spec artifact for Task 1.3: **no DynamoDB table is created and no AWS resources are deployed**.

## 1) Goals and constraints

- **Single table:** `CampusFlow` (environment-parameterized name, e.g. `campusflow-<env>`).
- **Source of truth:** DynamoDB.
- **Access-pattern-first:** every normal application operation uses `GetItem`, `BatchGetItem`, `Query`, or conditional `Put/Update/TransactWriteItems` on table/GSI keys. **No full-table scans for normal operations.**
- **Scale:** supports **1,000+ records** for list/search/filter/pagination testing (drives, applications, students, notifications, audit events, payments).
- **Consistency:** conditional writes + optimistic concurrency (`version`) prevent duplicate/race-condition corruption.
- **Auditability:** important mutations emit append-only audit events.
- **Security:** backend enforces RBAC/ownership/assignment before reads/writes; no client-trusted role/user IDs.

## 2) Table and index design

### Table

| Setting | Value |
|---|---|
| Table name | `CampusFlow` (logical; env-suffixed in infra) |
| Partition key | `PK` (string) |
| Sort key | `SK` (string) |
| Billing mode | On-demand (demo/MVP) |
| DynamoDB Streams | Enabled (`NEW_AND_OLD_IMAGES`) for async notification/real-time fanout (future task) |
| TTL attribute | `ttl` (epoch seconds) for idempotency records and WebSocket connection cleanup |
| Point-in-time recovery | Enabled (recommended) |
| Encryption | AWS-managed KMS (default) |

### GSIs

| GSI | Partition key | Sort key | Projection | Purpose |
|---|---|---|---|---|
| `GSI1` | `GSI1PK` (string) | `GSI1SK` (string) | `ALL` (MVP) | Primary alternate access patterns (email/cognito lookups, student-owned lists, recruiter assignments, file/offer/payment lookups) |
| `GSI2` | `GSI2PK` (string) | `GSI2SK` (string) | `ALL` (MVP) | Admin/time/status views (all drives by date, applications by status/date, audit by date, payments by status/date) |

**GSI notes**
- `ALL` projection is chosen for MVP simplicity and to avoid follow-up GetItems during list screens; can be narrowed after query profiling.
- Sparse GSIs are used where appropriate (e.g., unread notification index contains only unread items).
- GSIs are eventually consistent; read-after-write flows that need strong consistency use table key reads or return the mutation result.

## 3) Entity inventory

| Entity | Purpose |
|---|---|
| `User` | Authenticated identity mapping (Cognito sub/email) + role + account status |
| `StudentProfile` | Student-owned profile data |
| `RecruiterProfile` | Recruiter-owned profile linked to company |
| `Company` | Company record managed by TPO |
| `PlacementDrive` | Drive/job opportunity; includes embedded `EligibilityCriteria` |
| `RecruiterAssignment` | Drive-to-recruiter assignment (ownership scope) |
| `Application` | Student application to a drive (status machine applies) |
| `ApplicationUniquenessLock` | Prevents duplicate student+drive applications |
| `ApplicationLookup` | Direct lookup by `applicationId` (no scan) |
| `InterviewRound` | Interview round for an application (feedback may be embedded) |
| `Offer` | Offer for selected application |
| `FileMetadata` | S3 object metadata (resume/offer letter/private docs) |
| `Notification` | In-app notification (and delivery metadata) |
| `AuditEvent` | Append-only audit record |
| `Payment` | Razorpay payment/order state (test mode) |
| `Refund` | Razorpay refund state (test mode) |
| `WebSocketConnection` | Active WS connection for real-time updates |
| `IdempotencyRecord` | Request replay protection / cached mutation result |

## 4) Key design (PK/SK/GSI)

### 4.1 User and profiles

| Entity | PK | SK | GSI1 | GSI2 | Notes |
|---|---|---|---|---|---|
| User | `USER#<userId>` | `PROFILE` | `GSI1PK=EMAIL#<lowercaseEmail>`, `GSI1SK=USER` | `GSI2PK=COGNITO#<cognitoSub>`, `GSI2SK=USER` | Get by id (table), email (GSI1), cognito sub (GSI2) |
| StudentProfile | `USER#<userId>` | `PROFILE#STUDENT` | - | - | 1:1 with student user |
| RecruiterProfile | `USER#<userId>` | `PROFILE#RECRUITER` | `GSI1PK=COMPANY#<companyId>`, `GSI1SK=RECRUITER#<userId>` (optional) | - | Recruiter linked to company; optional GSI1 for company recruiter list |

### 4.2 Company, drive, recruiter assignment

| Entity | PK | SK | GSI1 | GSI2 | Notes |
|---|---|---|---|---|---|
| Company | `COMPANY#<companyId>` | `PROFILE` | `GSI1PK=COMPANY`, `GSI1SK=COMPANY#<normalizedName>#<companyId>` | - | List/search companies by normalized name prefix |
| PlacementDrive | `DRIVE#<driveId>` | `PROFILE` | `GSI1PK=DRIVE_STATUS#<status>`, `GSI1SK=DEADLINE#<applicationDeadlineIso>#DRIVE#<driveId>` | `GSI2PK=DRIVES`, `GSI2SK=CREATED#<createdAtIso>#DRIVE#<driveId>` | Status/date listing and admin all-drives listing |
| RecruiterAssignment | `DRIVE#<driveId>` | `ASSIGNMENT#RECRUITER#<recruiterId>` | `GSI1PK=USER#<recruiterId>`, `GSI1SK=ASSIGNMENT#DRIVE#<driveId>` | - | Supports both "is recruiter assigned to drive?" and "list drives assigned to recruiter" |

**EligibilityCriteria storage:** embedded in `PlacementDrive.eligibility` (same item). This avoids extra reads and keeps eligibility checks atomic with the drive version.

### 4.3 Applications (core workflow)

| Entity | PK | SK | GSI1 | GSI2 | Notes |
|---|---|---|---|---|---|
| Application (canonical) | `DRIVE#<driveId>` | `APP#<applicationId>` | `GSI1PK=USER#<studentId>`, `GSI1SK=APP#<createdAtIso>#<applicationId>` | `GSI2PK=APP_STATUS#<status>`, `GSI2SK=CREATED#<createdAtIso>#<applicationId>` | Canonical item for drive/applicant workflows |
| ApplicationLookup | `APP#<applicationId>` | `LOOKUP` | - | - | Minimal pointer (`driveId`, `studentId`, `status`) for Get by applicationId |
| ApplicationUniquenessLock | `DRIVE#<driveId>` | `APPLICANT#<studentId>` | - | - | Conditional Put prevents duplicates |

**Why canonical application is under drive partition:** recruiter/TPO drive applicant lists are the highest-volume screen and query by `PK=DRIVE#<driveId>` + `begins_with(SK, "APP#")`.

### 4.4 Interviews and offers

| Entity | PK | SK | GSI1 | GSI2 | Notes |
|---|---|---|---|---|---|
| InterviewRound | `APP#<applicationId>` | `ROUND#<scheduledAtIso>#<roundId>` | `GSI1PK=USER#<studentId>`, `GSI1SK=INTERVIEW#<scheduledAtIso>#<roundId>` | - | Query rounds by application; list interviews by student |
| InterviewFeedback | (embedded) | (embedded) | - | - | Embedded in `InterviewRound.feedback` for MVP; can be split later if multi-reviewer/versioned feedback is needed |
| Offer | `APP#<applicationId>` | `OFFER` | `GSI1PK=USER#<studentId>`, `GSI1SK=OFFER#<createdAtIso>#<offerId>` | - | 1 offer per application in MVP; student offer list via GSI1 |

### 4.5 Files, notifications, audit, payments, refunds, WS, idempotency

| Entity | PK | SK | GSI1 | GSI2 | Notes |
|---|---|---|---|---|---|
| FileMetadata | `FILE#<fileId>` | `META` | `GSI1PK=USER#<ownerId>`, `GSI1SK=FILE#<createdAtIso>#<fileId>` | - | Owner file listing; direct get by fileId |
| Notification | `USER#<userId>` | `NOTIF#<createdAtIso>#<notificationId>` | `GSI1PK=USER#<userId>#NOTIF_UNREAD`, `GSI1SK=<createdAtIso>#<notificationId>` (sparse) | - | Canonical newest-first list; sparse unread index for unread-first UX |
| AuditEvent | `AUDIT#<entityType>#<entityId>` | `TIME#<occurredAtIso>#<auditId>` | - | `GSI2PK=AUDIT_DATE#<yyyy-mm-dd>`, `GSI2SK=TIME#<occurredAtIso>#<auditId>` | Entity timeline + admin date view |
| Payment | `USER#<userId>` | `PAYMENT#<createdAtIso>#<paymentId>` | `GSI1PK=PAYMENT#<paymentId>`, `GSI1SK=PAYMENT` | `GSI2PK=PAYMENT_STATUS#<status>`, `GSI2SK=CREATED#<createdAtIso>#<paymentId>` | User history, direct lookup by paymentId, admin status/date view |
| Refund | `PAYMENT#<paymentId>` | `REFUND#<createdAtIso>#<refundId>` | `GSI1PK=REFUND#<refundId>`, `GSI1SK=REFUND` | - | Refunds by payment; direct lookup by refundId |
| WebSocketConnection | `WS#USER#<userId>` | `CONN#<connectionId>` | `GSI1PK=WS#CONN#<connectionId>`, `GSI1SK=CONN` | - | Query/delete user connections; lookup by connectionId on disconnect |
| IdempotencyRecord | `IDEMP#<actorId>#<operation>` | `KEY#<idempotencyKey>` | - | - | Exact-key lookup; TTL cleanup |

## 5) Entity record shapes (logical)

> Types are represented in `packages/contracts/src/entities.ts`. DynamoDB items include key attributes (`PK`, `SK`, GSIs, `entityType`, `ttl` where applicable).

### Common conventions
- `version` (number): starts at 1; increment on every successful mutation.
- `createdAt` / `updatedAt`: ISO-8601 UTC strings.
- `entityType`: stored discriminator for debugging/streams (`USER`, `DRIVE`, `APPLICATION`, etc.).
- Soft-delete/deactivation preferred over hard delete for auditable entities.
- Sensitive values are never stored in audit/notification/idempotency records (no OTP/JWT/signature/raw card data).

### Key record notes

#### PlacementDrive (includes eligibility)
```json
{
  "PK": "DRIVE#drv_123",
  "SK": "PROFILE",
  "GSI1PK": "DRIVE_STATUS#PUBLISHED",
  "GSI1SK": "DEADLINE#2026-12-20T18:30:00.000Z#DRIVE#drv_123",
  "GSI2PK": "DRIVES",
  "GSI2SK": "CREATED#2026-12-04T10:00:00.000Z#DRIVE#drv_123",
  "entityType": "DRIVE",
  "driveId": "drv_123",
  "companyId": "cmp_123",
  "companyName": "Acme",
  "status": "PUBLISHED",
  "eligibility": {
    "minCgpa": 7.0,
    "allowedDepartments": ["CSE", "IT"],
    "allowedGraduationYears": [2026],
    "requireResume": true
  },
  "version": 3,
  "createdAt": "2026-12-04T10:00:00.000Z",
  "updatedAt": "2026-12-04T11:00:00.000Z"
}
```

#### Application (canonical)
```json
{
  "PK": "DRIVE#drv_123",
  "SK": "APP#app_123",
  "GSI1PK": "USER#stu_123",
  "GSI1SK": "APP#2026-12-04T12:00:00.000Z#app_123",
  "GSI2PK": "APP_STATUS#APPLIED",
  "GSI2SK": "CREATED#2026-12-04T12:00:00.000Z#app_123",
  "entityType": "APPLICATION",
  "applicationId": "app_123",
  "driveId": "drv_123",
  "studentId": "stu_123",
  "status": "APPLIED",
  "resumeFileId": "file_123",
  "version": 1,
  "appliedAt": "2026-12-04T12:00:00.000Z",
  "statusUpdatedAt": "2026-12-04T12:00:00.000Z",
  "createdAt": "2026-12-04T12:00:00.000Z",
  "updatedAt": "2026-12-04T12:00:00.000Z"
}
```

#### ApplicationUniquenessLock
```json
{
  "PK": "DRIVE#drv_123",
  "SK": "APPLICANT#stu_123",
  "entityType": "APPLICATION_UNIQUENESS_LOCK",
  "driveId": "drv_123",
  "studentId": "stu_123",
  "applicationId": "app_123",
  "createdAt": "2026-12-04T12:00:00.000Z"
}
```

#### IdempotencyRecord
```json
{
  "PK": "IDEMP#stu_123#APPLY_TO_DRIVE",
  "SK": "KEY#2d8d...",
  "entityType": "IDEMPOTENCY_RECORD",
  "actorId": "stu_123",
  "operation": "APPLY_TO_DRIVE",
  "idempotencyKey": "2d8d...",
  "requestHash": "sha256:...",
  "status": "COMPLETED",
  "responseStatusCode": 201,
  "resourceType": "APPLICATION",
  "resourceId": "app_123",
  "createdAt": "2026-12-04T12:00:00.000Z",
  "updatedAt": "2026-12-04T12:00:00.000Z",
  "expiresAt": "2026-12-05T12:00:00.000Z",
  "ttl": 1764936000
}
```

## 6) Access-pattern matrix

| # | Access pattern | Screen/API | Table/Index | Key condition | Filter? | Pagination |
|---|---|---|---|---|---:|---|
| A1 | Get user by userId | `/v1/me`, auth context | Table | `PK=USER#<userId>`, `SK=PROFILE` | No | N/A |
| A2 | Get user by email | login/provisioning lookup | GSI1 | `GSI1PK=EMAIL#<email>`, `GSI1SK=USER` | No | N/A |
| A3 | Get user by Cognito sub | JWT auth mapping | GSI2 | `GSI2PK=COGNITO#<sub>`, `GSI2SK=USER` | No | N/A |
| A4 | Get/update student profile | student profile | Table | `PK=USER#<userId>`, `SK=PROFILE#STUDENT` | No | N/A |
| A5 | Get/update recruiter profile | recruiter profile/admin | Table | `PK=USER#<userId>`, `SK=PROFILE#RECRUITER` | No | N/A |
| A6 | Get drive by id | drive detail | Table | `PK=DRIVE#<driveId>`, `SK=PROFILE` | No | N/A |
| A7 | List drives by status/date | student published drives / admin | GSI1 | `GSI1PK=DRIVE_STATUS#<status>` + optional `begins_with`/range on `GSI1SK` date prefix | Rare (small post-filter only) | Cursor |
| A8 | List all drives by created date | TPO admin drives | GSI2 | `GSI2PK=DRIVES` + range on `GSI2SK` | Optional | Cursor |
| A9 | List drives assigned to recruiter | recruiter dashboard | GSI1 | `GSI1PK=USER#<recruiterId>`, `begins_with(GSI1SK,"ASSIGNMENT#DRIVE#")` | No | Cursor |
| A10 | Check recruiter-drive assignment | recruiter authz check | Table | `PK=DRIVE#<driveId>`, `SK=ASSIGNMENT#RECRUITER#<recruiterId>` | No | N/A |
| A11 | Get application by id | detail/status actions | Table | `PK=APP#<applicationId>`, `SK=LOOKUP` then Get canonical | No | N/A |
| A12 | List applications by student | student "My Applications" | GSI1 | `GSI1PK=USER#<studentId>`, `begins_with(GSI1SK,"APP#")` | Optional status filter (small) | Cursor |
| A13 | List applications by drive | recruiter/TPO applicants | Table | `PK=DRIVE#<driveId>`, `begins_with(SK,"APP#")` | Optional status filter | Cursor |
| A14 | Check duplicate application | apply flow | Table | Conditional Put `PK=DRIVE#<driveId>`, `SK=APPLICANT#<studentId>` | No | N/A |
| A15 | List applications by status/date | TPO analytics/search | GSI2 | `GSI2PK=APP_STATUS#<status>` + range on `GSI2SK` (`CREATED#<from>`..`<to>`) | Optional | Cursor |
| A16 | List interview rounds by application | application detail | Table | `PK=APP#<applicationId>`, `begins_with(SK,"ROUND#")` | No | Cursor (rarely needed) |
| A17 | List interviews by student | student interviews screen | GSI1 | `GSI1PK=USER#<studentId>`, `begins_with(GSI1SK,"INTERVIEW#")` | Optional date range | Cursor |
| A18 | Get offer by application | application detail | Table | `PK=APP#<applicationId>`, `SK=OFFER` | No | N/A |
| A19 | List offers by student | student offers list | GSI1 | `GSI1PK=USER#<studentId>`, `begins_with(GSI1SK,"OFFER#")` | No | Cursor |
| A20 | List notifications by user (newest) | notifications inbox | Table | `PK=USER#<userId>`, `begins_with(SK,"NOTIF#")`, `ScanIndexForward=false` | No | Cursor |
| A21 | List unread notifications by user | unread badge/first view | GSI1 (sparse) | `GSI1PK=USER#<userId>#NOTIF_UNREAD` | No | Cursor |
| A22 | List audit events by entity | entity audit timeline | Table | `PK=AUDIT#<entityType>#<entityId>`, `begins_with(SK,"TIME#")` | Optional date range | Cursor |
| A23 | List audit events by date (admin) | TPO audit screen | GSI2 | `GSI2PK=AUDIT_DATE#<yyyy-mm-dd>`, `begins_with(SK,"TIME#")` | Optional action/entity filter (small) | Cursor |
| A24 | Get/delete websocket connections by user | WS fanout/disconnect cleanup | Table | `PK=WS#USER#<userId>`, `begins_with(SK,"CONN#")` | No | Cursor |
| A25 | Get websocket connection by connectionId | WS disconnect handler | GSI1 | `GSI1PK=WS#CONN#<connectionId>`, `GSI1SK=CONN` | No | N/A |
| A26 | Get/put idempotency record | apply/payment/sync | Table | `PK=IDEMP#<actorId>#<operation>`, `SK=KEY#<idempotencyKey>` | No | N/A |
| A27 | Get payment by id | verify/webhook/admin detail | GSI1 | `GSI1PK=PAYMENT#<paymentId>`, `GSI1SK=PAYMENT` | No | N/A |
| A28 | List payments by user | student/my payments | Table | `PK=USER#<userId>`, `begins_with(SK,"PAYMENT#")` | No | Cursor |
| A29 | List payments by status/date (admin) | admin ops | GSI2 | `GSI2PK=PAYMENT_STATUS#<status>` + date range | Optional | Cursor |
| A30 | List refunds by payment / get refund by id | refund status/admin | Table / GSI1 | `PK=PAYMENT#<paymentId>` begins_with `REFUND#` or `GSI1PK=REFUND#<refundId>` | No | Cursor/N/A |

**No-scan guarantee:** every access pattern above uses a key condition on table PK/SK or a GSI PK/SK. Filters, if used, are only post-key-condition refinements on already-scoped result sets.

## 7) Pagination strategy

- **API style:** cursor-based (`limit`, `cursor`, `nextCursor`) per `docs/api-conventions.md`.
- **DynamoDB mapping:** cursor is an opaque, URL-safe base64 encoding of DynamoDB `LastEvaluatedKey` for that specific query.
- **Default/Max:** default `limit=20`, max `limit=100`.
- **Sort:** newest-first for time-based lists using `ScanIndexForward=false` where SK begins with a time component; ascending where chronological order is required.
- **Stable ordering:** SK includes timestamp + entity ID (`...#<iso>#<id>`) to avoid ties.
- **1000+ records:** list endpoints query only the requested page (`Limit`), never load all items. For 1,000+ applications/drives/notifications, UI uses paginated/infinite loading. Admin exports (future) use server-side paginated iteration.
- **Filter rule:** do not rely on DynamoDB `FilterExpression` to make an unsupported query work. Filters may only narrow an already key-scoped page (e.g., small status refinements on a drive's applications when partition is already `DRIVE#<id>`).

## 8) Duplicate application prevention

Apply flow (future implementation) must be safe under retries/concurrency:

1. Client sends `POST /v1/drives/{driveId}/applications` with `Idempotency-Key`.
2. Backend validates auth/RBAC/ownership, drive state, deadline, and eligibility.
3. Backend creates an **ApplicationUniquenessLock** item with conditional put:
   - `PK=DRIVE#<driveId>`, `SK=APPLICANT#<studentId>`
   - Condition: `attribute_not_exists(PK) AND attribute_not_exists(SK)`
4. Backend writes canonical `Application` + `ApplicationLookup` + `AuditEvent` in a `TransactWriteItems` transaction (or equivalent safe sequence with compensating checks).
5. If uniqueness lock condition fails:
   - read existing lock/application; if same idempotent request, return original success; otherwise return `409 CONFLICT`.

This guarantees one application per `(driveId, studentId)` even with concurrent requests.

## 9) Concurrency and idempotency rules

### Optimistic concurrency (version-based conditional writes)

All mutable entities include `version` (integer, starts at 1).

- **Read:** client/backend reads current item including `version`.
- **Write:** update uses condition `version = :expectedVersion` (or `attribute_exists(PK)` plus version check).
- **On success:** set `version = version + 1`, update `updatedAt`/status timestamps.
- **On conflict:** DynamoDB conditional check fails -> API returns `409 CONFLICT` with a safe "resource changed, reload and retry" message.
- **Use cases:** drive edits, application status transitions, interview updates, offer updates, profile updates, notification mark-read.

#### Status transition conditional update (design)
For `Application` status changes:
- Condition: `attribute_exists(PK) AND version = :expectedVersion AND #status = :expectedCurrentStatus`
- Update: set new status, `statusUpdatedAt`, `statusUpdatedByUserId`, `version = :expectedVersion + 1`, GSI2 status/date keys.
- This blocks stale writes (two recruiters acting at once) and invalid-transition races.

### Idempotency

Required for: apply, payment create/verify/webhook/refund processing, offline sync replay.

- Header: `Idempotency-Key` (UUID recommended).
- Scope: `actorId + operation + idempotencyKey` maps to `IDEMP#<actorId>#<operation> / KEY#<idempotencyKey>`.
- Store `requestHash` (hash of normalized request payload) to detect same-key/different-payload misuse.
- States: `IN_PROGRESS` -> `COMPLETED`/`FAILED`.
- Same key + same payload hash + completed => return stored logical result.
- Same key + different payload hash => `409 CONFLICT`.
- In-progress duplicate (concurrent retry): return `409`/safe retryable response or wait-and-read strategy (implementation choice; must be documented).
- TTL: expire completed records after retention window (e.g., 24h for apply/sync, longer for payment/webhook dedupe as required).

### Transaction boundaries

Use `TransactWriteItems` for multi-item atomic mutations where practical:
- Apply: uniqueness lock + application + lookup (+ optional idempotency record update).
- Status change: application update + audit event (+ idempotency/update markers as needed).
- Payment verification: payment state update + audit event + refund/payment side effects as applicable.

DynamoDB transaction limits (25 items) are sufficient for these workflows.

## 10) Audit, notification, payment, refund, WebSocket record designs

### AuditEvent (append-only)
- **Keys:** `PK=AUDIT#<entityType>#<entityId>`, `SK=TIME#<occurredAtIso>#<auditId>`, `GSI2PK=AUDIT_DATE#<yyyy-mm-dd>`, `GSI2SK=TIME#<occurredAtIso>#<auditId>`.
- **Fields:** auditId, entityType, entityId, action, actorUserId, actorRole, requestId, occurredAt, before, after, metadata.
- **Rules:** append-only; no secrets/PII leakage beyond necessary IDs; status transitions include before/after status.
- **Write path:** created in same business flow as mutation (transaction where possible).

### Notification
- **Canonical keys:** `PK=USER#<userId>`, `SK=NOTIF#<createdAtIso>#<notificationId>`.
- **Unread sparse GSI:** `GSI1PK=USER#<userId>#NOTIF_UNREAD`, `GSI1SK=<createdAtIso>#<notificationId>` present only while unread.
- **Fields:** type, title, message, readAt, channels (`IN_APP`/`EMAIL`/`REALTIME`), entityType/entityId, metadata.
- **Mark read:** conditional update (`attribute_exists(PK) AND version=:v AND attribute_not_exists(readAt)`), set `readAt`, increment version, remove unread GSI attributes.
- **Query:** unread via GSI1, newest via table query `ScanIndexForward=false`.

### Payment
- **Keys:** user history on table; lookup by paymentId on GSI1; status/date admin view on GSI2.
- **Fields:** paymentId, userId, purpose, amountMinor, currency (`INR`), status, Razorpay IDs, verification flags, failure reason, idempotencyKey.
- **States (design):** `CREATED -> PENDING -> AUTHORIZED/CAPTURED/FAILED`; refund states tracked via status + refund records.
- **Rules:** backend verifies Razorpay signatures/webhooks; client is never trusted. Webhook processing is idempotent by Razorpay event/payment/refund IDs (stored in idempotency records).

### Refund
- **Keys:** `PK=PAYMENT#<paymentId>`, `SK=REFUND#<createdAtIso>#<refundId>`; lookup GSI1 by refundId.
- **Fields:** refundId, paymentId, userId, amountMinor, currency, status, razorpayRefundId, reason, requestedByUserId, idempotencyKey.
- **Rules:** TPO/admin-authorized initiation only (future API); idempotent create/process; full lifecycle supported (`REQUESTED/PENDING/PROCESSED/FAILED`) and payment status reconciled.

### WebSocketConnection
- **Keys:** `PK=WS#USER#<userId>`, `SK=CONN#<connectionId>`; GSI1 lookup by connectionId.
- **Fields:** connectionId, userId, connectedAt, lastSeenAt, ttl.
- **TTL:** set/refresh on connect/heartbeat; stale connections expire automatically.
- **Disconnect cleanup:** lookup by connectionId (GSI1) then delete exact table key; also tolerate missing/stale records.

## 11) 1000+ record support

The model supports 1000+ records by design:
- Drive lists use status-partitioned GSI1 (`DRIVE_STATUS#PUBLISHED`) with cursor pagination.
- Application lists are partition-scoped (by drive or by student GSI) with cursor pagination.
- TPO status/date analytics use `GSI2PK=APP_STATUS#<status>` + time range.
- Audit admin view uses `GSI2PK=AUDIT_DATE#<yyyy-mm-dd>` (day partition) to avoid hot/global scans.
- Notifications are user-partitioned and paginated.
- No endpoint requires Scan. Load tests will seed 1000+ records and verify pagination correctness, filter correctness, and latency.

## 12) Endpoint-to-access-pattern mapping (initial)

| Endpoint (planned) | Access pattern(s) |
|---|---|
| `GET /v1/me` | A1 |
| `GET/PUT /v1/students/me/profile` | A4 |
| `GET /v1/drives` (published) | A7 |
| `GET /v1/drives/{driveId}` | A6 |
| `GET /v1/recruiters/me/drives` | A9 |
| `POST /v1/drives/{driveId}/applications` | A6, A14, A26 (+ write A11/A12/A13 records) |
| `GET /v1/students/me/applications` | A12 |
| `GET /v1/drives/{driveId}/applications` | A10 (authz), A13 |
| `GET /v1/applications/{applicationId}` | A11 (+ authz checks) |
| `GET /v1/applications/{applicationId}/interviews` | A16 |
| `GET /v1/students/me/interviews` | A17 |
| `GET /v1/students/me/offers` | A19 |
| `GET /v1/notifications` | A20/A21 |
| `GET /v1/admin/audit-events` | A22 or A23 |
| `POST /v1/payments/*` / webhooks | A26, A27, A28, A29 |

## 13) Implementation boundaries (Task 1.3)

Implemented in Task 1.3:
- This data-model document.
- Finalized status machine doc.
- Shared TypeScript entity/enum/key-builder/transition-validator artifacts and unit tests.

Not implemented in Task 1.3:
- DynamoDB table creation/deployment.
- Lambda handlers/business APIs.
- Cognito auth integration.
- Real DB client/middleware.
