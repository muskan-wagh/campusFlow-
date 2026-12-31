# Security, RBAC & Authorization Baseline (Task 1.2)

> **Updated 2026-12-18:** CampusFlow is now production-AWS-only. Local `local-*` tokens, the on-screen Local OTP and the in-memory backend were removed. The `campusflow-dev` stack now declares DynamoDB, Cognito, S3 and SES (existing resources were imported, preserving data and users). Content below marked *historical* describes the former local/demo build.


This document defines **who can do what** in CampusFlow. It is design/baseline only (no auth implementation in Task 1.2).

## 1) Roles

CampusFlow has exactly three application roles:

| Role | Description | Typical users |
|---|---|---|
| `STUDENT` | Applies to placement drives and tracks own placement journey | College students |
| `TPO` | Institution placement admin; manages drives, recruiters, oversight, analytics, audit | Training & Placement Officer/staff |
| `RECRUITER` | Manages assigned company drives, applicants, interviews, offers | Company hiring representatives |

**Role source of truth (planned):** Cognito group/claim + backend User record. Backend authorization always uses verified server-side role; client role is for UX only.

## 2) Role provisioning

| Role | How provisioned | Who can provision | Notes |
|---|---|---|---|
| `STUDENT` | Default role on first successful self-signup/login | System (backend provisioning) | Only role assignable through public signup flow |
| `TPO` | Admin/bootstrap process (seed script, secure admin command, or controlled Cognito group assignment) | Platform/bootstrap admin only | Never self-assignable |
| `RECRUITER` | Created/invited by TPO; role assigned by backend/admin process | TPO (business action) + backend/system (actual role assignment) | Recruiter must be linked to company/recruiter profile |

### Provisioning rules
- New public users are created as `STUDENT` by default.
- TPO/RECRUITER roles are assigned only by trusted server-side/admin flows.
- Role changes are audited (`ROLE_ASSIGNED`, `ROLE_REVOKED`, `USER_DEACTIVATED`).
- Deactivated users cannot access protected APIs even with a valid token.

## 3) Privilege escalation prevention

- **No self-role assignment:** API never accepts `role` from client for self-profile creation/update.
- **No role in untrusted input:** role comes from verified identity mapping (Cognito groups/claims + DB user record).
- **Server-side enforcement:** every protected endpoint checks role/ownership/assignment after JWT verification.
- **Deny by default:** missing permission => `403 FORBIDDEN`.
- **Admin actions restricted:** only TPO can perform TPO admin operations.
- **Recruiter scope restricted:** recruiter permissions apply only to assigned drives/resources.
- **Token != authorization:** a valid JWT only proves identity; authorization is a separate check.
- **Audit role changes:** all privileged role assignments/removals logged.
- **Least privilege IAM (infra later):** Lambda roles only get required AWS permissions.

## 4) Role-permission matrix

Legend: ✅ allowed, ❌ denied, ⚠️ allowed with ownership/assignment/scope constraint.

| Capability | STUDENT | TPO | RECRUITER |
|---|---:|---:|---:|
| Login via email OTP | ✅ | ✅ | ✅ |
| View/update own profile | ✅ | ⚠️ own admin profile only | ⚠️ own recruiter profile only |
| View own applications | ✅ | ❌ (not as student; TPO uses admin views) | ❌ |
| View all students (institution) | ❌ | ✅ | ❌ |
| View student profile for assigned application | ❌ | ✅ | ⚠️ assigned drive/applicant only |
| Create/edit/publish/archive placement drive | ❌ | ✅ | ❌ |
| View published eligible drives | ✅ | ✅ | ⚠️ assigned/company drives as permitted |
| View draft drives | ❌ | ✅ | ❌ |
| Assign recruiter to drive | ❌ | ✅ | ❌ |
| Check eligibility | ✅ (self) | ⚠️ admin/support use if implemented | ❌ |
| Apply to drive | ✅ (self, eligible, non-duplicate) | ❌ | ❌ |
| View applications for a drive | ❌ | ✅ | ⚠️ assigned drive only |
| Update application status (valid transitions only) | ❌ | ⚠️ limited/admin override only if explicitly allowed + audited | ⚠️ assigned drive only |
| Schedule/update interview rounds | ❌ | ⚠️ admin oversight if allowed | ⚠️ assigned drive only |
| Issue offer / upload offer letter | ❌ | ⚠️ admin oversight if allowed | ⚠️ assigned drive only |
| Download own offer letter | ✅ (own only) | ❌ | ❌ |
| Download student resume/offer as authorized reviewer | ❌ | ✅ (authorized institutional role) | ⚠️ assigned applicant only |
| Manage recruiters/companies | ❌ | ✅ | ❌ |
| View analytics dashboard | ❌ | ✅ | ⚠️ own assigned-drive stats only |
| View audit logs | ❌ | ✅ | ❌ |
| Create payment order (own workshop/event) | ✅ (self) | ⚠️ if same user context | ⚠️ if same user context |
| View own payments | ✅ | ⚠️ own only | ⚠️ own only |
| Trigger/approve refund (admin flow) | ❌ | ✅ | ❌ |
| Receive own notifications | ✅ | ✅ | ✅ |

