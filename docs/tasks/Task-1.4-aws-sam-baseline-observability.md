# Task 1.4 — AWS SAM baseline & observability skeleton

**Phase:** 0 — Foundation  
**Depends on:** Tasks 1.1-1.3  
**Blocks:** Deployable backend features

## Goal / business purpose
Create Infrastructure as Code baseline so the backend is reproducible, reviewable, and deployable. This is required by the company assessment (AWS SAM) and prevents manual console drift.

## User experience impact
- No direct UI feature; enables stable environments for real OTP, APIs, files, notifications, and realtime.

## Prerequisites / setup
- AWS account + IAM user/role with least privilege for SAM deploy.
- AWS CLI configured (`aws configure` or SSO).
- AWS SAM CLI installed.
- Region selected (default suggestion: `ap-south-1`, confirm).
- Node.js runtime supported by Lambda.

## Step-by-step implementation

### 1) SAM project skeleton
Create `infra/sam/template.yaml` with parameters:
- `Stage` (dev/demo)
- `AppName` (campusflow)
- `CorsAllowedOrigins`
- `JwtIssuer`/Cognito params (placeholders initially)

### 2) Baseline resources
- DynamoDB single table (from Task 1.3) with GSIs, on-demand, PITR optional, stream enabled.
- S3 private bucket for resumes/offers (block public access, encryption, CORS for presigned uploads).
- HTTP API Gateway (or REST API; choose and document) base.
- Lambda function skeleton for `GET /v1/health`.
- CloudWatch log groups/retention.
- Basic IAM roles with least privilege.

### 3) Config and env strategy
- `infra/sam/samconfig.toml` (no secrets).
- Parameter files per stage (no secrets).
- Secrets in SSM Parameter Store/Secrets Manager (Razorpay keys later).
- Document env vars for web/mobile/api.

### 4) Observability baseline
- Structured JSON logging helper in `services/api`.
- Correlation/request ID middleware.
- CloudWatch alarms (initial): Lambda errors/throttles, API 5xx.
- Dashboard naming convention.

### 5) Deploy smoke
- `sam validate`
- `sam build`
- `sam deploy --guided` (dev)
- Hit health endpoint.

## DB design / access patterns
- Provision table/GSI names exactly as designed in Task 1.3.

## AWS services / configuration
- **SAM/CloudFormation:** all infra.
- **API Gateway:** `/v1/health`.
- **Lambda:** health handler.
- **DynamoDB:** single table.
- **S3:** private bucket.
- **CloudWatch:** logs, alarms.

## API endpoints
- `GET /v1/health` → `{ status: "ok", service: "campusflow-api", stage }`.

## Web implementation
- Add `NEXT_PUBLIC_API_BASE_URL` env example.

## Mobile implementation
- Add `EXPO_PUBLIC_API_BASE_URL` env example.

## Tests
- Unit: health handler returns 200.
- Integration: deployed health endpoint returns 200.
- Infra: `sam validate` passes.

## Security / RBAC checks
- S3 block public access on.
- No wildcard IAM where avoidable.
- No secrets in template/params.

## Observability
- Verify logs appear in CloudWatch for health invocation.
- Confirm requestId in logs.

## Documentation / task log updates
- `docs/deployment.md` with deploy commands.
- `docs/run-local.md` updated.

## Acceptance criteria
- SAM template validates/builds.
- Dev stack deploys.
- Health endpoint reachable.
- DynamoDB table and S3 bucket created with safe defaults.

## Manual verification checklist
- [ ] `sam validate` passes.
- [ ] `sam build` passes.
- [ ] `sam deploy` succeeds.
- [ ] `curl <api>/v1/health` returns ok.
- [ ] CloudWatch log entry visible.

## Suggested git commit
```bash
git add .
git commit -m "chore: add sam baseline and observability skeleton"
```
