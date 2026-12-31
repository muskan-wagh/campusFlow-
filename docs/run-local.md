# Running CampusFlow (production AWS, no local backend)

CampusFlow is production-AWS-only. There is no in-memory backend, no `local-*`
token and no on-screen OTP fallback. The web and mobile apps talk to the deployed
API and authenticate with real Cognito email OTP.

## 1. Configure environment

Copy the package `.env.example` files and fill values from the `campusflow-dev`
stack outputs:

```bash
cp frontend-web/.env.example frontend-web/.env.local
cp frontend-mobile/.env.example frontend-mobile/.env
```

Required values:

- `NEXT_PUBLIC_API_BASE_URL` / `EXPO_PUBLIC_API_BASE_URL` — `HealthApiUrl` with
  `/health` removed (currently `https://xhumrbnb55.execute-api.ap-southeast-2.amazonaws.com/dev/v1`).
- `NEXT_PUBLIC_COGNITO_USER_POOL_ID` / `EXPO_PUBLIC_COGNITO_USER_POOL_ID` — stack output `CognitoUserPoolId`.
- `NEXT_PUBLIC_COGNITO_CLIENT_ID` — stack output `CognitoWebClientId`.
- `EXPO_PUBLIC_COGNITO_CLIENT_ID` — stack output `CognitoMobileClientId`.
- `NEXT_PUBLIC_WS_ENDPOINT` — stack output `WebSocketEndpoint`.

## 2. Start the clients

```bash
pnpm install
pnpm dev:web      # http://localhost:3000
pnpm dev:mobile   # Expo
```

## 3. Sign in

1. Enter your email and select a role on `/login` (or `/signup` for a new user).
2. Cognito emails a 6-digit OTP using its default sender.
3. Enter the code on `/verify-otp`; the app stores the Cognito access/ID/refresh
   tokens and routes to your role dashboard.

Incorrect, expired and reused OTPs are rejected by Cognito. No OTP is ever
displayed in the UI.

## 4. Backend work (AWS)

There is no local HTTP backend. For direct API testing use the deployed API with
a real Cognito token, or invoke a Lambda with `sam local invoke` against a
`.env` configured with the stack values. `pnpm seed:demo` writes demo data to
DynamoDB and needs AWS credentials; Cognito users must exist for those accounts
to sign in.

See `docs/deployment.md`, `docs/postman/MANUAL-TESTING-GUIDE.md`.