## 5) Resource ownership & authorization rules

### Ownership types
- **Self-owned:** resource belongs to authenticated user (`studentId == actorUserId`).
- **Assignment-owned:** recruiter can access resource only if assigned to the drive/company context.
- **Institution-admin:** TPO can access institution placement resources.
- **Public-authenticated:** any authenticated role may access non-sensitive own-context endpoints (e.g., `/v1/me`).

### Resource rules

| Resource | Read | Write/Update | Notes |
|---|---|---|---|
| User (`/me`) | Owner only | Owner limited fields; role/status by admin system only | No self role escalation |
| StudentProfile | Owner student; TPO; assigned recruiter for applicant review | Owner student only | Recruiter/TPO read is scoped |
| Resume FileMetadata/S3 object | Owner student; TPO; assigned recruiter | Owner student upload/replace | Presigned URL issued only after authz |
| Company | TPO; assigned recruiter (limited) | TPO only |  |
| PlacementDrive | TPO all; STUDENT published only; RECRUITER assigned only | TPO only | Drafts never visible to students |
| Application | Student owner; TPO; assigned recruiter | Create: student only. Status/actions: recruiter assigned/TPO per rule | Unique by student+drive |
| InterviewRound | Student owner (read); TPO; assigned recruiter | TPO/recruiter assigned |  |
| Offer | Student owner (read/download); TPO; assigned recruiter | TPO/recruiter assigned | Offer file private |
| Notification | Owner only | Owner mark-read only |  |
| AuditEvent | TPO only | System only (append-only) | No update/delete API |
| Payment/Refund | Owner (own payments); TPO for admin/refund views | Create: owner. Verify/webhook: system/backend. Refund: TPO/admin backend flow | Backend-verified only |

### Authorization decision order (middleware)
1. **Authenticate** (valid JWT) -> else 401.
2. **Load user context** (user record, role, active status) -> else 401/403.
3. **Check role permission** for action -> else 403.
4. **Check resource ownership/assignment/scope** -> else 403/404 (do not leak existence when appropriate).
5. **Validate input/business rules** -> else 400/409/422.
6. **Execute** and audit.

## 6) API-level authorization examples

- `POST /v1/drives` -> `TPO` only.
- `POST /v1/drives/{driveId}/applications` -> `STUDENT` only + eligibility + not duplicate + drive open.
- `GET /v1/drives/{driveId}/applications` -> `TPO` or assigned `RECRUITER`.
- `POST /v1/applications/{id}/shortlist` -> assigned `RECRUITER` (or authorized TPO if explicitly enabled) + valid transition.
- `GET /v1/files/{fileId}/download-url` -> owner/assigned reviewer/TPO based on file type.
- `GET /v1/admin/audit-events` -> `TPO` only.

## 7) Known limitations (Task 1.2)

- No actual JWT verification/Cognito integration implemented yet (Task 2.x).
- No database-backed policy checks implemented yet.
- No business endpoints implemented yet.
- This is a baseline contract; task implementation must follow and update it when needed.
