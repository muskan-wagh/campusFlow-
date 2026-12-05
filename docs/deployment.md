# CampusFlow Deployment (SAM Baseline)

> Status: **Task 1.4 prepared, NOT deployed/imported**. No AWS resources were deployed or imported by the agent. The existing DynamoDB table `CampusFlow-dev` must be preserved.

## Prerequisites

- AWS CLI configured (credentials/SSO) for the target account
- AWS SAM CLI installed
- Node.js 20+ and pnpm installed
- Primary stack region: `ap-south-1` (DynamoDB, Lambda, API Gateway)
- Existing Cognito User Pool and documents S3 bucket live in `ap-southeast-2`
  (cross-region reference only - see the readiness review below)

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

- HTTP API Gateway (API Gateway v2) with CORS allowlist and throttling
- Lambda functions (Node.js 24, arm64, esbuild bundles from `backend/dist-lambda`):
  `health`, `me`, `student-profile`, `resume-files`, `core-api` (catch-all
  `/v1/{proxy+}`), `ws-connect`
- WebSocket API (`$connect` / `$disconnect`) used for realtime notifications
- CloudWatch log groups (14-day retention) and error/throttle/5xx alarms
- DynamoDB single-table resource definition (import-ready; matches existing table)
- Existing documents S3 bucket is **referenced by parameter**, not created
- Existing Cognito pool/app clients/groups are referenced by parameters only
  (not managed by this stack)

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

---

## Deployment readiness review (2026-12-05)

### Verified locally (no AWS changes)

| Check | Command | Result |
|---|---|---|
| Backend build | `pnpm --filter backend build` | pass |
| Lambda bundles | `pnpm --filter backend build:lambda` | pass (`backend/dist-lambda`) |
| SAM validate | `sam validate --lint -t infra/sam/template.yaml` | valid |
| SAM build | `sam build -t infra/sam/template.yaml` | Build Succeeded |

### Existing AWS resources (must be preserved, never recreated)

| Resource | Identifier | Region | Strategy |
|---|---|---|---|
| DynamoDB table | `CampusFlow-dev` | `ap-south-1` | CloudFormation **import** into the stack (Retain). Template properties must match exactly. |
| Cognito User Pool | `ap-southeast-2_zw9E6Z13B` | `ap-southeast-2` | Reference via parameters. **Cannot be imported** into an `ap-south-1` stack (CloudFormation is regional). |
| Cognito web client | `4b8civ9f1e403i2ntprfq73r5v` | `ap-southeast-2` | Parameter/env only. |
| Cognito mobile client | `1ojrtiqjd91e4ge4iv6mj8vf8d` | `ap-southeast-2` | Parameter/env only. |
| S3 documents bucket | `campusflow-dev-documents-muskan` | `ap-southeast-2` | Parameter `DocumentsBucketName`; never create a second bucket. |

### Blockers before any deployment (require explicit approval)

1. **DynamoDB import**: create an import change set for `CampusFlowTable`
   (identifier `TableName=CampusFlow-dev`), execute it, then run drift
   detection. The template properties must match the real table exactly.
2. **SAM artifact bucket**: `sam deploy` creates/uses an S3 bucket for artifacts
   (`resolve_s3 = true`). This is billed storage (pennies) - flag before
   proceeding.
3. **Secrets**: Razorpay keys must be supplied via parameters/SSM, never committed.
4. **SSM/managed policy**: the deploying principal needs CloudFormation, Lambda,
   API Gateway, IAM role, CloudWatch and S3 artifact permissions. That policy is
   not attached yet (see `infra/iam/README.md`).

### Cognito reconciliation (done in the template)

The Sydney User Pool cannot be imported into an `ap-south-1` CloudFormation stack.
The template no longer declares any `AWS::Cognito::*` resources; it references
the existing pool and both app clients through parameters
(`CognitoRegion`, `CognitoUserPoolId`, `CognitoUserPoolClientId`,
`CognitoMobileClientId`, `CognitoJwtIssuer`). Deploying can no longer create a
duplicate pool. The pool, groups and clients stay managed manually.

### Change inventory (what a first deploy would create)

