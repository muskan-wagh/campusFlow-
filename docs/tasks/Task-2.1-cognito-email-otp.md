# Task 2.1 — Cognito email OTP setup

**Phase:** 1 — Authentication & user management  
**Depends on:** Task 1.4  
**Blocks:** Tasks 2.2-2.4

## Goal / business purpose
Enable real authentication using AWS Cognito email OTP. This is a company/PRD requirement and the entry point for all role-based workflows.

## User experience impact
- Student/TPO/Recruiter enters email, receives real OTP, verifies, and enters CampusFlow.
- Clear expired/invalid OTP handling.

## Prerequisites / setup
- Deployed SAM baseline (Task 1.4).
- AWS Cognito permissions.
- Verified SES/email configuration as required for Cognito email delivery in chosen region/mode.
- Decision: Cognito groups for roles (`STUDENT`, `TPO`, `RECRUITER`).

## Step-by-step implementation
1. **Add Cognito User Pool in SAM**
   - Email as sign-in alias.
   - Email OTP/passwordless flow as chosen (document exact Cognito setting used).
   - App client(s) for web and mobile (no secret for public clients).
   - Configure token expiration and callback/logout URLs for web.
2. **Configure groups/roles**
   - Create groups: `STUDENT`, `TPO`, `RECRUITER`.
   - Define bootstrap rule: TPO created by admin script/console process (not self-signup role escalation).
3. **Email delivery**
   - Configure Cognito email sender (Cognito default for dev or SES; document).
   - Ensure OTP emails deliver to real inbox.
4. **Outputs/params**
   - Export User Pool ID, Client IDs, region, issuer URL.
5. **Document manual setup steps**
   - Console steps if SAM cannot fully configure a setting; prefer SAM.

## DB design / access patterns
- No Cognito data in DynamoDB except mirrored user record in Task 2.2.
- Access pattern later: `getUserByCognitoSub`.

## AWS services / configuration
- **Cognito User Pool/App Client/Groups**.
- **SES/Cognito email** for OTP delivery.
- **SAM** for IaC.

## API endpoints
- None new (Cognito handles OTP). Backend will verify JWT in Task 2.2.

## Web implementation
- Add Cognito config env vars (`NEXT_PUBLIC_COGNITO_*`).
- No real UI yet (Task 2.3).

## Mobile implementation
- Add Expo Cognito config env vars.
- No real UI yet (Task 2.4).

## Tests
- Manual: sign up/sign in with real email OTP.
- Manual: invalid OTP, expired OTP, resend flow.
- Security: confirm tokens contain expected issuer/audience.

## Security / RBAC checks
- No public role-selection during signup that grants TPO/Recruiter.
- Default new public signup role = STUDENT only (if self-signup allowed).

## Observability
- Enable Cognito logging/monitoring as available; document.

## Documentation / task log updates
- Update `docs/architecture.md` auth section.
- Add `docs/run-local.md` env vars.

## Acceptance criteria
- Real OTP email received.
- User can verify OTP and obtain valid Cognito tokens.
- Groups exist for all 3 roles.

## Manual verification checklist
- [ ] OTP received in inbox.
- [ ] Valid OTP signs in.
- [ ] Invalid OTP rejected.
- [ ] Token issuer/audience match config.

## Suggested git commit
```bash
git add .
git commit -m "infra: configure cognito email otp authentication"
```
