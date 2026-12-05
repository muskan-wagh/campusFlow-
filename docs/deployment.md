# CampusFlow Deployment (AWS SAM, Sydney)

> Status: **prepared, NOT deployed**. No AWS resources were created or modified.
> Deployment requires explicit approval from the project owner.

## Verified architecture (2026-12-05)

Everything runs in **`ap-southeast-2` (Sydney)**:

| Resource | Identifier | Region | Ownership |
|---|---|---|---|
| Cognito User Pool | `ap-southeast-2_zw9E6Z13B` (`CampusFlow`) | ap-southeast-2 | Manual / existing |
| Cognito web client | `4b8civ9f1e403i2ntprfq73r5v` | ap-southeast-2 | Manual / existing |
| Cognito mobile client | `1ojrtiqjd91e4ge4iv6mj8vf8d` | ap-southeast-2 | Manual / existing |
| DynamoDB table | `CampusFlow-dev` | ap-southeast-2 | Manual / existing |
| S3 documents bucket | `campusflow-dev-documents-muskan` | ap-southeast-2 | Manual / existing |
| SAM stack (`campusflow-dev`) | Lambda, HTTP API, WebSocket API, alarms | ap-southeast-2 | Created by this deployment |

`ap-south-1` is **not** used: an Organizations SCP restricts DynamoDB there.
The region split that earlier revisions of this document described no longer
applies; the region settings remain independently configurable for portability.

### Verified existing-resource facts

DynamoDB `CampusFlow-dev` (read-only inspection):
- Status ACTIVE, on-demand billing, PK/SK String
- GSI1 (`GSI1PK`/`GSI1SK`, ALL) and GSI2 (`GSI2PK`/`GSI2SK`, ALL), both ACTIVE
- TTL enabled on attribute `ttl`
- Streams `NEW_AND_OLD_IMAGES`
- PITR **disabled**, deletion protection **disabled** (enabling either is a separate approved change)
- Item count 0 at inspection time

Cognito (`CampusFlow`, ESSENTIALS tier): email usernames, `PASSWORD` + `EMAIL_OTP`
first factors, self-registration enabled, MFA off, `COGNITO_DEFAULT` email
sender, deletion protection active, groups `STUDENT`/`TPO`/`RECRUITER`, **zero
users**, and both documented clients have no client secret. A third client
`7l5mcb8k94dqdfro9aednvon13` exists but is not allowed by the backend.

S3: Block Public Access all on, no bucket policy, SSE-S3, versioning disabled,
CORS currently `http://localhost:3000` only.

## SAM template inventory (`infra/sam/template.yaml`)

Created by the first deploy:
- CloudFormation stack `campusflow-dev`
- HTTP API + `dev` stage (CORS allowlist, throttling 50 rps / 100 burst)
- WebSocket API + stage for in-app realtime notifications
- 6 Lambda functions: `health`, `me`, `student-profile`, `resume-files`,
  `core-api`, `ws-connect` (Node.js 24, arm64)
- 6 Lambda execution roles (least-privilege inline policies)
- 6 explicit CloudWatch log groups (14-day retention)
- 6 CloudWatch alarms (Lambda errors/throttles, HTTP API 5xx)
- SAM artifact S3 bucket (`resolve_s3 = true`)

The built template declares 28 resources (6 `AWS::Serverless::Function`, 1
`AWS::Serverless::HttpApi`, the WebSocket API/stage/deployment, 2 integrations,
2 routes, 2 Lambda permissions, 6 log groups, 6 alarms). The SAM transform then
expands each function into a Lambda function plus execution role and each HTTP
route into route/integration/permission resources; the reviewed change set is
the authoritative final list.

Referenced only (never created/imported by the stack):
- DynamoDB `CampusFlow-dev` via `TableName` / `TableArn` parameters
- S3 `campusflow-dev-documents-muskan` via `DocumentsBucketName`
- Cognito pool and clients via `Cognito*` parameters

No VPC, NAT gateway, EC2, RDS, load balancer, Route 53 zone, ACM certificate,
SES identity or Cognito resource is created.

## Safety rules (mandatory)

- Never create, import, replace or delete the existing DynamoDB table, Cognito
  pool/clients or S3 bucket.
- Never run `sam sync` against this stack.
- Review every change set: it must contain only `Add` entries (plus updates to
  stack-managed resources). No existing resource should ever appear.
- No secrets in the template, parameter files or git.

## Build and validate (safe, no AWS changes)

```bash
pnpm --filter backend build:lambda
sam validate --lint -t infra/sam/template.yaml
sam build -t infra/sam/template.yaml
```

## Deploy (only after explicit approval)

```bash
# 1. Create a change set without executing it
sam deploy --config-file infra/sam/samconfig.toml --config-env dev \
  --no-execute-changeset

# 2. Review it
aws cloudformation list-change-sets --stack-name campusflow-dev --region ap-southeast-2
aws cloudformation describe-change-set --stack-name campusflow-dev \
  --change-set-name <change-set-name> --region ap-southeast-2

# 3. Execute only the reviewed change set
aws cloudformation execute-change-set --stack-name campusflow-dev \
  --change-set-name <change-set-name> --region ap-southeast-2
```

First deploy is a `CREATE` change set: everything is `Add`. If an existing
resource ever appears in the change set, stop.

Smoke test after deployment:

