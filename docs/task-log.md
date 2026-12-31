# CampusFlow Task Log

> **Updated 2026-12-18:** CampusFlow is now production-AWS-only. Local `local-*` tokens, the on-screen Local OTP and the in-memory backend were removed. The `campusflow-dev` stack now declares DynamoDB, Cognito, S3 and SES (existing resources were imported, preserving data and users). Content below marked *historical* describes the former local/demo build.


Use this log to record what was done per task.

## Entry template

- **Date:**
- **Task:**
- **Summary:**
- **Files changed:**
- **Commands run:**
- **Tests/build results:**
- **Manual verification:**
- **Issues/notes:**
- **Next task:**

---

## 2026-12-04 — Task 1.1 Repo Bootstrap & Docs Skeleton

- **Task:** Task 1.1 (approved) - Repo bootstrap & docs skeleton
- **Summary:** Created company-mandated monorepo structure with pnpm workspaces, minimal Next.js web skeleton, Expo mobile skeleton, TypeScript backend skeleton, shared contracts package, baseline configs, and planning/docs skeleton. No business features, auth, DynamoDB, or AWS infra implemented.
- **Files changed:** See final report in chat / commit.
- **Commands run:**
  - `pnpm create next-app@latest frontend-web ...`
  - `pnpm create expo-app@latest frontend-mobile --template blank-typescript --no-install`
  - `pnpm install`
  - `pnpm --filter @campusflow/contracts build`
  - `pnpm --filter backend build`
  - `pnpm --filter backend test`
  - `pnpm --filter frontend-web build`
  - `pnpm --filter frontend-mobile typecheck`
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm --filter frontend-web dev --port 3010` + `curl http://localhost:3010/` (smoke)
  - `pnpm --filter frontend-mobile exec expo start --offline --port 8082` (smoke)
- **Tests/build results:**
  - `@campusflow/contracts` build: pass
  - `backend` build: pass
  - `backend` test (Vitest): 1 passed
  - `frontend-web` build (Next.js): pass
  - `frontend-mobile` typecheck: pass
  - workspace `pnpm typecheck`: pass
  - workspace `pnpm lint`: pass
  - web dev startup smoke: HTTP 200, page contains "CampusFlow"
  - mobile Expo startup smoke: Metro bundler started on port 8082 (offline)
- **Manual verification:** See "Manual verification instructions" in final report.
- **Issues/notes:** Existing `docs/tasks/` planning files preserved. `esbuild` postinstall was blocked by pnpm build-script policy; resolved by running esbuild install script manually for local smoke. Mobile lint/test are minimal placeholders (typecheck/echo) in Task 1.1.
- **Next task:** Task 1.2 (not started; requires approval).

## 2026-12-04 — Task 1.2 Security, RBAC & API Contract Baseline

- **Task:** Task 1.2 (approved) - Security, RBAC & API contract baseline
- **Summary:** Created security/RBAC/auth/audit/testing/performance baseline documentation; updated API conventions; incorporated roadmap clarifications (Razorpay mandatory success/failure/refund, 1000+ record testing, performance targets, pnpm build-script approval fix). No auth implementation, no business features, no AWS deployment, no DynamoDB table.
- **Files changed:** See final report in chat.
- **Commands run:** pnpm typecheck/lint/test/build (see report).
- **Tests/build results:** See report.
- **Manual verification:** Pending user review.
- **Issues/notes:** pnpm v12 build-script approval config added in `pnpm-workspace.yaml` (`onlyBuiltDependencies: [esbuild]`); `pnpm config` confirms key is read. Existing install may still require `pnpm approve-builds`/clean install depending on local pnpm state.
- **Next task:** Task 1.3 (not started; requires approval).

## 2026-12-04 — Task 1.3 DynamoDB single-table design & status machine spec

