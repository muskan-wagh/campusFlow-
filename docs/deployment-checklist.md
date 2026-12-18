# Final deployment checklist (Sydney, profile `campusflow`)

> **Updated 2026-12-18:** CampusFlow is now production-AWS-only. Local `local-*` tokens, the on-screen Local OTP and the in-memory backend were removed. The `campusflow-dev` stack now declares DynamoDB, Cognito, S3 and SES (existing resources were imported, preserving data and users). Content below marked *historical* describes the former local/demo build.


> Status: **awaiting explicit deployment approval**. Nothing in the
> "changes AWS" sections has been run. All commands use the existing
> `campusflow` profile and `ap-southeast-2`.

## 0. Final gate checklist

- [x] Backend tests (126), typecheck and lint pass.
- [x] Local API integration 65/65 passes.
- [x] `sam validate --lint` and `sam build` pass.
- [x] Built template declares **no** DynamoDB table, Cognito pool/client,
      documents S3 bucket or SES resource.
- [x] `CampusFlow-dev` is referenced by `TableName`/`TableArn` only; runtime IAM
      has no table-lifecycle action.
- [x] All regions are `ap-southeast-2`.
- [x] `EMAIL_ENABLED=false` and `PAYMENTS_ENABLED=false`.
- [x] SES policy prepared but **not attached**; no SES identity created.
- [x] No Razorpay webhook registered; payments stay in test mode/disabled.
- [ ] Vercel production origin chosen and put into `CorsAllowedOrigins` /
      `AppBaseUrl`.
- [ ] Documents bucket CORS updated for that origin (separate approval).
- [ ] Stack `campusflow-dev` confirmed absent.
- [ ] SCP and deploy-principal permissions confirmed (Section 1).
- [ ] Change set reviewed: only `Add` entries.
- [ ] Explicit approval received.

## 1. Read-only inspection (safe to run now)

```bash
export AWS_PROFILE=campusflow
export AWS_REGION=ap-southeast-2

# Who am I?
aws sts get-caller-identity

# Does the stack already exist? (ValidationError = it does not)
aws cloudformation describe-stacks --stack-name campusflow-dev --region ap-southeast-2

# Existing DynamoDB table (must stay untouched)
aws dynamodb describe-table --table-name CampusFlow-dev --region ap-southeast-2
aws dynamodb describe-time-to-live --table-name CampusFlow-dev --region ap-southeast-2
aws dynamodb describe-continuous-backups --table-name CampusFlow-dev --region ap-southeast-2

# Existing Cognito pool and clients
aws cognito-idp describe-user-pool --user-pool-id ap-southeast-2_zw9E6Z13B --region ap-southeast-2
aws cognito-idp list-user-pool-clients --user-pool-id ap-southeast-2_zw9E6Z13B --region ap-southeast-2

# Existing documents bucket
aws s3api head-bucket --bucket campusflow-dev-documents-muskan
aws s3api get-bucket-location --bucket campusflow-dev-documents-muskan
aws s3api get-bucket-cors --bucket campusflow-dev-documents-muskan
aws s3api get-public-access-block --bucket campusflow-dev-documents-muskan
aws s3api get-bucket-encryption --bucket campusflow-dev-documents-muskan
aws s3api get-bucket-policy --bucket campusflow-dev-documents-muskan

# Deploy principal's current permissions
aws iam get-user --user-name campusflow-developer
aws iam list-attached-user-policies --user-name campusflow-developer
aws iam list-user-policies --user-name campusflow-developer
# If cloudformation:DescribeStacks is denied, the prepared read-only policy is in
# infra/iam/campusflow-deployment-inspection-policy.json (attach manually, only if you choose to).

# Organizations SCPs (requires Organizations read access)
aws organizations describe-organization
aws organizations list-roots
aws organizations list-accounts
aws organizations list-parents --child-id 245530645972
aws organizations list-policies-for-target \
  --target-id <ROOT_OR_OU_OR_ACCOUNT_ID> --filter SERVICE_CONTROL_POLICY
aws organizations describe-policy --policy-id <POLICY_ID> \
  --query Policy.Content --output text | jq .
```

Expected SCP check: no `Deny` for `dynamodb:*` in `ap-southeast-2`. The known
SCP restriction applies to `ap-south-1`; do **not** attempt to bypass any SCP.

Local, no AWS calls:

```bash
pnpm --filter backend test
pnpm --filter backend typecheck
pnpm --filter backend lint
pnpm --filter backend build:lambda
sam validate --lint -t infra/sam/template.yaml
sam build -t infra/sam/template.yaml
```

### Live inspection results (2026-12-05, profile `campusflow`, read-only)

| Check | Result |
|---|---|
| Stack `campusflow-dev` | **does not exist** (`ValidationError`) |
| DynamoDB `CampusFlow-dev` | readable: `ACTIVE`, on-demand, PK/SK, GSI1/GSI2, TTL `ttl`, deletion protection off, AWS-owned encryption, 0 items |
| Cognito pool | readable: `CampusFlow`, 0 users, groups `TPO`/`STUDENT`/`RECRUITER`, web + mobile clients exist (third client `7l5mcb8k94dqdfro9aednvon13` is not accepted by the backend) |
| S3 documents bucket | readable: `ap-southeast-2`, Block Public Access all on, SSE-S3 (`AES256`, bucket key), no bucket policy, CORS allows only `http://localhost:3000` |
| Organizations/SCPs | **blocked**: no Organizations read access. One SCP deny observed: `p-g99ekgfj` denies `s3:GetBucketLocation` on the documents bucket |
| IAM policy inspection | **blocked**: `iam:GetUser`, `ListAttachedUserPolicies`, `ListUserPolicies`, `ListGroupsForUser` denied |
| Lambda/Runtime reads | `lambda:ListFunctions`/`GetAccountSettings` denied by identity policy; DynamoDB `DescribeTable`/`DescribeTimeToLive` allowed |

