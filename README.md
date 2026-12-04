# CampusFlow

CampusFlow is a Campus Placement Management SaaS being built for the Cybernetics Software Pvt. Ltd. assessment (Problem A: Campus Placement Tracker SaaS).

## Roles

- **Student**: profile, discover drives, apply, track status, interviews, offers.
- **TPO (Training & Placement Officer)**: manage drives, students, recruiters, analytics, audit.
- **Recruiter**: manage assigned drives, shortlist applicants, schedule interviews, issue offers.

## Tech stack (planned/bootstrapped)

- **Frontend Web:** Next.js (App Router) + TypeScript (`frontend-web/`)
- **Frontend Mobile:** React Native + Expo (`frontend-mobile/`)
- **Backend:** Shared AWS Lambda API codebase (`backend/`)
- **Infra:** AWS SAM (`infra/sam/`)
- **Contracts:** Shared TypeScript contracts (`packages/contracts/`)
- **AWS target:** Cognito, API Gateway, Lambda, DynamoDB, S3, SES, WebSocket, CloudWatch
- **Payments:** Razorpay test mode

## Repository structure

```text
CampusFlow/
├── frontend-web/       # Next.js App Router
├── frontend-mobile/    # React Native Expo
├── backend/            # Shared AWS Lambda APIs
├── infra/
│   └── sam/            # AWS SAM infrastructure
├── tests/
├── packages/
│   └── contracts/      # Shared TypeScript API contracts
├── docs/
│   └── tasks/
├── .github/
├── .agents/
├── .gitignore
├── .env.example
├── package.json
└── pnpm-workspace.yaml
```

## Quick start

```bash
pnpm install
pnpm dev:web
pnpm dev:mobile
pnpm dev:backend
```

See `docs/run-local.md` for details.
