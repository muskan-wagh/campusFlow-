# CampusFlow Deployment (SAM Baseline)

> Status: **Task 1.4 prepared, NOT deployed/imported**. No AWS resources were deployed or imported by the agent. The existing DynamoDB table `CampusFlow-dev` must be preserved.

## Prerequisites

- AWS CLI configured (credentials/SSO) for the target account
- AWS SAM CLI installed
- Node.js 20+ and pnpm installed
- Region: `ap-south-1`

Verify:

```bash
aws --version
sam --version
node --version
pnpm --version
```

## Safety rules (mandatory)

- **Do not recreate, delete, or replace** the existing DynamoDB table `CampusFlow-dev`.
- **Do not deploy or import** without explicit approval.
- The SAM template defines `CampusFlowTable` for **CloudFormation resource import only** (`DeletionPolicy: Retain`, `UpdateReplacePolicy: Retain`).
- Never run `sam sync` against this stack before the import plan is reviewed.
- No secrets in templates, params, or git. Use SSM Parameter Store / Secrets Manager for secrets (Razorpay later).

## Existing manual DynamoDB table (must match template)

| Setting | Value |
|---|---|
| Table name | `CampusFlow-dev` |
| Region | `ap-south-1` |
| Partition key | `PK` (String) |
| Sort key | `SK` (String) |
| Billing mode | On-demand |
| TTL | `ttl` (enabled) |
| GSI1 | `GSI1PK` / `GSI1SK`, projection ALL, ACTIVE |
| GSI2 | `GSI2PK` / `GSI2SK`, projection ALL, ACTIVE |
| Streams | `NEW_AND_OLD_IMAGES` (enabled) |

## Baseline resources in template (`infra/sam/template.yaml`)

- HTTP API Gateway (API Gateway v2) with CORS
- Lambda `GET /v1/health` (Node.js 20, arm64, esbuild bundle)
- CloudWatch log group for health Lambda (14-day retention)
- CloudWatch alarms: Lambda errors, Lambda throttles, API 5xx
- S3 private documents bucket (block public access, SSE-S3, versioning, CORS for presigned uploads)
- DynamoDB single-table resource definition (import-ready; matches existing table)

## Validate / build (safe, no AWS changes)

From repo root:

```bash
pnpm --filter backend build
sam validate --lint -t infra/sam/template.yaml
sam build -t infra/sam/template.yaml
```

Expected: template validates and build artifacts are produced under `.aws-sam/`.

## Deploy (BLOCKED until explicit approval + DynamoDB import)

The health function and supporting resources can only be deployed safely after the existing DynamoDB table is imported into the stack (or the template is temporarily adjusted with an approved plan). **Do not run deploy blindly.**

### Approved import + deploy plan (future, explicit approval required)

1. Confirm the real table properties still match `infra/sam/template.yaml` exactly.
2. Create an import change set for `CampusFlowTable` (resource identifier: `TableName=CampusFlow-dev`).
3. Execute import; verify stack reaches a stable state.
4. Run drift detection on the imported table resource.
5. Deploy remaining baseline resources:

```bash
sam deploy --config-file infra/sam/samconfig.toml --config-env dev
```

6. Smoke test:

```bash
curl -sS "<HealthApiUrl>"
```

Expected response shape:

```json
{
  "status": "ok",
  "service": "campusflow-api",
  "stage": "dev",
  "timestamp": "2026-...",
  "requestId": "..."
}
```

## Observability

- Structured JSON logs from Lambda (`timestamp`, `level`, `message`, `service`, `stage`, `requestId`).
- Request correlation: API Gateway request ID is used as `requestId` (also returned in `x-request-id` header).
- CloudWatch alarms (dev baseline): health Lambda Errors/Throttles, HTTP API 5xx.
- Dashboard naming convention (when created): `${AppName}-${Stage}-ops` (e.g. `CampusFlow-dev-ops`).

## Environment variables

### Web (`frontend-web/.env.local`)

```env
NEXT_PUBLIC_APP_NAME=CampusFlow
NEXT_PUBLIC_API_BASE_URL=https://<api-id>.execute-api.ap-south-1.amazonaws.com/dev/v1
```

### Mobile (`frontend-mobile/.env`)

```env
EXPO_PUBLIC_APP_NAME=CampusFlow
EXPO_PUBLIC_API_BASE_URL=https://<api-id>.execute-api.ap-south-1.amazonaws.com/dev/v1
```

### Backend (Lambda via SAM globals)

- `STAGE`
- `SERVICE_NAME`
- `TABLE_NAME`
- `DOCUMENTS_BUCKET_NAME` (existing manual bucket, e.g. `campusflow-dev-documents-muskan`)
- `DOCUMENTS_BUCKET_REGION` (e.g. `ap-southeast-2`; S3 bucket region may differ from DynamoDB `ap-south-1`)
- `LOG_LEVEL`

### Secrets (never in git)

Store in AWS SSM Parameter Store / Secrets Manager (Task 11+):
- Razorpay key id/secret/webhook secret
- Any future third-party credentials
