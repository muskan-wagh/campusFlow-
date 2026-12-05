# Vercel deployment preparation (web)

The Next.js app in `frontend-web/` is ready for Vercel. **Nothing has been
deployed.** Deploy only after the backend has a public HTTPS API URL.

## Project settings

| Setting | Value |
|---|---|
| Framework preset | Next.js (auto-detected) |
| Root directory | `frontend-web` |
| Build command | `pnpm build` (or default `next build`) |
| Output | `.next` (default) |
| Node.js version | 20.x or 22.x |
| Install command | `pnpm install` (from the repo root because of the workspace) |

If Vercel builds from the monorepo root, keep the root as the repository root
and set the root directory to `frontend-web`; the `@campusflow/contracts`
workspace package is resolved by pnpm from the repo root.

## Required production environment variables

Set these in Vercel → Project → Settings → Environment Variables (Production),
then redeploy. `NEXT_PUBLIC_*` values are inlined at build time.

| Variable | Example / source | Required |
|---|---|---|
| `NEXT_PUBLIC_APP_NAME` | `CampusFlow` | Recommended |
| `NEXT_PUBLIC_API_BASE_URL` | `https://<api-id>.execute-api.ap-southeast-2.amazonaws.com/dev/v1` | **Yes** (must be HTTPS, not localhost) |
| `NEXT_PUBLIC_COGNITO_REGION` | `ap-southeast-2` | **Yes** |
| `NEXT_PUBLIC_COGNITO_USER_POOL_ID` | `ap-southeast-2_zw9E6Z13B` | **Yes** |
| `NEXT_PUBLIC_COGNITO_CLIENT_ID` | `4b8civ9f1e403i2ntprfq73r5v` | **Yes** |
| `NEXT_PUBLIC_WS_ENDPOINT` | `wss://<ws-api-id>.execute-api.ap-southeast-2.amazonaws.com/dev` | Optional (realtime bell) |

`NEXT_PUBLIC_*` values are public by design (pool id, client id, API URL); never
put secrets in them. Razorpay secrets, webhook secrets and AWS credentials stay
on the backend.

The app validates the API base at runtime: a production build pointing at
`localhost` or plain HTTP logs an explicit console warning
(`frontend-web/src/lib/api-base.ts`).

Authentication uses Cognito's `USER_AUTH` + `EMAIL_OTP` flow directly from the
browser, so no callback/redirect URL is required for the current login. Callback
URLs would only matter if a hosted UI/OAuth flow is added later.

Note: the Vercel Hobby plan is intended for non-commercial projects. This is a
placement SaaS/assessment project - confirm the plan terms before relying on
the free tier; do not upgrade without approval.

## Production CORS

The API Gateway CORS allowlist and the S3 bucket CORS must include the Vercel
origin once it exists, e.g. `https://campusflow.vercel.app`:

- SAM parameter `CorsAllowedOrigins` (comma-separated) → redeploy the backend
  (requires approval).
- S3 bucket CORS (ap-southeast-2): allow `GET, PUT, HEAD` from the Vercel origin
  for presigned resume/offer uploads and downloads.

Until the backend is deployed with that origin, the hosted site cannot call the
API or upload files.

## Deployment steps (after the API URL exists)

```bash
# 1. From the repo root, verify the build with production env values:
cd frontend-web
NEXT_PUBLIC_API_BASE_URL=https://<api>/v1 \
NEXT_PUBLIC_COGNITO_REGION=ap-southeast-2 \
NEXT_PUBLIC_COGNITO_USER_POOL_ID=ap-southeast-2_zw9E6Z13B \
NEXT_PUBLIC_COGNITO_CLIENT_ID=4b8civ9f1e403i2ntprfq73r5v \
pnpm build

# 2. Deploy with the Vercel CLI (or connect the GitHub repo in the Vercel dashboard):
npx vercel --cwd frontend-web
```

Never point the production site at `localhost`.
