# Task 2.4 — Mobile auth UX (Expo)

**Phase:** 1 — Authentication & user management  
**Depends on:** Task 2.2  
**Blocks:** Mobile feature screens

## Goal / business purpose
Provide native mobile OTP login using the same Cognito and backend as web.

## User experience impact
- Student can log in on Android app with real email OTP.
- Role-aware navigation prevents showing unimplemented admin actions as available.

## Prerequisites / setup
- Tasks 2.1-2.2 complete.
- Expo app scaffold.
- Expo secure storage package (`expo-secure-store`).

## Step-by-step implementation
1. **Auth screens**
   - Email entry, OTP verify, resend, error/loading states.
2. **Token storage**
   - Store tokens in secure storage.
   - Restore session on app launch.
   - Clear on logout.
3. **Navigation**
   - Auth stack + role-based app stacks.
   - Student stack primary: Dashboard, Drives, Applications, Notifications, Profile.
   - TPO/Recruiter: show only implemented screens or "available on web" placeholder (no fake actions).
4. **API bootstrap**
   - Call `/v1/me` after login.

## DB design / access patterns
- No direct DB. Uses API.

## AWS services / configuration
- Cognito app client for mobile.
- Same API Gateway backend.

## API endpoints
- `GET /v1/me`

## Web implementation
- None.

## Mobile implementation
- Expo Router/React Navigation.
- Shared types from `packages/shared`.
- Accessible inputs/buttons.

## Tests
- Manual emulator/device: real OTP login.
- Unit: auth state reducer/storage helpers.
- Smoke: app boots and restores session.

## Security / RBAC checks
- No secrets in app bundle.
- Never store OTP.
- Role from backend decides navigation.

## Observability
- Basic client error logging (dev) without sensitive data.

## Documentation / task log updates
- Mobile env setup in `docs/run-local.md`.

## Acceptance criteria
- Mobile OTP login works with same Cognito user.
- Same account can access web and mobile.
- Logout/session restore works.

## Manual verification checklist
- [ ] OTP login succeeds on Android emulator/device.
- [ ] Same user as web sees same role.
- [ ] Restart app restores session.

## Suggested git commit
```bash
git add .
git commit -m "feat(mobile): add cognito otp login and role-aware navigation"
```
