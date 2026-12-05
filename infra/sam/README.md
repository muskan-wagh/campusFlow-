# AWS SAM (infra/sam)

This folder contains CampusFlow AWS SAM infrastructure baseline.

## Current status

- **Task 1.4 baseline prepared (local template/config/docs).**
- **No AWS deploy/import performed.** `sam validate`/`sam build` should be run locally; `sam deploy` and CloudFormation import require explicit approval.
- A **development DynamoDB table was created manually in AWS Console** and its manual configuration is complete. It must be preserved.

## Files

- `template.yaml` - SAM template (HTTP API, Lambda handlers, DynamoDB table resource definition for import, existing manual S3 documents bucket reference, alarms/logs)
- `samconfig.toml` - SAM CLI config (no secrets)
- `params/dev.json`, `params/demo.json` - stage parameter files (no secrets)

## Existing manual dev DynamoDB table (do not recreate)

| Setting | Value |
|---|---|
| Table name | `CampusFlow-dev` |
| Region | `ap-south-1` |
| Partition key | `PK` (String) |
| Sort key | `SK` (String) |
| Billing mode | On-demand |
| TTL | Enabled (attribute: `ttl`) |
| GSI1 | `GSI1PK` (String), `GSI1SK` (String), projection `ALL` — **ACTIVE** |
| GSI2 | `GSI2PK` (String), `GSI2SK` (String), projection `ALL` — **ACTIVE** |
| DynamoDB Streams | Enabled (`NEW_AND_OLD_IMAGES`) |

**Do not create another DynamoDB table. Do not modify or replace this table/index configuration.**

## Manual configuration checklist

- [x] Table created (`CampusFlow-dev`, `ap-south-1`, `PK`/`SK`)
- [x] On-demand billing mode
- [x] TTL enabled (`ttl`)
- [x] GSI1 created and ACTIVE (`GSI1PK`, `GSI1SK`, `ALL`)
- [x] GSI2 created and ACTIVE (`GSI2PK`, `GSI2SK`, `ALL`)
- [x] DynamoDB Streams enabled (`NEW_AND_OLD_IMAGES`)
- [ ] **Pending (explicit approval required):** CloudFormation/SAM resource import (bring existing table under IaC, no accidental replacement)
- [ ] **Pending (explicit approval required):** `sam deploy` of baseline stack after import plan is reviewed

## IaC / import note (preserve company requirement)

The company requires Infrastructure as Code (AWS SAM). The manually created table must be brought under IaC by **CloudFormation resource import** during/after Task 1.4 (after approval):

1. Confirm template table properties match the real table exactly (`TableName`, keys, GSIs, TTL, streams, billing mode).
2. Keep `DeletionPolicy: Retain` and `UpdateReplacePolicy: Retain`.
3. Import the existing `CampusFlow-dev` table into the stack (do not create a new table).
4. Run drift detection; make future changes through SAM only.

**Safety:** do not use local `sam sync` to manage this resource before the import plan is reviewed. Changing key schema/table name causes replacement.

## Existing manual Cognito resources (do not create duplicates)

Manual Cognito resources exist (created in AWS Console). **Do not create duplicate Cognito User Pools or app clients. Do not deploy/import/delete/modify Cognito AWS resources without explicit approval.**

- Cognito region: `ap-southeast-2` (separate from DynamoDB region `ap-south-1`).
- Existing resources: 1 User Pool + 1 Web app client + 1 Mobile app client (IDs configured in local env files; not committed).
- The SAM template does **not** manage Cognito. The pool, both app clients and the groups are referenced through parameters (`CognitoRegion`, `CognitoUserPoolId`, `CognitoUserPoolClientId`, `CognitoMobileClientId`, `CognitoJwtIssuer`), because a Sydney pool cannot be imported into an `ap-south-1` stack.
- See `docs/cognito-verification.md` for what remains to verify in the Console.