SCP ARN observed: `arn:aws:organizations::701159379857:policy/o-f2cjfy8l8t/service_control_policy/p-g99ekgfj`.
Describing it requires `organizations:DescribePolicy` (not granted). Do not attempt to bypass it.

## 2. Commands that create or modify AWS resources (only after approval)

```bash
export AWS_PROFILE=campusflow
export AWS_REGION=ap-southeast-2

# 2a. Create the change set ONLY (creates a CloudFormation change-set object;
#     no application resources are created).
sam deploy --config-file infra/sam/samconfig.toml --config-env dev \
  --no-execute-changeset --profile campusflow
```

Review (read-only) - **STOP** if `CampusFlow-dev`, the Cognito pool/clients or
the documents bucket appear with `Replace`/`Delete`:

```bash
aws cloudformation list-change-sets --stack-name campusflow-dev --region ap-southeast-2
aws cloudformation describe-change-set --stack-name campusflow-dev \
  --change-set-name <CHANGE_SET_NAME> --region ap-southeast-2
```

Execute only the reviewed change set:

```bash
aws cloudformation execute-change-set --stack-name campusflow-dev \
  --change-set-name <CHANGE_SET_NAME> --region ap-southeast-2
```

Or let SAM execute a reviewed deploy directly (same effect):

```bash
sam deploy --config-file infra/sam/samconfig.toml --config-env dev \
  --profile campusflow
```

Post-deploy (read-only):

```bash
aws cloudformation describe-stacks --stack-name campusflow-dev --region ap-southeast-2 \
  --query 'Stacks[0].Outputs'
curl -sS "https://<http-api-id>.execute-api.ap-southeast-2.amazonaws.com/dev/v1/health"
```

Separate approvals, not part of the backend deploy:

```bash
# Documents bucket CORS for the Vercel origin (modifies an existing resource)
aws s3api put-bucket-cors --bucket campusflow-dev-documents-muskan \
  --cors-configuration file://<cors.json>

# Optional protection for the existing table (modifies settings, not data/schema)
aws dynamodb update-continuous-backups --table-name CampusFlow-dev \
  --point-in-time-recovery-specification PointInTimeRecoveryEnabled=true
aws dynamodb update-table --table-name CampusFlow-dev --deletion-protection-enabled
```

Never run `sam sync` against this stack.

## 3. DynamoDB runtime permissions (verified)

The application code uses only: `GetItem`, `PutItem`, `UpdateItem`,
`DeleteItem`, `Query` (table and GSI1/GSI2). It does **not** use `Scan`,
`Batch*`, transactions, `DescribeTable`, Streams, or any table-lifecycle API.

The template grants exactly those five actions on:

- `arn:aws:dynamodb:ap-southeast-2:245530645972:table/CampusFlow-dev`
- `arn:aws:dynamodb:ap-southeast-2:245530645972:table/CampusFlow-dev/index/*`

If the table or documents bucket uses a customer-managed KMS key (verify with
`describe-table` / `get-bucket-encryption`), the runtime roles also need the
corresponding KMS permissions. With default AWS-owned/S3-managed encryption no
KMS permission is required.

## 4. SAM parameters (Sydney)

| Parameter | Value |
|---|---|
| `AppName` | `CampusFlow` |
| `Stage` | `dev` |
| `DocumentsBucketName` / `DocumentsBucketRegion` | `campusflow-dev-documents-muskan` / `ap-southeast-2` |
| `TableName` / `TableArn` | `CampusFlow-dev` / `arn:aws:dynamodb:ap-southeast-2:245530645972:table/CampusFlow-dev` |
| `CognitoRegion` / `CognitoUserPoolId` | `ap-southeast-2` / `ap-southeast-2_zw9E6Z13B` |
| `CognitoUserPoolClientId` / `CognitoMobileClientId` | `4b8civ9f1e403i2ntprfq73r5v` / `1ojrtiqjd91e4ge4iv6mj8vf8d` |
| `CognitoJwtIssuer` | `https://cognito-idp.ap-southeast-2.amazonaws.com/ap-southeast-2_zw9E6Z13B` |
| `CorsAllowedOrigins` | localhost today; must add the Vercel origin |
| `AppBaseUrl` | localhost today; must be the Vercel origin |
| `EmailEnabled` / `SesFromEmail` / `SesRegion` | `false` / empty / `ap-southeast-2` |
| `PaymentsEnabled` / `RazorpayKeyId` | `false` / empty |
| `RazorpayKeySecret` / `RazorpayWebhookSecret` | NoEcho, empty - provide only via secure storage if ever enabled |

Lambda also receives the reserved `AWS_REGION=ap-southeast-2` from the runtime.
Function environment variables: `STAGE`, `SERVICE_NAME`, `TABLE_NAME`,
`DOCUMENTS_BUCKET_NAME`, `DOCUMENTS_BUCKET_REGION`, `LOG_LEVEL`, `AUTH_STORE`,
`COGNITO_REGION`, `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_IDS`,
`COGNITO_JWT_ISSUER`, `APP_BASE_URL`, `CORS_ALLOWED_ORIGINS`, `EMAIL_ENABLED`,
`SES_FROM_EMAIL`, `SES_REGION`, `PAYMENTS_ENABLED`, `RAZORPAY_KEY_ID`,
`RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `WEBSOCKET_ENDPOINT`.