- **Task:** Task 1.3 (approved) - DynamoDB single-table design & status machine spec
- **Summary:** Added `docs/data-model.md` with finalized single-table CampusFlow design (PK/SK, GSI1/GSI2, entity records, access-pattern matrix, pagination, duplicate-apply prevention, version-based concurrency, idempotency, audit/notification/payment/refund/WebSocket record designs). Finalized `docs/status-machine.md` with complete allowed/denied transition matrix and concurrency rules. Added shared TypeScript artifacts in `packages/contracts` (role/status enums, entity types, DynamoDB key builders, pure status transition validator) with unit tests. No DynamoDB tables created, no AWS deployed, no handlers/APIs/auth middleware implemented.
- **Files changed:** `docs/data-model.md`, `docs/status-machine.md`, `docs/task-log.md`, `packages/contracts/src/index.ts`, `packages/contracts/src/roles.ts`, `packages/contracts/src/status.ts`, `packages/contracts/src/entities.ts`, `packages/contracts/src/dynamodb/keys.ts`, `packages/contracts/src/dynamodb/keys.test.ts`, `packages/contracts/src/status.test.ts`
- **Commands run:**
  - `pnpm --filter @campusflow/contracts build`
  - `pnpm --filter @campusflow/contracts test`
  - `pnpm --filter @campusflow/contracts typecheck`
  - `pnpm --filter @campusflow/contracts lint`
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm test`
- **Tests/build results:**
  - `@campusflow/contracts` build (`tsc -p tsconfig.json`): pass
  - `@campusflow/contracts` test (Vitest): 2 files passed, 15 tests passed (`status.test.ts` 7, `dynamodb/keys.test.ts` 8)
  - `@campusflow/contracts` typecheck/lint: pass
  - Workspace `pnpm typecheck`: pass
  - Workspace `pnpm lint`: pass
  - Workspace `pnpm test`: pass (`@campusflow/contracts` 15 passed, `backend` 1 passed; web/mobile/tests placeholders)
- **Manual verification:** Pending user review (see Task 1.3 report/manual checklist in chat).
- **Issues/notes:** Coverage tooling not configured in packages; Vitest reported test counts but no coverage %. Key builders/validator are pure and dependency-free. Existing `pnpm install` state required no changes.
- **Next task:** Task 1.4 (SAM baseline prepared in repo; deploy/import blocked pending explicit approval + SAM CLI).

## 2026-12-05 — Manual DynamoDB dev setup note (documentation only)

- **Task:** No task implementation started (documentation update only; Task 1.4 not started)
- **Summary:** Updated infrastructure documentation to record the existing manually created AWS Console DynamoDB table `CampusFlow-dev` (`ap-south-1`, `PK`/`SK` String) with TTL enabled on attribute `ttl`. No AWS resources created/modified/deployed; no schema/index definitions changed.
- **Files changed:** `infra/sam/README.md`, `docs/task-log.md`
- **Pending (remaining):** GSI2 creation (if not yet created/ACTIVE), GSI1 status confirmation (ACTIVE), DynamoDB Streams configuration (`NEW_AND_OLD_IMAGES`), and future CloudFormation/SAM resource import (with Retain/no-replacement).
- **Manual verification:** Confirm AWS Console shows table `CampusFlow-dev` with TTL `ttl` enabled; confirm GSI/Streams/import items remain pending as listed.

## 2026-12-05 — Manual DynamoDB dev configuration complete (documentation only)

- **Task:** No task implementation started (documentation update only; Task 1.4 not started)
- **Summary:** Updated docs to reflect verified manual AWS DynamoDB configuration for existing table `CampusFlow-dev` (`ap-south-1`): `PK`/`SK` (String), on-demand billing, TTL enabled (`ttl`), GSI1 ACTIVE (`GSI1PK`/`GSI1SK`, ALL), GSI2 ACTIVE (`GSI2PK`/`GSI2SK`, ALL), DynamoDB Streams enabled (`NEW_AND_OLD_IMAGES`). No AWS resources created/modified/deployed; no schema/index definitions changed.
- **Files changed:** `infra/sam/README.md`, `docs/task-log.md`
- **Completed (manual):** Table, TTL, GSI1, GSI2, Streams configuration.
- **Pending:** Future CloudFormation/SAM resource import (Retain/no-replacement) during Task 1.4 after approval.
- **Manual verification:** AWS Console configuration verified by user (recorded above).

## 2026-12-05 — Task 1.4 AWS SAM baseline & observability skeleton (prepared; no deploy/import)

- **Task:** Task 1.4 - AWS SAM baseline & observability skeleton
- **Summary:** Added import-ready SAM baseline (`infra/sam/template.yaml`, `samconfig.toml`, stage params) with HTTP API + `GET /v1/health` Lambda, structured JSON logger/request-context wrapper, CloudWatch log retention/alarms, and private S3 documents bucket. DynamoDB table resource is defined to match existing manual `CampusFlow-dev` exactly with `Retain` policies for future CloudFormation import (no deploy/import performed). Updated health contract/handler/local server, env examples, and deployment/run-local/architecture/decision docs.
- **Files changed:** `.env.example`, `backend/src/handlers/health.ts`, `backend/src/health.test.ts`, `backend/src/health.ts`, `backend/src/index.ts`, `backend/src/lib/http.ts`, `backend/src/lib/logger.ts`, `backend/src/local.ts`, `docs/architecture.md`, `docs/decisions.md`, `docs/deployment.md`, `docs/run-local.md`, `docs/task-log.md`, `frontend-mobile/.env.example`, `frontend-web/.env.example`, `frontend-web/.gitignore`, `infra/sam/README.md`, `infra/sam/params/dev.json`, `infra/sam/params/demo.json`, `infra/sam/samconfig.toml`, `infra/sam/template.yaml`, `packages/contracts/src/health.ts`
- **Commands run:**
  - `pnpm --filter @campusflow/contracts build`
  - `pnpm --filter @campusflow/contracts test`
  - `pnpm --filter backend build`
  - `pnpm --filter backend test`
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm test`
  - `pnpm build`
  - Local smoke: `pnpm --filter backend dev` + `curl http://localhost:4000/v1/health`
  - YAML sanity check via Python (CloudFormation tags not parseable by PyYAML; expected)
