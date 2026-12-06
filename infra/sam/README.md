# AWS SAM (infra/sam)

CampusFlow AWS SAM infrastructure for the Sydney (`ap-southeast-2`) deployment.

## Current status

- Template/config validated locally and **deployed to `dev`** on 2026-12-05
  (UTC): stack `campusflow-dev` is `UPDATE_COMPLETE` in `ap-southeast-2`.
- HTTP API: `https://xhumrbnb55.execute-api.ap-southeast-2.amazonaws.com/dev`;
  WebSocket: `wss://srf2w8ekhd.execute-api.ap-southeast-2.amazonaws.com/dev`.
- Core API uses explicit GET/POST/PUT/PATCH/DELETE routes instead of `ANY` so
  API Gateway answers CORS preflight (`OPTIONS`) itself.
- The existing DynamoDB table, Cognito pool and S3 bucket are referenced, never
  managed by this stack.

## Files

- `template.yaml` - SAM template (HTTP API, WebSocket API, Lambda handlers,
  existing-resource references, alarms/logs)
- `samconfig.toml` - SAM CLI config (no secrets)
- `params/dev.json`, `params/demo.json` - stage parameter files (no secrets)

## Existing manual DynamoDB table (do not recreate)

| Setting | Value |
|---|---|
| Table name | `CampusFlow-dev` |
| Region | `ap-southeast-2` (Sydney) |
| Partition key | `PK` (String) |
| Sort key | `SK` (String) |
| Billing mode | On-demand |
| TTL | Enabled (attribute: `ttl`) |
| GSI1 | `GSI1PK`/`GSI1SK`, projection `ALL` - ACTIVE |
| GSI2 | `GSI2PK`/`GSI2SK`, projection `ALL` - ACTIVE |
| Streams | Enabled (`NEW_AND_OLD_IMAGES`) |
| PITR / deletion protection | Disabled (enabling is a separate approved change) |

The table is supplied to the template through the `TableName` and `TableArn`
parameters. **There is no `AWS::DynamoDB::Table` resource in the template**, so a
deploy cannot create, replace, import or delete it. If the company's IaC
requirement later demands table ownership, a separate CloudFormation import
project can be done with explicit approval and Retain policies - never as part
of a normal deploy.

## Existing manual Cognito resources (do not create duplicates)

- Region: `ap-southeast-2` - same as the stack.
- User Pool `ap-southeast-2_zw9E6Z13B`, web client `4b8civ9f1e403i2ntprfq73r5v`,
  mobile client `1ojrtiqjd91e4ge4iv6mj8vf8d`, groups `STUDENT`/`TPO`/`RECRUITER`.
- The template references them through parameters and declares **no**
  `AWS::Cognito::*` resources, so a deploy cannot create a duplicate pool.
- See `docs/cognito-verification.md` for verified settings and remaining checks.

## Existing documents S3 bucket (do not recreate)

`campusflow-dev-documents-muskan` (`ap-southeast-2`) is referenced by name.
The template does not declare an S3 bucket. Bucket settings and CORS are
managed manually (CORS must be updated with the Vercel origin after approval).

## Manual configuration checklist

- [x] DynamoDB table verified in Sydney (keys, GSIs, TTL, streams, on-demand)
- [x] Cognito pool/clients/groups verified read-only
- [x] S3 privacy, encryption and Block Public Access verified read-only
- [ ] Deployment IAM policy attached (separate from read-only inspection)
- [ ] Vercel origin added to API Gateway CORS parameters and S3 bucket CORS
- [x] `sam deploy --no-execute-changeset` reviewed
- [x] Explicit approval, then deploy (`campusflow-dev`, `UPDATE_COMPLETE`)
