# Task 2.2 — Backend auth middleware & user provisioning

**Phase:** 1 — Authentication & user management  
**Depends on:** Task 2.1  
**Blocks:** All protected APIs

## Goal / business purpose
Convert Cognito identity into a trusted CampusFlow user record and enforce backend authorization. This ensures every API knows "who is calling" and "what they are allowed to do".

## User experience impact
- After OTP login, user lands in correct role experience.
- Profile shell is created automatically on first login.
- Unauthorized actions show clear errors.

## Prerequisites / setup
- Task 2.1 Cognito configured.
- Task 1.3 data model available.

## Step-by-step implementation
1. **JWT verification middleware**
   - Verify Cognito JWT signature/issuer/audience/expiry.
   - Extract `sub`, email, groups/claims.
2. **User provisioning**
   - On first authenticated call (or post-confirmation trigger), create User record if missing.
   - Create StudentProfile shell for STUDENT role.
   - Map Cognito groups to role; default STUDENT for self-signup.
3. **RBAC middleware**
   - `requireAuth`, `requireRole(...)`, `requireOwnership(...)`, `requireDriveAssignment(...)` helpers.
4. **Endpoints**
   - `GET /v1/me` returns user + role + profile completion summary.
   - `PATCH /v1/me` limited safe fields (name/phone) with validation.
5. **Admin bootstrap**
   - Script/secure procedure to assign TPO/Recruiter group (no public endpoint).

## DB design / access patterns
- **User:** `PK=USER#<userId> SK=PROFILE`, attrs: cognitoSub, email, role, status, createdAt.
- **Lookup:** GSI by cognitoSub/email (or dedicated lookup items).
- **StudentProfile shell:** `PK=USER#<userId> SK=STUDENT_PROFILE`.
- **AuditEvent:** record role assignment/admin bootstrap actions.

## AWS services / configuration
- Lambda authorizer or JWT verification in middleware.
- DynamoDB conditional put for first-time user creation.
- SAM IAM permissions for Get/Put/Query.

## API endpoints
- `GET /v1/health` (public)
- `GET /v1/me` (auth)
- `PATCH /v1/me` (auth)

## Web implementation
- API client includes token.
- On login success call `/v1/me`; route by role.

## Mobile implementation
- Same `/v1/me` bootstrap and role-aware navigation.

## Tests
- Unit: JWT claim parsing/role mapping.
- Unit: RBAC helpers deny/allow.
- Integration: new user auto-provisioned once.
- Integration: missing/invalid token => 401.
- Integration: wrong role => 403.

## Security / RBAC checks
- Deny by default.
- Prevent client-supplied role from overriding Cognito/backend role.
- No endpoint trusts userId from body when token identity is available.

## Observability
- Log auth failures (no sensitive token data).
- Correlation ID on all requests.

## Documentation / task log updates
- Update API docs for `/v1/me`.
- Document role bootstrap procedure.

## Acceptance criteria
- Valid token can call `/v1/me`.
- Invalid token gets 401.
- First login creates User record once.
- Role escalation is impossible through public API.

## Manual verification checklist
- [ ] Login then call `/v1/me`.
- [ ] Repeat login does not duplicate user.
- [ ] Student token cannot access TPO-only test route.

## Suggested git commit
```bash
git add .
git commit -m "feat: add backend auth middleware and user provisioning"
```