| Resource | Action | Notes |
|---|---|---|
| `CampusFlowTable` | **Import** (exists) | Never replace; Retain policies |
| HTTP API, WebSocket API, stages | Create | Names include stage `dev` |
| 6 Lambda functions + log groups | Create | arm64, nodejs24.x, 14-day logs |
| Lambda execution IAM roles | Create | Least privilege, scoped S3/DynamoDB |
| CloudWatch alarms | Create | ~5 alarms |
| API Gateway routes | Create | See `docs/api-conventions.md` |
| Cognito | **No action** | Referenced by parameters only |
| Documents S3 bucket | **No action** | Referenced by parameter only |

### DynamoDB import plan (do not execute yet)

```bash
# 1. Verify the template matches the real table (after IAM inspection access)
AWS_PROFILE=campusflow ./scripts/aws-inspect.sh

# 2. Create the stack with ONLY the importable resource via a change set
aws cloudformation create-change-set \
  --stack-name campusflow-dev \
  --change-set-name import-campusflow-table \
  --change-set-type IMPORT \
  --resources-to-import '[{"ResourceType":"AWS::DynamoDB::Table","LogicalResourceId":"CampusFlowTable","ResourceIdentifier":{"TableName":"CampusFlow-dev"}}]' \
  --template-body file://.aws-sam/build/template.yaml \
  --capabilities CAPABILITY_IAM \
  --region ap-south-1

# 3. Inspect the change set: expect "Import" for CampusFlowTable only
aws cloudformation describe-change-set --stack-name campusflow-dev \
  --change-set-name import-campusflow-table --region ap-south-1

# 4. Only after approval: execute
aws cloudformation execute-change-set --stack-name campusflow-dev \
  --change-set-name import-campusflow-table --region ap-south-1
```

If the change set shows any *Replace* or *Delete* for `CampusFlowTable`, stop.

### Cost implications (zero-cost assessment)

| Service | Configuration | Expected cost |
|---|---|---|
| Lambda | 256-512 MB arm64, on-demand, low demo traffic | Free tier covers the demo |
| API Gateway HTTP API | Pay per request | Free tier covers the demo |
| WebSocket API | Pay per message/connection minute | Negligible for a demo |
| DynamoDB | On-demand, tiny dataset | Free tier |
| S3 | Existing bucket, few MB | Negligible |
| CloudWatch | 14-day logs, a few alarms | Alarms beyond the free tier are ~$0.10/alarm-month |
| Cognito | Existing pool, email OTP | Free tier |
| SES | Disabled (`EMAIL_ENABLED=false`) | $0 |
| NAT/EC2/RDS/ALB | Not used | $0 |

Do not enable SES production, NAT Gateway, EC2, RDS or paid load balancers.

### Deployment commands (only after approval)

```bash
# 1. Build backend bundles and SAM artifacts
pnpm --filter backend build:lambda
sam build -t infra/sam/template.yaml

# 2. Review the change set without executing
sam deploy --config-file infra/sam/samconfig.toml --config-env dev \
  --no-execute-changeset

# 3. Execute only after reviewing the change set
sam deploy --config-file infra/sam/samconfig.toml --config-env dev
```

### Manual deployment checklist

- [ ] Explicit approval received for AWS changes.
- [ ] Cognito references converted to parameters (no duplicate pool/clients).
- [ ] DynamoDB `CampusFlow-dev` imported with Retain; drift detection clean.
- [ ] S3 bucket settings verified: Block Public Access ON, encryption, versioning,
      CORS for the web origin (`PUT/GET/HEAD`).
- [ ] Razorpay test keys + webhook secret stored safely (SSM/Secrets Manager).
- [ ] `sam deploy --no-execute-changeset` reviewed (no resource replacement).
- [ ] Deploy executed; stack status `CREATE_COMPLETE`/`UPDATE_COMPLETE`.
- [ ] Web/mobile `.env` updated with the API URL and Cognito ids.
- [ ] Smoke test `GET /v1/health`; sign in with OTP; upload a resume; run the demo.
- [ ] CloudWatch alarms visible; logs retained 14 days.
