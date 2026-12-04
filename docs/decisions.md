# Decisions (Task 1.1)

## Confirmed for Task 1.1

- **Package manager:** pnpm (single root lockfile).
- **Repository structure:** company-mandated structure (`frontend-web`, `frontend-mobile`, `backend`, `infra/sam`, `tests`, `packages/contracts`, `docs/tasks`, `.github`, `.agents`).
- **Scope:** skeleton/bootstrap only. No business features, auth, DynamoDB, or AWS infrastructure.

## Assumptions (to validate in later tasks)

- Single-college deployment scope (extensible design).
- Backend remains source of truth for RBAC, eligibility, status transitions, and payments.
- DynamoDB single-table design in Task 1.3.
- AWS SAM infrastructure in Task 1.4.
- Cognito email OTP for real auth.
- Razorpay test mode for optional workshop/event payment (not required for job applications).

## Open items

- Confirm AWS region (default suggestion: `ap-south-1`).
- Confirm Node/pnpm versions for team.
- Add missing reference docs if provided (Cybernetics assignment, engineering plan, mentor AWS/AI-agent instructions, AWS-focused task breakdown).
