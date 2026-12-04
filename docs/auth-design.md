# Authentication & Authorization Design (Task 1.2)

Design only. **No actual authentication implementation in Task 1.2.**

## 1) Authentication model (planned)

- Identity provider: **AWS Cognito User Pool**.
- Sign-in method: **email OTP** (real Cognito flow).
- Clients: Next.js web and Expo mobile use same Cognito user pool/backend API.
- Backend trusts identity only after JWT verification.

## 2) JWT verification expectations (planned implementation)

For protected endpoints, backend must:

1. Read `Authorization: Bearer <token>`.
2. Verify JWT signature using Cognito JWKS.
3. Validate `issuer` (Cognito User Pool issuer).
4. Validate audience/client ID (`aud`/`client_id` as applicable).
5. Validate expiration (`exp`) and not-before (`nbf`) if present.
6. Extract subject (`sub`) and email.
7. Map identity to local User record (create on first login via controlled provisioning flow).
8. Load role from trusted mapping (Cognito group/claim + DB user record).
9. Reject inactive/deactivated users.

Failure handling:
- Missing/invalid/expired token => `401 UNAUTHORIZED`.
- Valid token but insufficient permission => `403 FORBIDDEN`.

## 3) Backend authorization middleware requirements

Middleware/handler pipeline order:

1. **Request context**: generate `requestId`, capture method/path/time.
2. **Authentication**: verify JWT, attach `authContext` (`sub`, email, token claims).
3. **User context load**: fetch/create user record; attach `userContext` (`userId`, role, status).
4. **Authorization**: role guard + resource ownership/assignment guard.
5. **Validation**: schema/input validation.
6. **Business handler**: execute use case.
7. **Audit/logging**: emit audit event for important mutations; structured logs.
8. **Error mapper**: convert known errors to standard error response.

### Required guard helpers (planned)
- `requireAuth()`
- `requireRole(allowedRoles)`
- `requireOwnership(getOwnerId)`
- `requireDriveAssignment(getDriveId)`
- `requireActiveUser()`

### Rules
- Deny by default.
- Do not trust client-provided `userId`/`role`.
- Admin routes must require `TPO`.
- Recruiter resource access must verify drive assignment.
- Student resources must verify ownership.

## 4) Token/session expectations

- Web/mobile store tokens securely (implementation detail in Task 2.x).
- No tokens in logs.
- No OTPs stored by application backend.
- Logout clears local session; backend remains stateless for JWT auth.

## 5) Threats to mitigate (baseline)

- Privilege escalation (self role assignment) — blocked by server-side role mapping.
- Broken object level authorization (IDOR) — ownership/assignment checks.
- Duplicate/replayed operations — idempotency keys.
- Sensitive file leakage — private S3 + presigned URLs after authz.
- Audit gaps — append-only audit events for important mutations.

## 6) Not in Task 1.2

- No Cognito user pool creation.
- No JWT verification code.
- No login UI.
- No session persistence implementation.
