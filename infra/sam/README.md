# AWS SAM (infra/sam)

CampusFlow AWS SAM infrastructure for the Sydney (`ap-southeast-2`) deployment.

## Current status

- The template/config is validated locally with `sam validate --lint` and built
  with `sam build`. Requires explicit approval and a reviewed change set before
  any deployment.
- The stack owns all of its data and identity resources; there are no manual
  DynamoDB table, Cognito pool/clients, S3 bucket or SES identity to reference.
- HTTP API uses explicit GET/POST/PUT/PATCH/DELETE routes instead of `ANY` so
  API Gateway answers CORS preflight (`OPTIONS`) itself.

## Files

- `template.yaml` - SAM template (data/identity resources, HTTP API, WebSocket
  API, Lambda handlers, alarms/logs)
- `samconfig.toml` - SAM CLI config (no secrets)
- `params/dev.json`, `params/demo.json` - stage parameter files (no secrets)

## Stack-managed resources

| Resource | Name / note |
|---|---|
| DynamoDB table | `${AWS::StackName}-data`, on-demand, PK/SK, GSI1 and GSI2 (ALL), TTL `ttl`, PITR, SSE, deletion protection, `NEW_AND_OLD_IMAGES` stream, `Retain` |
| Documents S3 bucket | `${AWS::StackName}-documents-${AWS::AccountId}`, private (full Block Public Access), AES256, versioning, CORS, deny-insecure-transport bucket policy, `Retain` |
| SES email identity | `SesSenderEmail` (a real verified address/domain supplied at deploy), `Retain` |
| Cognito User Pool | `${AppName}-${Stage}`, email sign-in/verification, MFA off, admin create only, PASSWORD + EMAIL_OTP first factors, `Retain` |
| App clients | `${AppName}-${Stage}-web`, `${AppName}-${Stage}-mobile` - no secret, USER_AUTH/REFRESH/SRP |
| Groups | `STUDENT` (1), `TPO` (2), `RECRUITER` (3) |
| SES send policy | `SesNotificationsPolicy`, attached only when `EmailEnabled=true`, scoped to the stack's identity ARN |

Cognito email sending defaults to `COGNITO_DEFAULT`. Set
`CognitoEmailSendingAccount=DEVELOPER` to use the SES identity; the From/Reply-To
address defaults to `SesSenderEmail` and can be overridden with `SesFromAddress`.

## Parameters

Remove any old manual resource parameters from deploy commands. Supply at deploy:

- `SesSenderEmail` (required, no default) - a verified SES address or domain.
- `EmailEnabled` - `true` only when SES production access is approved; this
  conditionally attaches `ses:SendEmail` to the Core API role.
- `CorsAllowedOrigins`, `AppBaseUrl` - include the deployed frontend origins.
- `CognitoJwtIssuer` - leave empty to derive the issuer from the stack's pool.
- `Razorpay*` - optional test-mode payment credentials (never commit secrets).

## Outputs

`CognitoUserPoolId`, `CognitoWebClientId`, `CognitoMobileClientId`,
`CampusFlowTableName`, `CampusFlowTableArn`, `DocumentsBucketName`,
`DocumentsBucketRegion`, `CognitoIssuerUrl`, `SesIdentityArn` and `SesFromEmail`
are exported for the frontend/mobile apps and for read-only inspection
(`scripts/aws-inspect.sh` reads IDs from these outputs).

## Verification checklist

- [x] `sam validate --lint -t infra/sam/template.yaml` passes
- [x] `sam build -t infra/sam/template.yaml` passes
- [ ] Explicit approval and reviewed change set before any deploy
