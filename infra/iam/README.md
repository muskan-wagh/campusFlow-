# IAM policies for CampusFlow AWS integration

Least-privilege policies for the `campusflow-developer` IAM user in account
`245530645972`. None grants AdministratorAccess. The `inspect-*` files are
read-only; the `deploy/*` files grant scoped create/update permissions for an
approved stack deployment only.

| File | Purpose | When to attach |
|---|---|---|
| `inspect-readonly.json` | Read-only inspection of the stack-managed Cognito pool, DynamoDB table and S3 bucket | Now (safe) |
| `integration-testing.json` | Data-plane access to the table/bucket plus admin actions on **test users only** | Only while running live integration tests |
| `deploy/data-and-identity.json` | Scoped create/update of the stack-managed DynamoDB table, Cognito pool/clients/groups, SES identity and S3 bucket | Only for an approved `sam deploy` |
| `deploy/cloudformation.json`, `deploy/lambda.json`, `deploy/api-gateway.json`, `deploy/iam-roles.json`, `deploy/artifacts-s3.json`, `deploy/observability.json`, `deploy/verification-readonly.json` | Remaining scoped deploy/observability permissions | Only for an approved `sam deploy` |
| `ses-notifications-policy.json` | Documentation only - no longer attached manually | Never (see note below) |

## Stack-managed resources

The SAM template (`infra/sam/template.yaml`) now owns the DynamoDB table,
documents S3 bucket, Cognito user pool with web/mobile clients and groups, and
the SES email identity. Their IDs are exported as CloudFormation stack outputs;
`scripts/aws-inspect.sh` reads resource IDs from those outputs rather than
hardcoding them. Attach `inspect-readonly.json` to inspect them read-only.

## SES email sending

`ses-notifications-policy.json` used to contain a placeholder ARN that was
attached by hand. That is no longer needed: the scoped `ses:SendEmail`
permission is declared directly in `infra/sam/template.yaml` as the
`SesNotificationsPolicy` `AWS::IAM::Policy` resource (condition
`HasEmailEnabled`), targets the identity created by the stack, and is attached
automatically to the Core API Lambda's execution role at deploy time. Keep the
JSON file only as documentation; do not attach it in the console.

## Attach the read-only policy (AWS Console)

1. Sign in to the AWS Management Console (account `245530645972`).
2. Go to **IAM** (search "IAM" in the top bar).
3. Left menu: **Access management → Users** → click **campusflow-developer**.
4. On the **Permissions** tab click **Add permissions → Create inline policy**.
5. Switch to the **JSON** tab and paste the contents of `inspect-readonly.json`
   (the ARNs are broad enough for the stack-owned resources).
6. Click **Next**, name it `CampusFlowInspectReadOnly`, click **Create policy**.
7. Verify: the user's Permissions tab lists `CampusFlowInspectReadOnly`.

Then run the inspection (from the repo root):

```bash
AWS_PROFILE=campusflow ./scripts/aws-inspect.sh
```

The script reads `CognitoUserPoolId`, `CognitoWebClientId`,
`CognitoMobileClientId`, `CampusFlowTableName` and `DocumentsBucketName` from
the `campusflow-dev` stack outputs. Override with `STACK=<name>` if needed.

## Attach the integration-testing policy (only for live tests)

Repeat the same steps with `integration-testing.json`, name it
`CampusFlowIntegrationTesting`, and **remove/detach it after testing**. It can
write items to `campusflow-dev-data`, upload objects under `resumes/*` and
`offers/*`, and create/delete only Cognito test users (not pool settings).

## Deploy permissions

Only after an approved change set, attach the scoped `deploy/*.json` policies
(including `deploy/data-and-identity.json`) to allow CloudFormation to create
and update the stack-owned data/identity resources. Detach them when the
deployment is finished. Never grant blanket `iam:*`, `cloudformation:*`,
`cognito-idp:DeleteUserPool`, `dynamodb:DeleteTable` or `s3:DeleteBucket` for
this work. The `Retain` policies in the template protect the table, bucket,
user pool and SES identity from accidental deletion on stack deletion.
