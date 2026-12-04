# Decisions

## Confirmed (Task 1.1 + Task 1.2 clarifications)

- **Package manager:** pnpm (single root lockfile).
- **Repository structure:** company-mandated structure (`frontend-web`, `frontend-mobile`, `backend`, `infra/sam`, `tests`, `packages/contracts`, `docs/tasks`, `.github`, `.agents`).
- **AWS region:** `ap-south-1`.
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

