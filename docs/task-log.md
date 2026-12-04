# CampusFlow Task Log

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
