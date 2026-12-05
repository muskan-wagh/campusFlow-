# Cognito verification checklist

Existing resources (do not recreate):

| Item | Value |
|---|---|
| Region | `ap-southeast-2` (Sydney) |
| User Pool | `ap-southeast-2_zw9E6Z13B` |
| Web app client | `4b8civ9f1e403i2ntprfq73r5v` |
| Mobile app client | `1ojrtiqjd91e4ge4iv6mj8vf8d` |
| Account | `245530645972` |

## What the code actually uses

- Web and mobile call Cognito directly with `InitiateAuth` (`AuthFlow:
  USER_AUTH`, `PREFERRED_CHALLENGE: EMAIL_OTP`) and `RespondToAuthChallenge`
  (`ChallengeName: EMAIL_OTP`, `EMAIL_OTP_CODE`).
- There is no hosted-UI/OAuth redirect, so **callback URLs are not required for
  the current flow**. They matter only if the Hosted UI or social login is added
  later (recommended values below).
- The backend verifies access/id tokens: signature via the pool JWKS, issuer
  `https://cognito-idp.ap-southeast-2.amazonaws.com/ap-southeast-2_zw9E6Z13B`,
  `token_use` in {access, id}, `client_id` in {web, mobile}, and `sub`.
- Role comes only from `cognito:groups` (`STUDENT`, `TPO`, `RECRUITER`);
  self-signup defaults to STUDENT.

## What remains to verify

| # | Setting | Why it matters | Expected |
|---|---|---|---|
| 1 | Email OTP sign-in enabled (ESSENTIALS / USER_AUTH flow) | Login fails without it | Enabled |
| 2 | `ALLOW_USER_AUTH` in ExplicitAuthFlows **on both clients** | `InitiateAuth USER_AUTH` is rejected otherwise | Present |
| 3 | `ALLOW_REFRESH_TOKEN_AUTH` | Refresh after access-token expiry | Present |
| 4 | No client secret on web and mobile clients | Browser/mobile cannot keep a secret | GenerateSecret = false |
| 5 | Groups `STUDENT`, `TPO`, `RECRUITER` exist | Role mapping | All three exist |
| 6 | Test users are in the right group | Role-based dashboards | One user per role |
| 7 | Email delivery for OTP | Codes must arrive | Sender configured, address can receive |
| 8 | Callback/logout URLs (only for hosted UI) | Future OAuth | `http://localhost:3000/...` + deployed origin |
| 9 | Token validity | Refresh testing | Access/id ~60 min, refresh 30 days |
| 10 | Self-signup | Student onboarding | Allowed (or admin-created users) |

## Console navigation (ap-southeast-2)

1. Cognito → **User pools** → `ap-southeast-2_zw9E6Z13B`.
2. **Sign-in experience** tab: confirm passwordless / email OTP is enabled
   (USER_AUTH with EMAIL_OTP). If the pool uses a different flow, enable email
   OTP here.
3. **App clients** (left menu or Authentication → App clients):
   - open the web client `4b8civ9f1e403i2ntprfq73r5v` → check auth flows
     (ALLOW_USER_AUTH, ALLOW_REFRESH_TOKEN_AUTH), no secret, token expiries;
   - repeat for mobile `1ojrtiqjd91e4ge4iv6mj8vf8d`.
4. **Groups** tab: confirm `STUDENT`, `TPO`, `RECRUITER`.
5. **Users** tab: confirm your test users exist and "Add user to group" has
   been used for each role.
6. **Authentication → Message delivery** (or Messaging): confirm the email
   sender and OTP message can reach your inbox.

## CLI alternative (after attaching the read-only IAM policy)

```bash
AWS_PROFILE=campusflow ./scripts/aws-inspect.sh
```

This prints the pool attributes, both clients' auth flows and the groups.

## Sign-in / refresh / logout / unauthorized testing

Once the pool is verified:

1. `pnpm dev:backend` and `pnpm dev:web` (backend must run in Cognito mode with
   the pool env vars for real tokens; the local dev token mode is only for
   in-memory testing).
2. Open http://localhost:3000/login, request a code, verify it.
3. Student → drives; TPO → drives/analytics; Recruiter → assigned drives.
4. Refresh the page (session restore), then Sign out (tokens cleared, redirect to
   /login).
5. Unauthorized: visit `/dashboard/tpo` while signed in as a student (redirected),
   and call the API without a token (401) or with another role (403 - covered by
   automated tests).

Do not create a second User Pool or duplicate app clients.