- **Tests/build results:**
  - `@campusflow/contracts` build: pass
  - `@campusflow/contracts` tests: 2 files, 15 passed
  - `backend` build: pass
  - `backend` tests: 1 file, 3 passed (includes Lambda health handler 200 test)
  - Workspace `pnpm typecheck`: pass
  - Workspace `pnpm lint`: pass
  - Workspace `pnpm test`: pass (contracts 15, backend 3; web/mobile/tests placeholders)
  - Workspace `pnpm build`: pass (web Next.js build included)
  - Local health smoke: `200` JSON with `status=ok`, `service=campusflow-api`, `stage=local`, `requestId`; structured JSON logs emitted
- **Manual verification (blocked/pending):**
  - `sam validate --lint -t infra/sam/template.yaml` **not run** (AWS SAM CLI not installed in environment)
  - `sam build -t infra/sam/template.yaml` **not run** (AWS SAM CLI not installed)
  - `sam deploy` / DynamoDB CloudFormation import **NOT performed** (explicit approval required; existing `CampusFlow-dev` table must be preserved/imported with Retain)
- **Issues/notes:** AWS CLI/SAM CLI are not installed in this environment, and user explicitly forbade deploy/import without approval. Template is prepared for safe import-first workflow; deploying before import would conflict with existing manual DynamoDB table. No AWS resources were created/modified/deployed.
- **Next task:** Task 2.1 (Cognito email OTP setup) — requires AWS Console/Cognito configuration and explicit approval for any AWS-side actions; can prepare repo-side auth config/docs/code in parallel where safe.

## 2026-12-05 — Task 2.1 Cognito email OTP setup (repo-side prep; AWS creation pending approval)

- **Task:** Task 2.1 - Cognito email OTP setup
- **Summary:** Prepared Cognito IaC scaffold in SAM (User Pool, web/mobile app clients with no secret, STUDENT/TPO/RECRUITER groups, outputs for pool/client IDs/issuer). Added env config placeholders for web/mobile/backend. Did **not** deploy/create/modify any AWS Cognito resources.
- **Files changed:** `infra/sam/template.yaml`, `infra/sam/params/dev.json` (no secret values), `.env.example`, `frontend-web/.env.example`, `frontend-mobile/.env.example`, `docs/task-log.md`
- **Tests/build results:** Covered by workspace checks in Task 2.2/2.3/2.4 entries.
- **Manual verification / blocked:** AWS Cognito User Pool creation/configuration and real OTP email delivery verification require explicit AWS approval/action (see report). `campusflow` AWS CLI profile is authenticated locally (identity confirmed without exposing credentials).
- **Next task:** Task 2.2

## 2026-12-05 — Task 2.2 Backend auth middleware & user provisioning

- **Task:** Task 2.2 - Backend auth middleware & user provisioning
- **Summary:** Implemented backend JWT verification (Cognito JWKS via `jose`), request auth context, RBAC helpers (role mapping/requireRole/ownership/drive assignment), DynamoDB-backed user repository with deterministic Cognito-sub user IDs, in-memory repo for tests, user provisioning service, and `GET/PATCH /v1/me` Lambda handler. Local server routes `/v1/me` for dev. Added structured auth/config/error helpers.
- **Files changed:** `backend/package.json`, `backend/src/auth/*`, `backend/src/db/dynamodb.ts`, `backend/src/repositories/user-repository.ts`, `backend/src/services/user-service.ts`, `backend/src/handlers/me.ts`, `backend/src/handlers/me.test.ts`, `backend/src/lib/config.ts`, `backend/src/lib/errors.ts`, `backend/src/lib/http.ts`, `backend/src/local.ts`, `backend/src/index.ts`, `packages/contracts/src/auth.ts`, `packages/contracts/src/index.ts`, `pnpm-lock.yaml`
- **Commands run:** `pnpm --filter backend build`, `pnpm --filter backend test`, workspace `pnpm typecheck/lint/test/build`
- **Tests/build results:** Backend tests pass (3 files, 20 tests) including JWT parsing/role mapping, RBAC deny/allow, missing/invalid token 401, auto-provisioning once, PATCH validation. Workspace typecheck/lint/test/build pass.
- **Manual verification:** Local `/v1/me` requires real Cognito JWT config; unit tests cover handler behavior with injected verifier.
- **Next task:** Task 2.3

## 2026-12-05 — Task 2.3 Web auth UX (Next.js)

