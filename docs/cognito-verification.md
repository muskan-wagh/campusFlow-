# Cognito verification (email OTP)

Existing resources (do not recreate):

| Item | Value |
|---|---|
| Region | `ap-southeast-2` (Sydney) |
| User Pool | `ap-southeast-2_zw9E6Z13B` (`CampusFlow`) |
| Web app client | `4b8civ9f1e403i2ntprfq73r5v` (`CampusFlow-Web`) |
| Mobile app client | `1ojrtiqjd91e4ge4iv6mj8vf8d` (`CampusFlow-Mobile`) |
| Account | `245530645972` |

## Verified read-only (2026-12-05)

| Setting | Result |
|---|---|
| Pool tier | `ESSENTIALS` |
| Username attribute | `email` (case-insensitive) |
| First auth factors | `PASSWORD`, `EMAIL_OTP` |
| Email verification | Auto-verified |
| Self-registration | Enabled (`AllowAdminCreateUserOnly: false`) |
| MFA | Off |
| Email sender | `COGNITO_DEFAULT` (since 2026-12-08; previously `DEVELOPER` via SES) |
| Deletion protection | Active |
| Groups | `STUDENT`, `TPO`, `RECRUITER` |
| Users | **0** |
| Web/mobile clients | `ALLOW_USER_AUTH`, `ALLOW_REFRESH_TOKEN_AUTH`, `ALLOW_USER_SRP_AUTH`; **no client secret** |
| Callback URLs | `https://d84l1y8p4kdic.cloudfront.net` (not used by the current OTP flow) |

A third app client `7l5mcb8k94dqdfro9aednvon13` (`CampusFlow`) also exists. The
backend only allows the web and mobile client ids, so tokens from it are
rejected. Leave it alone unless a cleanup is approved.

## How the app authenticates

- Web (`frontend-web/src/lib/auth.ts`) and mobile (`frontend-mobile/src/auth.ts`)
  call Cognito directly:
  - `InitiateAuth` with `AuthFlow: USER_AUTH`, `PREFERRED_CHALLENGE: EMAIL_OTP`
  - `RespondToAuthChallenge` with `ChallengeName: EMAIL_OTP`, `EMAIL_OTP_CODE`
  - `InitiateAuth` with `AuthFlow: REFRESH_TOKEN_AUTH` when the access token is
    close to expiry (web/mobile `getValidAccessToken`)
- If Cognito reports `UserNotFoundException`, the client calls `SignUp`
  (self-registration; the backend maps a user without a role group to
  `STUDENT`). Self-registered users are `UNCONFIRMED`, so the app then asks for
  the confirmation code Cognito emailed and calls `ConfirmSignUp`; the
  confirmation session is exchanged for tokens with `InitiateAuth`
  (`USER_AUTH` + `Session`), or a fresh `EMAIL_OTP` challenge is requested when
  no session is returned. An already-existing unconfirmed account gets a new
  confirmation code via `ResendConfirmationCode`.
- **New users must be self-registered before an OTP can be sent.** When the app
  client has `PreventUserExistenceErrors=ENABLED` (the console default, and the
  setting on `CampusFlow-Web`), `InitiateAuth` with `USER_AUTH` answers an
  unknown email with a *simulated* EMAIL_OTP challenge that even includes a
  valid-looking `Session` — no account is created and no email is sent. A
  session-less check is therefore not enough. The web/mobile clients call
  `SignUp` first: it creates the account and emails a confirmation code for a
  new email, and reliably returns `UsernameExistsException` for an existing one
  (then `InitiateAuth` sends the real sign-in OTP). The "Resend code" button is
  challenge-aware: it resends a sign-up confirmation code while the account is
  unconfirmed and requests a fresh EMAIL_OTP challenge once it is confirmed.
- The backend (`backend/src/auth/jwt.ts`) verifies the token against the pool
  JWKS, pins the issuer, checks `token_use`, allows only the two client ids and
  reads roles exclusively from `cognito:groups`.
- There is no hosted UI/OAuth redirect, so callback URLs are not required today.
- Cognito delivers OTP email with `EmailSendingAccount=COGNITO_DEFAULT`
  (changed 2026-12-08). SES was in the sandbox, so a `DEVELOPER` identity could
  only send to verified recipients and real new users never got a code.
  Cognito's default sender works for any recipient (about 50 emails/day).
  Previous config (rollback snapshot:
  `/tmp/opencode/campusflow-userpool-before-2026-12-08.json`) used
  `muskanwagh1608@gmail.com` as the SES sender.

## Console permission warnings (harmless for email OTP)

The Cognito console's **Authentication methods** page shows
"Failed to get AWS End User Messaging SMS account attributes" and
"Failed to get SNS sandbox status for account" when the signed-in IAM identity
lacks `sms-voice:DescribeAccountAttributes` and
`sns:GetSMSSandboxAccountStatus` (both are read-only and included in the
`AmazonCognitoPowerUser` managed policy). These calls only render SMS settings;
email OTP sign-in does not use them. Grant those two read actions only if the
console warnings need to disappear - no SMS configuration is required.

## Known gaps

- **One test user**: `muskanwagh1608@gmail.com` (CONFIRMED) was created to test
  OTP delivery. Login/OTP confirmation itself was not completed — the code was
  never submitted back to Cognito.
- The TPO/RECRUITER groups must be assigned manually in the Cognito console
  (there is no in-app group-management API).
- OTP email now uses `COGNITO_DEFAULT` so arbitrary new recipients get codes
  (about 50/day). SES itself remains in the sandbox (`ProductionAccessEnabled=
  false`) and is only used by the separate, disabled notification path.
  Verified SES identities (not needed for OTP): `muskanwagh1608@gmail.com`,
  `noreplayhirestack@gmail.com`. Request SES production access before enabling
  backend email notifications for real users.
- Access/id tokens are not revoked on logout (the client only clears local
  tokens); they stay valid until expiry (~1 hour).

## Manual checklist - one user per role

Do this in the console (create users / assign groups) and then in the apps:

1. Create or sign up `student@…`, `tpo@…`, `recruiter@…` with real inboxes.
2. Assign `STUDENT`, `TPO`, `RECRUITER` groups respectively.
3. Web (`http://localhost:3000/login` or the deployed URL):
   - request a code, confirm it arrives
   - enter a **wrong** code → friendly "incorrect" error
   - enter an **expired** code → friendly "expired" error
   - enter the correct code → dashboard matches the role
   - reload the page → session restored
   - sign out → redirected to `/login`, tokens cleared
4. Mobile (Expo Go/dev build):
   - same OTP flow with the mobile client id
   - force-close/reopen → session restored from SecureStore
5. Authorization smoke test: a student opening `/dashboard/tpo` is redirected;
   `/v1/me` without a token returns 401.

Do not create a second User Pool or duplicate app clients.

## Console navigation (ap-southeast-2)

1. Cognito → User pools → `ap-southeast-2_zw9E6Z13B`.
2. **Sign-in experience**: email OTP + password.
3. **App clients**: web/mobile clients (no secrets).
4. **Groups**: `STUDENT`, `TPO`, `RECRUITER`.
5. **Users**: create test users and add them to groups.
6. **Messaging**: sender/quota for OTP email.
