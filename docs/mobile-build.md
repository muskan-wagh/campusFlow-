# Android APK build (EAS) - readiness

The Expo project is already linked and configured:

| Item | Value |
|---|---|
| Expo project id | `7daed004-18dc-497d-a217-518dafc305d7` (in `frontend-mobile/app.json`) |
| EAS owner | `muskan16waghs-team` |
| EAS CLI required | `>= 28.1.1` (`frontend-mobile/eas.json`) |
| Preview profile | `preview` → `distribution: internal`, **Android `buildType: apk`** |
| Production profile | `production` → `autoIncrement: true` (AAB) |

## Build command (preview APK)

```bash
cd frontend-mobile
npx eas-cli@latest login          # your Expo account
npx eas-cli@latest build -p android --profile preview
```

The APK link is printed when the build finishes (also visible at
expo.dev → project → Builds). No APK has been built in this environment.
The EAS CLI is already authenticated as `muskan16wagh`; check the remaining
free-plan build quota on expo.dev before starting, and do not add a payment
method without approval.

**Before building:** `frontend-mobile/app.json` has no `android.package` yet.
EAS requires it (proposed: `com.campusflow.app`) - confirm the package name
first. The build also needs the `EXPO_PUBLIC_*` values below; without them the
APK would fall back to localhost.

## Environment variables for the mobile build

`EXPO_PUBLIC_*` values are inlined at build time, and **`frontend-mobile/.env`
is not uploaded to EAS**. Define them for the build (EAS dashboard → Project →
Environment variables, or `eas.json` `build.preview.env`):

| Variable | Value |
|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | `https://<api-id>.execute-api.ap-southeast-2.amazonaws.com/dev/v1` (must be HTTPS) |
| `EXPO_PUBLIC_COGNITO_REGION` | `ap-southeast-2` |
| `EXPO_PUBLIC_COGNITO_USER_POOL_ID` | `ap-southeast-2_zw9E6Z13B` |
| `EXPO_PUBLIC_COGNITO_CLIENT_ID` | `1ojrtiqjd91e4ge4iv6mj8vf8d` (mobile client) |

## Can the app use the eventual HTTPS API URL?

Yes. `frontend-mobile/src/api.ts` reads `EXPO_PUBLIC_API_BASE_URL` and uses it
for every request; the Cognito client id is read from
`EXPO_PUBLIC_COGNITO_CLIENT_ID`. Two practical notes:

1. **HTTPS is required.** Android release builds block cleartext HTTP, so
   `http://localhost:4000` works only in development tooling - the preview APK
   must point at the deployed HTTPS API.
2. The API URL does not exist until the backend is deployed (Phase 7, awaiting
   approval), so the APK build should wait for it - or be built now for UI
   verification and rebuilt later with the real URL.

## Pre-build checks

```bash
pnpm --filter frontend-mobile typecheck
pnpm --filter frontend-mobile test
```