- **Task:** Task 2.3 - Web auth UX (Next.js)
- **Summary:** Added Cognito email OTP login/verify flow (direct Cognito USER_AUTH EMAIL_OTP calls), session token storage, API client with bearer token + 401 handling, `/login`, `/verify-otp`, `/dashboard` role-aware shell, and home-page sign-in entry. Handles invalid/expired OTP, resend, and logout.
- **Files changed:** `frontend-web/src/lib/auth.ts`, `frontend-web/src/lib/api.ts`, `frontend-web/src/app/login/page.tsx`, `frontend-web/src/app/verify-otp/page.tsx`, `frontend-web/src/app/dashboard/page.tsx`, `frontend-web/src/app/page.tsx`, `frontend-web/.env.example`
- **Tests/build results:** `pnpm --filter frontend-web typecheck` pass; workspace lint/test/build pass (Next.js build includes auth routes).
- **Manual verification:** Requires real Cognito pool/client ID in env and deployed/local backend `/v1/me`.
- **Next task:** Task 2.4

## 2026-12-05 — Task 2.4 Mobile auth UX (Expo)

- **Task:** Task 2.4 - Mobile auth UX (Expo)
- **Summary:** Added Expo email OTP login/verify flow using secure token storage (`expo-secure-store`), session restore on launch, `/v1/me` bootstrap, role-aware signed-in shell, logout, and friendly OTP error states.
- **Files changed:** `frontend-mobile/App.tsx`, `frontend-mobile/src/auth.ts`, `frontend-mobile/src/api.ts`, `frontend-mobile/package.json`, `frontend-mobile/.env.example`, `pnpm-lock.yaml`
- **Tests/build results:** `pnpm --filter frontend-mobile typecheck` pass; workspace lint/test/build pass.
- **Manual verification:** Requires real Cognito pool/mobile client ID in env and reachable API base URL.
- **Next task:** Task 3.1 (Student profile domain/API) after Cognito is actually created/configured in AWS.

## 2026-12-05 — Cognito manual config wired (no AWS changes)

- **Task:** Task 2.1 config follow-up (manual Cognito resources already created in Console)
- **Summary:** Wired local frontend/mobile/backend env files to existing manual Cognito User Pool/app clients (ap-southeast-2) while keeping DynamoDB on ap-south-1. Updated config to support split Cognito/DynamoDB regions and explicit issuer. Updated env examples/docs. Did not commit IDs or secrets. Did not create/modify/deploy/import/delete AWS resources.
- **Files changed:** `backend/src/lib/config.ts`, `.env.example`, `frontend-web/.env.example`, `frontend-mobile/.env.example`, `infra/sam/README.md`, `infra/sam/template.yaml` (comment only), `docs/auth-design.md`, `docs/task-log.md`
- **Manual verification:** AWS CLI `campusflow` profile authenticated but lacks Cognito describe permissions; EMAIL_OTP/app-client/group/self-signup settings must be confirmed in Console.

## 2026-12-05 — Task 3.1 Student profile domain/API

- **Task:** Task 3.1 - Student profile domain/API
- **Summary:** Added student profile DTOs/contracts, validation + completion calculation, profile repository (DynamoDB + in-memory), and authenticated STUDENT-only endpoints: `GET/PUT /v1/students/me/profile`, `GET /v1/students/me/profile/completion`. Wired local server route and SAM function scaffold.
- **Files changed:** `packages/contracts/src/student-profile.ts`, `packages/contracts/src/index.ts`, `backend/src/repositories/student-profile-repository.ts`, `backend/src/handlers/student-profile.ts`, `backend/src/handlers/student-profile.test.ts`, `backend/src/local.ts`, `infra/sam/template.yaml`, `docs/task-log.md`
- **Commands run:** `pnpm --filter @campusflow/contracts build`, `pnpm --filter backend build`, `pnpm --filter backend test`, workspace checks (pending in this run)
- **Tests/build results:** backend tests pass (4 files, 24 tests). Workspace checks to be recorded after run.
- **Next task:** Task 3.2 (Resume upload S3 presigned) / Task 3.3 web profile UI (after confirming sequence)

## 2026-12-05 — Task 3.2 Resume upload (S3 presigned, private) (repo-side)

