# Task 1.2 — Security, RBAC & API contract baseline

**Phase:** 0 — Foundation  
**Depends on:** Task 1.1  
**Blocks:** All protected feature APIs

## Goal / business purpose
Define how CampusFlow enforces trust. This prevents common failures: students accessing admin APIs, recruiters seeing unrelated applicants, fake client-side authorization, inconsistent API errors, and unsafe retries.

## User experience impact
- Clear, consistent error messages (unauthorized, forbidden, validation, conflict).
- Predictable behavior across web and mobile.
- Safe retry behavior (no duplicate applications/payments).

## Prerequisites / setup
- Task 1.1 completed.
- Shared package available for types/schemas.
- Decide API base path: `/v1`.

## Step-by-step implementation

### 1) Roles and permission matrix
Document and encode roles:
- `STUDENT`, `TPO`, `RECRUITER` (admin = TPO role for this scope).
Rules to encode:
- Students cannot publish drives or manage other students' applications.
- Recruiters access only assigned drives/applicants.
- TPO manages institution placement activity.
- No self-role escalation.
- Every resource endpoint checks ownership/assignment.

### 2) API conventions
Define in `docs/api-conventions.md` and shared types:
- Auth: `Authorization: Bearer <JWT>` (Cognito access/id token as decided).
- Response envelope: `{ success, data, error, requestId }`.
- Error codes: `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `INTERNAL_ERROR`.
- Pagination: cursor-based (`limit`, `cursor`, `nextCursor`).
- Filtering/sorting query conventions.
- Idempotency: `Idempotency-Key` header for POST operations that create/submit/pay/sync.

### 3) Shared schemas
- Create Zod (or equivalent) schemas for request/response validation in `packages/shared`.
- Define common DTOs: User, Role, Pagination, ErrorResponse, AuditEventType.

### 4) Audit event standard
Define audit event fields:
- `auditId`, `entityType`, `entityId`, `action`, `actorUserId`, `actorRole`, `before`, `after`, `metadata`, `createdAt`, `requestId`.
List mandatory audited actions: drive create/edit/publish/archive, apply, status change, interview schedule/result, offer issue/download metadata if needed, payment/refund, role/admin actions.

### 5) Backend middleware contract
Design middleware chain:
1. request context/correlation id
2. authn (JWT verify)
3. user/role load
4. authz (role + ownership/assignment)
5. validation
6. handler
7. error mapping/logging

## DB design / access patterns
- `User` item keyed by user id; lookup by cognito sub/email.
- `IdempotencyRecord` keyed by actor+operation+idempotency key with expiry/response snapshot.
- `AuditEvent` append-only items by entity and by time.

## AWS services / configuration
- **Cognito:** JWT issuer/audience values for verification.
- **API Gateway:** authorizer strategy (JWT authorizer or Lambda authorizer; decide in doc).
- **Lambda:** shared middleware layer.
- **CloudWatch:** structured logs include requestId/userId/role/action.

## API endpoints
No business endpoints yet. Define standards used by all endpoints, including:
- `GET /v1/me` (auth check)
- `GET /v1/health` (public)

## Web implementation
- Shared API client wrapper: attaches token, handles 401/403/409/422, maps errors to UI.
- Route guard utilities based on role (UX only; backend remains authority).

## Mobile implementation
- Same API client contract and error handling.
- Role-aware navigation guard (UX only).

## Tests
- Unit: permission matrix tests (allow/deny cases).
- Unit: schema validation tests.
- Unit: idempotency key validation.
- Integration: unauthorized/forbidden responses.

## Security / RBAC checks
- Explicit deny-by-default.
- Ownership checks for student-owned resources.
- Assignment checks for recruiter-owned drive resources.
- TPO-only admin endpoints.

## Observability
- Standard log fields: `requestId`, `route`, `method`, `actorUserId`, `role`, `statusCode`, `latencyMs`.

## Documentation / task log updates
- Finalize `docs/api-conventions.md`, `docs/decisions.md`.
- Add RBAC matrix table.

## Acceptance criteria
- RBAC matrix documented and encoded as reusable policy helpers.
- API error/response/idempotency conventions documented.
- Shared validation/schema package compiles with tests.

## Manual verification checklist
- [ ] RBAC matrix reviewed for all PRD rules.
- [ ] Error envelope examples exist for 400/401/403/404/409.
- [ ] Idempotency rule documented for apply/payment/sync.

## Suggested git commit
```bash
git add .
git commit -m "docs: define rbac and api contract baseline"
```
