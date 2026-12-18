# Task 1.1 — Repository bootstrap & product/engineering docs skeleton

> **Updated 2026-12-18:** CampusFlow is now production-AWS-only. Local `local-*` tokens, the on-screen Local OTP and the in-memory backend were removed. The `campusflow-dev` stack now declares DynamoDB, Cognito, S3 and SES (existing resources were imported, preserving data and users). Content below marked *historical* describes the former local/demo build.


**Phase:** 0 — Foundation  
**Depends on:** None (FIRST TASK — requires your explicit approval before implementation)  
**Blocks:** All other tasks

## Goal / business purpose
Create a clean, maintainable foundation so CampusFlow can be built as a real SaaS product (not disconnected pages). This task establishes repo structure, conventions, and documentation so every later feature has a consistent place for web, mobile, backend, infra, and tests.

## User experience impact
- No end-user feature yet.
- Enables reliable future delivery: consistent environments, predictable commands, clear docs for team/interview explanation.

## Prerequisites / setup
- **Tools:** Git, Node.js LTS (20+), npm (default unless changed), AWS CLI (for later tasks), AWS SAM CLI (for later tasks), Python/Java not required.
- **Accounts (later, not required to complete this task):** AWS account, Razorpay test account, Expo account (optional).
- **Local:** Linux/macOS/WSL, VS Code recommended.
- **Secrets rule:** never commit `.env`, AWS keys, Cognito secrets, Razorpay keys.

## Step-by-step implementation

### 1) Confirm scope and missing references
- Record that these reference docs are missing in repo (add if provided): Cybernetics assignment, complete engineering plan, mentor AWS/AI-agent instructions, AWS-focused task breakdown.
- Create `docs/decisions.md` with initial assumptions (single college, backend authoritative, Razorpay demo = optional workshop/event).

### 2) Create monorepo structure
Create folders/files:
```text
apps/web/                # Next.js app
apps/mobile/             # Expo React Native app
services/api/            # Lambda handlers + domain modules
packages/shared/         # shared types, schemas, constants, API contracts
infra/sam/               # AWS SAM template/params
docs/                    # architecture, API, task log, runbooks
docs/tasks/              # per-task guides (this folder)
```
Add a short README in each folder explaining its responsibility.

### 3) Initialize apps/packages (minimal skeleton only)
- `apps/web`: initialize Next.js (TypeScript, App Router, ESLint). No business pages beyond placeholder home/login shell.
- `apps/mobile`: initialize Expo app (TypeScript). No business screens beyond placeholder.
- `services/api`: initialize Node/TypeScript package with a health handler placeholder and test runner.
- `packages/shared`: initialize TypeScript package for shared DTOs/enums (empty exports initially).
- Root: workspace config (npm workspaces/pnpm/yarn—confirm choice), root scripts (`lint`, `test`, `build`, `dev:web`, `dev:mobile`, `dev:api`).

### 4) Baseline configs
- Root `.gitignore` (node_modules, .next, dist, .expo, env files, SAM build artifacts).
- `.env.example` files for web/mobile/api (no real secrets).
- TypeScript base config (`tsconfig.base.json`) and per-package tsconfig.
- Lint/format config (ESLint/Prettier) with minimal sane defaults.
- Basic test setup (Vitest/Jest for api/shared; web/mobile test placeholder).

### 5) Documentation skeleton
Create:
- `docs/architecture.md` — high-level system diagram and module boundaries.
- `docs/api-conventions.md` — `/v1`, auth header, error envelope, pagination, idempotency.
- `docs/status-machine.md` — draft application status transitions.
- `docs/task-log.md` — dated task entries template.
- `docs/run-local.md` — how to run web/mobile/api locally.

### 6) Smoke verify
- Install dependencies.
- Run lint/test/build smoke for skeleton packages.
- Run web and mobile start commands to confirm placeholders load.

## DB design / access patterns
- None in this task. (Design happens in Task 1.3.)

## AWS services / configuration
- None provisioned. Only create `infra/sam/` placeholder and document target services.

## API endpoints
- None (except optional local health placeholder in code skeleton, not deployed).

## Web implementation
- Next.js scaffold + placeholder landing page with CampusFlow name and env-safe config.

## Mobile implementation
- Expo scaffold + placeholder screen with CampusFlow name and role-aware navigation placeholder (no fake features).

## Tests
- **Smoke:** package installs, TypeScript compiles, lint passes.
- **Unit:** placeholder test for shared package/API health handler.
- **Manual:** web dev server loads; Expo app launches.

## Security / RBAC checks
- Ensure `.env` ignored; no secrets committed.
- Add note that RBAC will be backend-enforced starting Task 2.2.

## Observability
- Add logging convention note (structured JSON logs, correlation/request id) for future tasks.

## Documentation / task log updates
- Add Task 1.1 entry in `docs/task-log.md` with what changed, commands run, and manual test result.
- Update root `README.md` with project purpose and local run commands.

## Acceptance criteria
- Repo has agreed folder structure.
- Web/mobile/api/shared skeletons install and run locally.
- Docs skeleton exists.
- No business feature or fake workflow implemented.
- No secrets in git.

## Manual verification checklist
- [ ] `npm install` (or chosen PM) succeeds at root.
- [ ] Web app starts and shows placeholder.
- [ ] Mobile app starts in Expo and shows placeholder.
- [ ] API package test/build passes.
- [ ] `.env.example` files exist; real `.env` files are gitignored.

## Suggested git commit
```bash
git add .
git commit -m "chore: bootstrap campusflow monorepo and docs skeleton"
```
