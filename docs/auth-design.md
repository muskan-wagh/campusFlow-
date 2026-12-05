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

## Manual Cognito configuration status (updated)

- Cognito User Pool and web/mobile app clients were created manually in AWS Console.
- Cognito, DynamoDB and S3 are all in `ap-southeast-2` (Sydney). The region settings stay independently configurable, but production uses Sydney for all of them.
- Backend uses `AWS_REGION` for DynamoDB/AWS clients and `COGNITO_REGION`/`COGNITO_JWT_ISSUER` for JWT verification.
- Frontend uses `NEXT_PUBLIC_COGNITO_REGION` / `EXPO_PUBLIC_COGNITO_REGION` for Cognito API calls.
- Local env files were configured with the existing Cognito IDs (not committed).

### Remaining manual AWS Console checks (no AWS changes made by agent)

The `campusflow` AWS CLI profile is authenticated but lacks Cognito describe permissions, so the agent could not verify pool/client settings via CLI. Confirm in Console:

1. **App clients (web + mobile):** public clients (no secret), `ALLOW_USER_AUTH` and `ALLOW_REFRESH_TOKEN_AUTH` enabled; USER_AUTH email OTP challenge available.
2. **Email OTP flow:** EMAIL_OTP is enabled as an authentication method/challenge for the user pool/app clients (Essentials/Plus tier as applicable). If sign-in fails with “Auth flow not enabled” / no session, enable Email OTP in Cognito sign-in options.
3. **Self-registration:** confirm intended setting. Current frontend attempts SignUp when user not found (student self-signup). If self-registration is disabled, STUDENT sign-up must be admin-created or console flow adjusted.
4. **Groups:** create/confirm `STUDENT`, `TPO`, `RECRUITER` groups. Only admins assign TPO/RECRUITER.
5. **Email delivery:** verify real OTP email delivery (Cognito default or SES). Check spam/quota.
6. **Token/app client settings:** prevent user existence errors enabled (recommended), token lifetimes acceptable.
7. **No duplicate resources:** do not create another User Pool/app clients.

### Known config note
The frontend sign-up currently generates a random password to satisfy SignUp API requirements when a user does not exist. With true passwordless EMAIL_OTP configuration, confirm whether SignUp requires password in your pool settings; adjust flow if needed.