```bash
curl -sS "https://<api-id>.execute-api.ap-southeast-2.amazonaws.com/dev/v1/health"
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

## Parameters

`infra/sam/params/dev.json` (or the `parameter_overrides` in
`infra/sam/samconfig.toml`) supplies:

| Parameter | Dev value |
|---|---|
| `TableName` / `TableArn` | `CampusFlow-dev` / `arn:aws:dynamodb:ap-southeast-2:245530645972:table/CampusFlow-dev` |
| `DocumentsBucketName` / `DocumentsBucketRegion` | `campusflow-dev-documents-muskan` / `ap-southeast-2` |
| `CognitoRegion` / `CognitoUserPoolId` | `ap-southeast-2` / `ap-southeast-2_zw9E6Z13B` |
| `CognitoUserPoolClientId` / `CognitoMobileClientId` | web / mobile client ids |
| `CognitoJwtIssuer` | `https://cognito-idp.ap-southeast-2.amazonaws.com/ap-southeast-2_zw9E6Z13B` |
| `CorsAllowedOrigins` | localhost today; **must include the Vercel origin** |
| `AppBaseUrl` | localhost today; **must be the Vercel origin** |
| `EmailEnabled` / `SesFromEmail` / `SesRegion` | `false` / empty / `ap-southeast-2` (SES stays off; no SES IAM grant is attached) |
| `PaymentsEnabled` | `false` (Razorpay test mode only) |

Lambda receives `AWS_REGION=ap-southeast-2` from the runtime (reserved
variable), and `TABLE_NAME` from the parameter. `DOCUMENTS_BUCKET_REGION` is set
explicitly so the S3 client signs URLs for the bucket region.

## CORS

- API Gateway: `CorsAllowedOrigins` (SAM).
- S3 presigned uploads/downloads from the browser: bucket CORS must allow the
  exact Vercel origin with `PUT, GET, HEAD` and `content-type` headers. Current
  rule allows only `http://localhost:3000`; updating it requires approval.

## Cost (demo volume)

Lambda, HTTP/WebSocket API, DynamoDB, S3 and CloudWatch are covered by free-tier
or negligible usage; worst case is roughly $0–1/month (6 CloudWatch alarms at
$0.10 each if the free tier is exhausted, plus a few cents of S3). No NAT,
EC2, RDS, ALB or paid monitoring. Vercel Hobby and EAS free plans are $0 subject
to their limits. SES and Razorpay live mode stay disabled.

## Approval packet (2026-12-05)

Nothing below has been executed against AWS.

1. **Resources to be created** - the 28 declared resources plus their SAM
   expansions (see inventory above): CloudFormation stack `campusflow-dev`,
   HTTP API + `dev` stage, WebSocket API + `dev` stage, 6 Lambda functions,
   6 execution roles, 6 log groups, 6 alarms, Lambda permissions, and the SAM
   artifact bucket. No DynamoDB table, Cognito pool/client, documents S3
   bucket or SES identity is declared in the stack template.
2. **Existing resources to be modified** - none. `CampusFlow-dev`,
   `ap-southeast-2_zw9E6Z13B`, both Cognito clients and
   `campusflow-dev-documents-muskan` are referenced only through parameters.
3. **Resources that may be replaced or deleted** - none on a first deploy. If a
   change set ever shows `Replace`/`Delete` for any of those existing
   resources, stop immediately.
4. **IAM permissions** - deploy principal: CloudFormation stack/change-set
   actions, `iam:CreateRole`/`PutRolePolicy`/`PassRole` (CAPABILITY_IAM),
   Lambda/API Gateway/Logs/CloudWatch create actions, and S3 access to the SAM
   artifact bucket. Runtime roles are the least-privilege inline policies in
   the template (DynamoDB on `CampusFlow-dev` + `index/*`, S3 on
   `resumes/*`/`offers/*`, `execute-api:ManageConnections`; no SES grant).
5. **Estimated monthly cost** - about **$0-1/month** at demo volume: free
   tiers cover Lambda/API Gateway/DynamoDB/S3 at this scale; 6 CloudWatch
   alarms cost at most $0.60 if the alarm free tier is exhausted; the SAM
   artifact bucket is pennies. No NAT, EC2, RDS, ALB or SES production.
6. **Region and stack** - `ap-southeast-2` (Sydney), stack `campusflow-dev`,
   stage `dev`.
7. **Remaining blockers**
   - No AWS credentials in this environment, so the change set has not been
     generated. Command (after approval): `sam deploy --config-file
     infra/sam/samconfig.toml --config-env dev --no-execute-changeset`.
   - The deploying principal's permissions have not been verified.
   - Confirm stack `campusflow-dev` does not already exist before deploying.
   - Vercel production origin is unknown: `CorsAllowedOrigins` and
     `AppBaseUrl` still point at localhost.
   - The documents S3 bucket CORS currently allows only `http://localhost:3000`;
     browser presigned uploads need the Vercel origin (separate approved change).
   - Razorpay test keys/webhook secret and SES identity are not configured
     (both features stay disabled).
   - `CampusFlow-dev` has PITR and deletion protection disabled; enabling them is
     a separate approved change recommended before go-live.
   - Cognito has no test users yet.

## Manual checklist

- [ ] Explicit approval for AWS changes.
- [ ] Read-only inspection confirms existing resources (done for Cognito/S3/table; re-check before deploy).
- [ ] Deployment IAM policy attached (separate from the read-only policy).
- [ ] Vercel production origin chosen; `CorsAllowedOrigins` and `AppBaseUrl` set.
- [ ] Razorpay test keys provided (optional) via SSM/Secrets Manager, never git.
- [ ] `sam deploy --no-execute-changeset` reviewed: only Add entries.
- [ ] Stack status `CREATE_COMPLETE`.
- [ ] Health endpoint returns 200.
- [ ] Web/mobile env files updated with the API, Cognito and WS values.
- [ ] Cognito test user per role created manually; OTP sign-in verified.
- [ ] Resume upload/download verified through the real bucket.
- [ ] In-app notifications verified; CloudWatch alarms visible.
