# Run CampusFlow Locally

## Prerequisites

- Node.js 20+ (tested with Node 22)
- pnpm 10+
- Expo Go app / Android emulator for mobile (optional for web-only smoke)
- AWS SAM CLI + AWS CLI (only needed for Task 1.4+ SAM validate/build/deploy workflows; **not required** for local dev)

## Install

```bash
pnpm install
```

## Run frontend web (Next.js)

```bash
pnpm dev:web
```

Default URL: `http://localhost:3000`

## Run frontend mobile (Expo)

```bash
pnpm dev:mobile
```

Then scan QR with Expo Go or press `a` for Android emulator / `w` for web.

## Run backend local placeholder

```bash
pnpm dev:backend
```

Health endpoint: `http://localhost:4000/v1/health`

Expected response (example):

```json
{
  "status": "ok",
  "service": "campusflow-api",
  "stage": "local",
  "timestamp": "2026-...",
  "requestId": "..."
}
```

Local backend logs are structured JSON lines and include `requestId`.

## Local OTP fallback (no email)

The real login OTP is sent by AWS Cognito, not by this backend. If Cognito's
email does not arrive (spam, daily quota, or an unverified sender), use the
local-only fallback:

1. Set `LOCAL_OTP_ENABLED=true` in `backend/.env` (it is already the default in
   the example file and is ignored when `AUTH_STORE=dynamodb`).
2. Set `NEXT_PUBLIC_LOCAL_OTP_ENABLED=true` in `frontend-web/.env.local` and
   restart `pnpm dev:web`.
3. Open `http://localhost:3000/login` and use the **Local OTP (no email)** card.
   The code appears on the next screen and in the backend terminal. It expires
   after 5 minutes and allows 5 attempts.

This path issues the existing `local:ROLE:email` token and is only mounted by
the local server (`backend/src/local.ts`). It is never part of the Lambda
handlers, so it does not work against a deployed API.

## Build / checks

```bash
pnpm build
pnpm typecheck
pnpm lint
pnpm test
```

## SAM baseline (Task 1.4 - prepared, no deploy/import)

Template: `infra/sam/template.yaml`

Safe local commands (no AWS deploy/import):

```bash
pnpm --filter backend build
sam validate --lint -t infra/sam/template.yaml
sam build -t infra/sam/template.yaml
```

> `sam deploy` / CloudFormation import are **blocked until explicit approval**. The DynamoDB table `CampusFlow-dev` already exists and must be imported (Retain/no-replace), not recreated.

## Environment

Copy `.env.example` values into package-specific env files when needed.

- Web: `frontend-web/.env.local`
- Mobile: `frontend-mobile/.env`
- Backend: `backend/.env` (local only)

Do not commit real secrets.

## Resume upload (Task 3.2) local notes

- Resume endpoints are available in local backend routes (`/v1/files/resume/upload-url`, `/v1/files/resume/complete`, `/v1/files/{fileId}/download-url`).
- Real presigned URL generation/HeadObject checks require AWS credentials and the existing manual S3 bucket configuration:
  - `DOCUMENTS_BUCKET_NAME=campusflow-dev-documents-muskan`
  - `DOCUMENTS_BUCKET_REGION=ap-southeast-2` (Sydney)
- DynamoDB, Cognito and S3 are all in `ap-southeast-2` (Sydney); `AWS_REGION` defaults to `ap-southeast-2`.
- Do not create/modify AWS resources from local dev; bucket/CORS/IAM are manual/infra concerns.