- **Task:** Task 3.2 - Resume upload using S3 presigned URLs
- **Summary:** Added secure resume upload/download backend flow (repo-side only). Contracts include resume DTOs/constants/validation helpers (PDF/DOCX only, 5 MB max). Backend adds file metadata repository (DynamoDB + in-memory), S3 presign service abstraction (AWS SDK + fake for tests), and authenticated handler endpoints: `POST /v1/files/resume/upload-url` (STUDENT), `POST /v1/files/resume/complete` (STUDENT, HeadObject verification + profile resumeFileId update), `GET /v1/files/{fileId}/download-url` (owner/TPO/assigned-recruiter-with-proven-access only). Local server routes `/v1/files/*`. SAM template includes ResumeFilesFunction with scoped S3 permissions to `resumes/*` and DynamoDB access (no deploy/import performed).
- **Files changed:** `packages/contracts/src/files.ts`, `packages/contracts/src/index.ts`, `backend/package.json`, `backend/src/lib/config.ts`, `backend/src/services/s3-presign.ts`, `backend/src/repositories/file-repository.ts`, `backend/src/repositories/student-profile-repository.ts`, `backend/src/handlers/resume-files.ts`, `backend/src/handlers/resume-files.test.ts`, `backend/src/local.ts`, `backend/src/index.ts`, `infra/sam/template.yaml`, `docs/api-conventions.md`, `.env.example`, `docs/task-log.md`, `pnpm-lock.yaml`
- **Commands run:**
  - `pnpm install --filter backend...` (added @aws-sdk/client-s3 + @aws-sdk/s3-request-presigner; lockfile updated)
  - `pnpm --filter @campusflow/contracts build`
  - `pnpm --filter backend build`
  - `pnpm --filter backend test`
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm test`
  - `pnpm build`
- **Tests/build results:**
  - Backend tests: 5 files passed, 30 tests passed (includes new `resume-files.test.ts`: upload URL validation, presign success, complete success/profile update, missing-S3-object failure, unauthorized other-student download denied, owner/TPO download allowed, unassigned recruiter denied, assigned recruiter allowed via access evidence).
  - Workspace `pnpm typecheck`: pass
  - Workspace `pnpm lint`: pass (1 pre-existing warning in `frontend-web/src/app/verify-otp/page.tsx`, no errors)
  - Workspace `pnpm test`: pass (contracts 15 passed, backend 30 passed; web/mobile/tests placeholders)
  - Workspace `pnpm build`: pass
- **Manual verification / remaining AWS steps (not performed):**
  - No AWS resources created/modified/deployed/imported.
  - Real S3 presigned upload/download not executed against AWS in this run.
  - SAM deploy/import still blocked/pending explicit approval.
  - Ensure deployed Documents bucket CORS allows browser PUT/GET/HEAD from approved frontend origins (template has baseline CORS; real deploy/config needed).
  - Confirm Lambda IAM for resume handler is deployed with scoped `s3:PutObject/GetObject/HeadObject` on `resumes/*` only.
  - Recruiter download access currently returns deny unless proven applicant/assignment evidence exists (safe default); full recruiter-applicant linkage will be exercised when Tasks 5/6 create application/assignment records.
- **Issues/notes:** Local server can route resume endpoints, but real presign/headObject calls require AWS credentials and a real bucket. No secrets committed. Existing Cognito group/OTP delivery still not user-tested end-to-end.
- **Next task:** Task 3.3 (Web student profile) or Task 3.4 per approved sequence.

## 2026-12-05 — Task 3.2 correction (resume file type validation)

- **Task:** Task 3.2 correction - resume upload format rule fix
- **Summary:** Corrected resume upload validation to match CampusFlow requirement: allow PDF/JPG/PNG only (5 MB max) and reject DOCX/other formats. Validation now checks file extension + declared MIME type on upload URL creation and verifies uploaded object metadata (HeadObject size/content type) on completion.
- **Files changed:** `packages/contracts/src/files.ts`, `packages/contracts/src/index.ts`, `backend/src/handlers/resume-files.ts`, `backend/src/handlers/resume-files.test.ts`, `docs/api-conventions.md`, `docs/task-log.md`
- **Tests/checks:** `pnpm --filter @campusflow/contracts build`, `pnpm --filter backend test`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` (see final report for results).
- **Manual verification:** No real S3 upload performed; no AWS deploy/changes.

## 2026-12-05 — Task 3.2 config follow-up (existing manual S3 bucket)

- **Task:** Task 3.2 follow-up - use existing manual S3 bucket configuration
- **Summary:** Updated SAM/config/docs to reference existing manually created S3 bucket `campusflow-dev-documents-muskan` (ap-southeast-2) instead of creating a `DocumentsBucket` resource. Added `DocumentsBucketName`/`DocumentsBucketRegion` SAM params and env config; S3 presign client now uses `documentsBucketRegion` while DynamoDB remains `ap-south-1` and Cognito remains `ap-southeast-2`. Resume handler IAM scoped to `arn:aws:s3:::<bucket>/resumes/*` only. No AWS resources created/modified/deployed.
- **Files changed:** `backend/src/lib/config.ts`, `backend/src/lib/config.test.ts`, `backend/src/handlers/resume-files.ts`, `backend/src/handlers/resume-files.test.ts`, `infra/sam/template.yaml`, `infra/sam/params/dev.json`, `infra/sam/params/demo.json`, `infra/sam/samconfig.toml`, `infra/sam/README.md`, `.env.example`, `docs/deployment.md`, `docs/run-local.md`, `docs/task-log.md`
- **Tests/checks:** `pnpm --filter backend test` (6 files, 36 tests passed), `pnpm typecheck`, `pnpm lint` (0 errors, 1 pre-existing warning), `pnpm test` (contracts 15 + backend 36 passed), `pnpm build` pass.
- **Manual AWS Console steps remaining:** verify bucket is private (Block Public Access ON), encryption/versioning as required, CORS allows PUT/GET/HEAD from approved frontend origins, IAM role/policy for Lambda allows only scoped `resumes/*` actions when deployed; no deploy performed.

## 2026-12-05 — Task 3.3 Web student profile pages

- **Task:** Task 3.3 - Web student profile pages
- **Summary:** Added student profile page at `/student/profile` (Next.js web) using existing backend APIs/contracts. Includes auth guard (login redirect), STUDENT role guard, profile load/edit/save via `GET/PUT /v1/students/me/profile`, completion percentage display, client-side validation, loading/error/success states, and resume upload/download flow via presigned URL endpoints (`/v1/files/resume/upload-url`, `/v1/files/resume/complete`, `/v1/files/{fileId}/download-url`) with file type/size checks and upload progress. Added dashboard link for students.
- **Files changed:** `frontend-web/src/lib/api.ts`, `frontend-web/src/app/dashboard/page.tsx`, `frontend-web/src/app/student/profile/page.tsx`, `frontend-web/src/app/student/profile/profile-utils.ts`, `frontend-web/src/app/student/profile/profile-utils.test.ts`, `frontend-web/src/app/student/profile/profile-page.test.tsx`, `frontend-web/vitest.config.ts`, `frontend-web/src/test/setup.ts`, `frontend-web/package.json`, `docs/task-log.md`, `pnpm-lock.yaml`
- **Commands run:** `pnpm --filter frontend-web test`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`
- **Tests/build results:**
  - Frontend web tests: 2 files passed, 8 tests passed (profile form validation/payload normalization/resume file validation + profile page render/validation/save/role-guard).
  - Workspace `pnpm typecheck`: pass
  - Workspace `pnpm lint`: pass (0 errors; 1 pre-existing warning in `frontend-web/src/app/verify-otp/page.tsx`)
  - Workspace `pnpm test`: pass (contracts 15, backend 36, frontend-web 8)
  - Workspace `pnpm build`: pass
- **Manual verification (remaining):** Real login + profile save against deployed/local API with real Cognito; real S3 resume upload/download in browser (bucket CORS must allow approved origin + PUT/GET/HEAD); confirm responsive layout on mobile/tablet/desktop.
- **Issues/notes:** No AWS resources created/modified/deployed. No mock-only backend logic added. Resume upload uses real presigned URL flow but requires real AWS bucket/CORS/IAM/credentials in environment.

## 2026-12-05 — Task 3.4 Mobile student profile & resume

- **Task:** Task 3.4 - Mobile student profile & resume
- **Summary:** Added mobile student profile screen in Expo app with profile load/edit/save (`/v1/students/me/profile`), completion indicator, validation/error/success/loading states, and resume upload/replace/download using presigned URL flow (`/files/resume/upload-url`, upload PUT via `expo-file-system`, `/files/resume/complete`, `/files/{id}/download-url`). Added basic offline profile cache (FileSystem document cache) for viewing when network fails. Wired screen into existing auth-gated mobile app (STUDENT role).
- **Files changed:** `frontend-mobile/App.tsx`, `frontend-mobile/src/api.ts`, `frontend-mobile/src/ProfileScreen.tsx`, `frontend-mobile/src/profile-utils.ts`, `frontend-mobile/src/profile-utils.test.ts`, `frontend-mobile/package.json`, `frontend-mobile/tsconfig.json`, `docs/task-log.md`, `pnpm-lock.yaml`
- **Commands run:** `pnpm --filter frontend-mobile typecheck`, `pnpm --filter frontend-mobile test`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`
- **Tests/build results:**
  - Mobile unit tests (node strip-types): 4 passed (profile form mapping/validation/normalize/resume file validation).
  - Workspace typecheck/lint/test/build: pass (contracts 15, backend 36, frontend-web 8, mobile 4).
- **Manual verification (remaining):** Real device/emulator test with real Cognito/API; pick PDF/JPG/PNG and confirm upload/download; verify profile changes reflect on web; confirm offline cached profile view.
- **Issues/notes:** No AWS resources created/modified/deployed. Document picker/file upload depends on Expo runtime; presigned S3 upload requires real bucket CORS/IAM.

## 2026-12-05 — Tasks 4–13 backend, web, mobile and hardening (consolidated continuation)

Work continued from the Task 3.4 state. Backend placement/payment/notification
domains existed locally from earlier agent work (commit `b998eb5`); this
continuation verified them, fixed defects, added tests, and completed the web and
mobile applications.

### Task 4.1–4.2, 5.1–5.3, 6.1–6.2, 7.1–7.2, 9.1–9.3, 10.1–10.2, 11.1–11.2 (backend)

- **Summary:** Reviewed and validated the implemented backend: companies,
  recruiters, drives, eligibility, applications with idempotency and uniqueness
  locks, status machine + timeline, interviews, offers (including offer letters),
  notifications (in-app/email/realtime publishers), audit log, analytics,
  Razorpay orders/verification/webhooks/refunds, WebSocket connect/disconnect,
  search/filter/sort/pagination, RBAC/ownership.
- **Defects fixed:**
  - Application status transitions were persisted on the lookup record instead of
    the canonical application item (status GSI stayed stale). Fixed in
    `getApplicationItem`.
  - Company duplicate detection did not trim whitespace before normalization.
  - Razorpay `payment.captured` webhooks could mark a payment captured with a
    mismatched amount; the amount is now cross-checked.
  - Disabled-email logs contained the raw recipient address; now masked.
- **Tests added:** `placement-service.test.ts` (19 tests: RBAC, eligibility
  reasons, idempotent apply, duplicate prevention, ownership, transitions,
  interviews, offers, analytics, 1,000-record pagination), `ws.test.ts` (5),
  payment webhook/ownership tests (4), HTTP webhook route test.
- **Results:** 92 backend tests pass; line coverage 90.12% (was 78.14%).

### Task 4.3, 5.4, 6.3, 7.3, 9.4, 10.3, 11.3 (web)

- **Summary:** Built the role-based Next.js dashboards wired to the real API:
  - Student: overview, drive discovery/detail/apply, applications + timeline,
    interviews, offers (accept/decline/letter), workshop payments (Razorpay
    checkout, verified states, refund states), notifications.
  - TPO: overview, drives (create/edit/publish/close/archive/assign
    recruiter/applicants), companies, recruiters, analytics dashboard, audit log,
    payments + refunds, users, candidate detail.
  - Recruiter: overview, assigned drives, applicant review, interviews & offers
    activity, candidate detail.
- **Fixes:** pre-existing type errors (`StatusAction` import, notification bell
  narrowing), React set-state-in-effect lint violations, Next.js 16
  cache-components prerender issues (server pages awaiting `params`, Suspense,
  `instant = false`, client `CurrentYear`).
- **Tests added:** `roles.test.ts` (6), `application-actions.test.ts` (4).
- **Results:** web typecheck/lint/tests (18) and production build (33 routes) pass.

### Task 4.4, 5.4, 6.4, 7.4, 9.4, 11.3, 12.1–12.5 (mobile)

- **Summary:** Wired the existing Expo screens into a role-aware shell
  (`HomeShell`) with bottom tabs, unread badge, offline banner, network status and
  the sync engine. Student tabs: Drives, Applications, Interviews, Offers, Inbox,
  Profile (profile + workshop payment card). Recruiter: Review, Inbox, Account.
  TPO: Inbox, Account (admin management stays web-first, stated honestly).
- **Offline:** SQLite cache, offline reads, pending application queue with
  idempotency keys, sync/reconciliation and retry are wired through
  `useSyncEngine`; duplicates are prevented server-side by idempotency + lock.
- **Payments:** creates a server order and lists backend-verified payment states;
  the UI explicitly states that in-app checkout is not faked and completes on the
  web portal (documented scope per Task 11.3).
- **Tests:** `roles.test.ts` added; `offline-utils.test.ts` corrected (a 25-hour
  deadline is not "within 24 hours") and included in the test script.
- **Results:** mobile typecheck passes; 18 node tests pass.

### Task 13.1–13.4 (hardening and deliverables)

- Contract/envelope documentation corrected to match the implementation.
- Postman collection + environment added (`docs/postman/`).
- Security review completed (`docs/security-review.md`).
- Deployment readiness review + manual checklist added (`docs/deployment.md`);
  `sam validate` and `sam build` pass locally. No AWS changes performed.
- Demo walkthrough and acceptance report added
  (`docs/demo-walkthrough.md`, `docs/acceptance-report.md`).
- **Blocked/manual:** real Cognito login, S3 uploads, Razorpay checkout and any
  AWS deployment require the existing AWS resources and explicit approval.

## 2026-12-05 — Live integration phase (Phases 0-6)

- **Task:** AWS live integration, deployment preparation and acceptance continuation.
- **Summary:** Audited the repo, pushed pending commits, ran local API integration, attempted read-only AWS inspection, added email templates and an explicit SES region.
- **Phase 0 audit:** branch `main`; 11 commits were unpushed and are now pushed (`b998eb5..77d98de`); env files present and gitignored; no secrets tracked; all tests/typecheck/lint/build pass.
- **Phase 1 local integration:** backend started locally (in-memory + dev tokens) and the web dev server on :3000. `scripts/integration-local.sh` ran **65 HTTP checks across STUDENT/TPO/RECRUITER, 65 passed, 0 failed** - auth, profile validation, real resume upload/download with ownership denials, company/recruiter/drive setup, apply with idempotency and duplicate prevention, review/shortlist transitions, interviews, offers, notifications, analytics, audit, and payment-unconfigured behavior. No code defects were found in these flows.
- **Phase 2 Cognito:** read-only `describe-user-pool` denied by IAM (documented). JWT validation code remains tested; console checklist provided.
- **Phase 3 DynamoDB/S3:** read-only `DescribeTable`/`HeadBucket`/PAB/CORS denied by IAM (documented). Region separation and file ownership are code-verified.
- **Phase 4 Email:** added `backend/src/services/email-templates.ts` (application/interview/offer/payment templates resolved by notification type) with 6 tests; metadata now flows from placement/payment notifications. Added `sesRegion` config (was incorrectly reusing the Cognito region) and documented SES email-identity verification (no domain needed, sandbox is free).
- **Phase 5 Razorpay:** test-only, credentials absent; code covered by 12 payment tests; dashboard steps documented (no PAN/KYC for test keys).
- **Phase 6 deployment prep:** `sam validate` and `sam build` pass. The change set was NOT generated (requires AWS write access + approval). The Cognito cross-region reconciliation blocker is documented.
- **Tests/build results:** backend 99 tests pass; workspace typecheck/lint pass.
- **AWS changes:** none. External actions listed in `docs/live-integration.md`.

## 2026-12-05 — AWS integration preparation (Cognito/IAM/DynamoDB/S3/SAM/Vercel/Android)

- **Task:** Unblock AWS integration and hosting preparation.
- **Cognito:** Reviewed the supplied pool (`ap-southeast-2_zw9E6Z13B`), web client (`4b8civ9f1e403i2ntprfq73r5v`) and mobile client (`1ojrtiqjd91e4ge4iv6mj8vf8d`). Added `docs/cognito-verification.md` identifying exactly what remains to verify (email OTP, ALLOW_USER_AUTH, refresh auth, client secrets, groups, callback URLs) and the console navigation. No AWS changes.
- **IAM:** Added `infra/iam/inspect-readonly.json` (Cognito/DynamoDB/S3 read-only), `infra/iam/integration-testing.json` (data-plane + test-user admin only) and attach steps. No AdministratorAccess.
- **DynamoDB/S3:** Added `scripts/aws-inspect.sh` (read-only; currently reports the 15 IAM denials). Confirmed multi-region config with a new test (DynamoDB ap-south-1, Cognito ap-southeast-2, S3 ap-southeast-2, issuer derived from the pool).
- **SAM:** Reconciled the template - all `AWS::Cognito::*` resources removed and referenced via parameters; `sam validate` and `sam build` pass. Updated params/samconfig, and documented the change inventory, DynamoDB import change-set plan and costs in `docs/deployment.md`.
- **Vercel:** Added `docs/vercel-deployment.md` (all production env vars, CORS, deploy steps) and `frontend-web/src/lib/api-base.ts` + tests that warn when a production build points at localhost or plain HTTP.
- **Android:** Added `docs/mobile-build.md` (EAS preview APK command, build-time env vars, HTTPS requirement).
- **Tests:** backend 100 passed; web 22 passed; typecheck/lint/build pass.
- **AWS changes:** none. Next external action: attach the read-only policy (see `infra/iam/README.md`).

## 2026-12-05 — Region reconciliation, OTP auth hardening, DynamoDB protection

- **Task:** Consolidate the deployment on `ap-southeast-2` (Sydney), protect the
  existing DynamoDB table, audit OTP auth / Razorpay / S3 readiness, and re-run
  all checks.
- **Region audit:** the backend AWS region default, SAM `samconfig.toml`, SAM
  parameter files, backend/local env examples, Cognito fallback regions in the
  web/mobile auth clients, inspection IAM policies and the inspection script now
  use `ap-southeast-2`. S3/Cognito were already there. The DynamoDB table was
  inspected in Sydney: ACTIVE, on-demand, PK/SK, GSI1/GSI2 (ALL), TTL `ttl`,
  Streams `NEW_AND_OLD_IMAGES`, PITR and deletion protection disabled.
- **DynamoDB protection:** removed `AWS::DynamoDB::Table` from the SAM template.
  The table is passed via `TableName`/`TableArn` parameters and used for Lambda
  env + IAM. The stack can no longer create, import, replace or delete it.
- **OTP auth:** audited USER_AUTH/EMAIL_OTP/RespondToAuthChallenge in web and
  mobile, added refresh-token support (`REFRESH_TOKEN_AUTH`, used before expiry),
  and new OTP tests (web 12, mobile 11 pure helper tests). Known gaps: logout is
  local-only (no token revocation), zero Cognito users exist, TPO/RECRUITER group
  assignment is manual.
- **Razorpay:** kept disabled by default; added an idempotent duplicate-verify
  test and documented the exact test credentials needed.
- **S3:** verified 5 MB limit, PDF/JPG/PNG allowlist, 300 s presign expiry and
  owner/TPO/assigned-recruiter authorization in code/tests. Bucket CORS still
  only allows localhost:3000 (not modified).
- **Verification:** typecheck, lint, 187 tests (contracts 15, backend 109, web
  34, mobile 29), SAM validate/build and 65/65 local integration checks pass.
- **AWS changes:** none. No deploy.
