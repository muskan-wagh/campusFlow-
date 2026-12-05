# IAM policies for CampusFlow AWS integration

These are least-privilege policies for the `campusflow-developer` IAM user in
account `245530645972`. None of them is AdministratorAccess and none permits
resource creation or deletion.

| File | Purpose | When to attach |
|---|---|---|
| `inspect-readonly.json` | Read-only inspection of the existing Cognito pool, DynamoDB table and S3 bucket | Now (safe) |
| `integration-testing.json` | Data-plane access to the existing table/bucket plus admin actions on **test users only** | Only while running live integration tests |
| Deployment policy | CloudFormation/Lambda/API Gateway/S3 artifact/IAM | Only after an approved deployment plan - not prepared yet |

## Attach the read-only policy (AWS Console)

1. Sign in to the AWS Management Console (account `245530645972`).
2. Go to **IAM** (search "IAM" in the top bar).
3. Left menu: **Access management → Users** → click **campusflow-developer**.
4. On the **Permissions** tab click **Add permissions → Create inline policy**.
5. Switch to the **JSON** tab, paste the contents of `inspect-readonly.json`,
   and replace nothing (the ARNs already include the account and regions).
6. Click **Next**, name it `CampusFlowInspectReadOnly`, click **Create policy**.
7. Verify: the user's Permissions tab lists `CampusFlowInspectReadOnly`.

Then run the inspection (from the repo root):

```bash
AWS_PROFILE=campusflow ./scripts/aws-inspect.sh
```

## Attach the integration-testing policy (only for live tests)

Repeat the same steps with `integration-testing.json`, name it
`CampusFlowIntegrationTesting`, and **remove/detach it after testing**. It can
write items to `CampusFlow-dev`, upload objects under `resumes/*` and
`offers/*`, and create/delete only Cognito test users (not pool settings).

## What remains blocked without these policies

- Any `aws cognito-idp describe/list` call
- Any `aws dynamodb describe-table/query` call
- Any `aws s3 head-bucket/get-bucket-*` call
- Running the backend locally in `AUTH_STORE=dynamodb` mode against the real table
- Real resume upload/download through the real bucket

Never grant `iam:*`, `cloudformation:*`, `cognito-idp:DeleteUserPool`,
`dynamodb:DeleteTable` or `s3:DeleteBucket` for this work.
