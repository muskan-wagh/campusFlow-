# Task 2.3 — Web auth UX (Next.js)

**Phase:** 1 — Authentication & user management  
**Depends on:** Task 2.2  
**Blocks:** Web feature screens

## Goal / business purpose
Provide a real, usable web login flow for all three roles using Cognito email OTP.

## User experience impact
- Users can sign in, verify OTP, see loading/error states, and land on role-appropriate dashboard shell.
- Session persists safely and logout works.

## Prerequisites / setup
- Tasks 2.1-2.2 complete.
- Next.js app scaffold from Task 1.1.
- Cognito web client ID/config in env.

## Step-by-step implementation
1. **Auth pages**
   - `/login`: email input, send OTP.
   - `/verify-otp`: OTP input, verify, resend, change email.
   - Auth error states: invalid code, expired code, network error.
2. **Session handling**
   - Store tokens securely (prefer httpOnly cookie/BFF pattern if used; otherwise documented secure client approach).
   - Refresh/restore session on reload.
   - Logout clears session.
3. **Role-aware routing**
   - After `/v1/me`, route to `/student`, `/tpo`, or `/recruiter` dashboard shell.
   - Guard protected routes (UX) + handle 401/403.
4. **Layout/components**
   - Reusable form, button, alert, loading, empty state components.
   - Accessible labels, keyboard support, focus states.

## DB design / access patterns
- No direct DB access. Uses `/v1/me`.

## AWS services / configuration
- Cognito User Pool/App Client.
- API Gateway `/v1/me`.

## API endpoints
- `GET /v1/me`
- `PATCH /v1/me` (optional profile basics)

## Web implementation
- Next.js App Router pages/layouts.
- API client with auth interceptor.
- Role-based nav shell with placeholders for future modules.

## Mobile implementation
- Parity only; actual mobile UI in Task 2.4.

## Tests
- Component tests: login form validation.
- E2E smoke: login page renders, invalid email blocked.
- Integration/manual: real OTP flow.

## Security / RBAC checks
- Do not expose role-switch UI.
- Handle token expiry gracefully.
- Never log OTP/tokens.

## Observability
- Client error logging (no PII/secrets).

## Documentation / task log updates
- Update `docs/run-local.md` with web env vars.
- Add screenshots/manual test notes in task log.

## Acceptance criteria
- Real OTP login works on web.
- Role-based redirect works.
- Logout works.
- Protected pages redirect unauthenticated users.

## Manual verification checklist
- [ ] Student login lands on student shell.
- [ ] TPO login lands on TPO shell.
- [ ] Invalid OTP shows friendly error.
- [ ] Refresh keeps session.

## Suggested git commit
```bash
git add .
git commit -m "feat(web): add cognito otp login and role-based routing"
```
