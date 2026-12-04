# Task 1.3 — DynamoDB single-table design & status machine spec

**Phase:** 0 — Foundation  
**Depends on:** Task 1.2  
**Blocks:** All data-backed features

## Goal / business purpose
Design the data model before coding features so CampusFlow supports real workflows (apply, shortlist, interview, offer, audit, notifications, offline sync) without data duplication chaos. DynamoDB single-table is mandatory.

## User experience impact
- Enables fast, consistent screens (student applications, recruiter applicants, TPO analytics).
- Prevents duplicate applications and invalid status changes.
- Supports auditability and real-time updates.

## Prerequisites / setup
- Tasks 1.1-1.2 done.
- Understand access patterns first (DynamoDB rule).

## Step-by-step implementation

### 1) List entities (logical)
User, StudentProfile, RecruiterProfile, Company, PlacementDrive, EligibilityCriteria, Application, InterviewRound, InterviewFeedback, Offer, FileMetadata, Notification, AuditEvent, Payment, Refund, WebSocketConnection, IdempotencyRecord.

### 2) Define access patterns (minimum)
- Get user by id / cognitoSub / email.
- Get/update student profile by userId.
- List drives by status/date; get drive by id.
- List drives assigned to recruiter.
- Get application by id; list applications by student; list applications by drive.
- Check duplicate application by student+drive.
- List applications by status/date for TPO analytics.
- List interview rounds by application; list interviews by student.
- Get offer by application/student.
- List notifications by user (unread first/newest).
- List audit events by entity/time.
- Get/delete websocket connections by user.
- Get/put idempotency record by actor+operation+key.

### 3) Design single-table keys (finalize names in doc)
Use one table `CampusFlow` (name parameterized by env). Example pattern (adjust during implementation but document final):
- `PK` / `SK` generic.
- `GSI1PK/GSI1SK` for secondary access.
- `GSI2PK/GSI2SK` for admin/time queries.
Suggested item shapes (illustrative):
- User: `PK=USER#<id> SK=PROFILE`
- StudentProfile: `PK=USER#<id> SK=STUDENT_PROFILE`
- RecruiterProfile: `PK=USER#<id> SK=RECRUITER_PROFILE`
- Company: `PK=COMPANY#<id> SK=PROFILE`
- Drive: `PK=DRIVE#<id> SK=PROFILE`, `GSI1PK=DRIVE_STATUS#PUBLISHED GSI1SK=DATE#<date>#DRIVE#<id>`
- Recruiter assignment: `PK=USER#<recruiterId> SK=DRIVE#<driveId>` and/or `PK=DRIVE#<id> SK=RECRUITER#<recruiterId>`
- Application: `PK=DRIVE#<driveId> SK=APP#<applicationId>`, `GSI1PK=USER#<studentId> GSI1SK=APP#<createdAt>#<appId>`
- Application uniqueness lock: `PK=DRIVE#<driveId> SK=STUDENT#<studentId>` (conditional put)
- InterviewRound: `PK=APP#<appId> SK=ROUND#<roundId>`
- Offer: `PK=APP#<appId> SK=OFFER`
- FileMetadata: `PK=FILE#<id> SK=META`, `GSI1PK=USER#<ownerId> GSI1SK=FILE#<createdAt>`
- Notification: `PK=USER#<userId> SK=NOTIF#<createdAt>#<id>`
- AuditEvent: `PK=AUDIT#<entityType>#<entityId> SK=TIME#<iso>#<id>`, `GSI2PK=AUDIT_DATE#<yyyy-mm-dd> GSI2SK=TIME#<iso>`
- WebSocketConnection: `PK=WS#USER#<userId> SK=CONN#<connectionId>`
- IdempotencyRecord: `PK=IDEMP#<actorId>#<operation> SK=KEY#<idempotencyKey>` with TTL

### 4) Status machine (finalize)
Allowed transitions:
- `APPLIED -> UNDER_REVIEW`
- `UNDER_REVIEW -> SHORTLISTED | REJECTED`
- `SHORTLISTED -> INTERVIEW_SCHEDULED | REJECTED`
- `INTERVIEW_SCHEDULED -> SHORTLISTED | SELECTED | REJECTED`
- `SELECTED -> OFFERED | DECLINED`
- `OFFERED -> DECLINED`

Rules:
- Validate current status before update.
- Validate actor role and ownership/assignment.
- Use conditional update / version attribute to prevent race overwrites.
- Every transition creates AuditEvent + Notification; emits WS event.
- No arbitrary transitions.

### 5) Concurrency/idempotency rules
- Conditional writes for duplicate application and idempotency records.
- Optimistic concurrency with `version`/`updatedAt` condition.
- Idempotency for apply, payment verify/webhook/refund, offline sync replay.

## DB design / access patterns
- Deliverable is the finalized table/GSI/key map in `docs/architecture.md` or `docs/data-model.md`.

## AWS services / configuration
- DynamoDB single table, on-demand billing for demo.
- DynamoDB Streams enabled (for async notification/WS fanout if used).
- TTL attribute for idempotency/connection cleanup where appropriate.

## API endpoints
- No new runtime endpoints; produce endpoint-to-access-pattern mapping table.

## Web implementation
- Shared TS types/enums for statuses/entities in `packages/shared`.

## Mobile implementation
- Same shared types; local SQLite schema later mirrors key read models.

## Tests
- Unit tests for key builder functions.
- Unit tests for status transition validator matrix.
- Unit tests for uniqueness/idempotency key composition.

## Security / RBAC checks
- Data model must support ownership (studentId) and assignment (recruiterId/driveId) queries.

## Observability
- Include `requestId`, `entityId`, `action`, `transition` in audit/log records.

## Documentation / task log updates
- Create `docs/data-model.md` and finalize `docs/status-machine.md`.

## Acceptance criteria
- Single-table key schema covers all PRD workflows.
- Status machine documented with allowed/denied transitions.
- Duplicate-application prevention strategy documented.

## Manual verification checklist
- [ ] Every PRD entity mapped.
- [ ] Every major screen/query has an access pattern.
- [ ] Status machine matches PRD and has no ambiguous transitions.

## Suggested git commit
```bash
git add .
git commit -m "docs: design dynamodb single-table model and status machine"
```
