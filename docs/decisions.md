# Decisions

## Confirmed (Task 1.1 + Task 1.2 clarifications)

- **Package manager:** pnpm (single root lockfile).
- **Repository structure:** company-mandated structure (`frontend-web`, `frontend-mobile`, `backend`, `infra/sam`, `tests`, `packages/contracts`, `docs/tasks`, `.github`, `.agents`).
- **AWS region:** `ap-south-1` (superseded 2026-12-05 – see Region update below).
- **Scope:** single-college initial implementation (extensible design).
- **Backend:** single shared AWS backend for both Next.js web and React Native mobile. Backend is source of truth for RBAC, eligibility, status transitions, files, and payments.
- **Auth (planned):** real AWS Cognito email OTP for student registration/login.
- **Role provisioning:**
  - `STUDENT`: default on first successful self-signup/login.
  - `TPO`: provisioned only through authorized admin/seed process. **No public TPO signup.**
  - `RECRUITER`: invited/provisioned through authorized administrative process; linked to company/recruiter profile.
- **Razorpay:** optional workshop/event payment workflow for users, but **success, failure, and refund implementation are mandatory** (test mode, backend-verified).
- **Data/scale testing:** test with at least **1,000 realistic records** for CRUD/list/search/filter/pagination flows.
- **Performance:** mobile and desktop load below **2 seconds** for key screens; Lighthouse above **85**; actual measurements required.
- **DynamoDB:** single-table design (Task 1.3).
- **Infrastructure:** AWS SAM (Task 1.4+).

## Open items

- Confirm Node/pnpm versions for team (current: Node 22.23.5, pnpm 12.19.0).
- Add missing reference docs in workspace when provided (Cybernetics assignment, engineering plan, mentor AWS/AI-agent instructions, AWS-focused task breakdown).


## Task 1.4 (SAM baseline)

- **HTTP API (API Gateway v2)** selected for baseline REST endpoints (`/v1/health` now; business APIs later). Lower latency/cost and simple Lambda proxy integration; WebSocket API will be added separately for realtime (Task 9.3).
- **Lambda runtime:** Node.js 20 on arm64, bundled with SAM/esbuild metadata from `backend/src/handlers/*`.
- **Observability baseline:** structured JSON logs (`timestamp/level/message/service/stage/requestId`), request correlation via `x-request-id` / API Gateway request ID, 14-day log retention for health function, CloudWatch alarms for Lambda Errors/Throttles and API 5xx.
- **DynamoDB IaC safety:** existing manually created `CampusFlow-dev` table is represented in SAM as an import-ready resource with `DeletionPolicy: Retain` and `UpdateReplacePolicy: Retain`. **No deploy/import executed without explicit approval**. Template properties must match the real table exactly before import.
- **S3 baseline:** private documents bucket with Block Public Access, SSE-S3, versioning, and CORS for presigned uploads (no public object access).

## Region and resource reconciliation (2026-12-05)

- **Deployment region:** `ap-southeast-2` (Sydney) for the CloudFormation/SAM stack
  (Lambda, API Gateway, WebSocket, CloudWatch) and for the existing DynamoDB
  table, Cognito User Pool and documents S3 bucket. `ap-south-1` is not used for
  this deployment; an Organizations SCP restricts DynamoDB there.
- **DynamoDB ownership:** the existing `CampusFlow-dev` table is referenced by
  `TableName`/`TableArn` parameters. It is deliberately NOT declared in the SAM
  template and is never imported, created, replaced or deleted by the stack.
- **S3 versioning:** the existing bucket currently has versioning disabled (it
  was assumed enabled in the Task 1.4 note above). Enabling it is a separate,
  approval-gated bucket modification.
