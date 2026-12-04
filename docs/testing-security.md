# Security Testing Requirements (Task 1.2)

Security tests must be added alongside feature implementation (starting Task 2+).

## 1) Authentication tests (when implemented)

- Valid JWT accepted.
- Missing token => 401.
- Invalid signature/token => 401.
- Expired token => 401.
- Wrong issuer/audience => 401.
- Deactivated user => 403/401 per policy.

## 2) RBAC / authorization tests

- Each protected endpoint has allow/deny tests by role.
- Student cannot call TPO endpoints (create/publish drive, audit, analytics admin).
- Student cannot access other students' applications/profile/files.
- Recruiter cannot access unassigned drive applicants.
- Recruiter cannot access other company data.
- TPO can access institution admin endpoints.
- No endpoint accepts client-supplied role to escalate privilege.

## 3) Ownership / IDOR tests

- Object IDs cannot be used to access unauthorized resources.
- File download URL issuance checks owner/assignment/role.
- Application status update checks assignment and valid transition.

## 4) Input validation tests

- Invalid payloads rejected with `400/422`.
- Unknown/missing required fields handled safely.
- Enum/date/number bounds validated.

## 5) Idempotency/conflict tests

- Duplicate apply returns conflict and does not create second application.
- Same idempotency key + same payload returns same result.
- Same idempotency key + different payload returns conflict.
- Payment verify/webhook/refund idempotent.

## 6) Audit tests

- Important mutations create audit events.
- Audit events contain actor, action, entity, before/after, requestId.
- No secrets/OTPs/tokens/private URLs stored in audit.

## 7) Data/security regression tests

- Pagination works for 1,000+ records.
- Search/filter returns correct scoped results.
- No unbounded list endpoint.
- Rate limit/auth failures logged without sensitive data.

## 8) Test types

- **Unit:** permission matrix, status transition validator, schema validation, idempotency key helpers.
- **Integration:** API + DynamoDB local/test stack for RBAC/ownership/conflicts.
- **E2E/manual:** real OTP flow, role journeys, offline sync, Razorpay test success/failure/refund.
