# CampusFlow Task Docs

This folder contains **one markdown file per implementation task** for the CampusFlow Campus Placement Tracker SaaS (Cybernetics assessment: Trainee Software Developer, Problem A).

## How to use these docs

- Execute tasks **in order** unless a dependency says otherwise.
- Do **not** start feature implementation until the user approves the specific task.
- For every task: complete setup → implement → test → document → ask user for manual verification → then commit.
- Keep backend as source of truth (auth, RBAC, eligibility, status transitions, payments, file access).
- Use the same backend/API contracts for **Next.js web** and **React Native Expo mobile**.

## Reference inputs

- Primary product spec: the CampusFlow PRD provided in chat (this roadmap is derived from it).
- Missing in repo (add later if provided):
  - Cybernetics company assignment
  - Complete CampusFlow engineering plan
  - Mentor's AWS and AI-agent instructions
  - AWS-focused task breakdown

## Global conventions (apply to all tasks)

- **Repo structure (company-mandated):** `frontend-web/`, `frontend-mobile/`, `backend/`, `infra/sam/`, `tests/`, `packages/contracts/`, `docs/`.
- **AWS stack:** Cognito (email OTP), API Gateway (REST + WebSocket), Lambda, DynamoDB (single-table), S3 (private), SES, CloudWatch, SAM IaC, Razorpay test mode.
- **Region/scope:** `ap-south-1`, single-college initial implementation.
- **Security:** least privilege IAM, no secrets in git, backend RBAC/ownership checks on every endpoint, presigned S3 URLs, audit all important mutations.
- **Data:** DynamoDB single-table; DynamoDB is source of truth; idempotency for retries/offline sync/payments.
- **Testing:** unit + integration per task; e2e smoke for critical flows; manual checklist before commit; **1,000+ realistic record** testing for CRUD/list/search/filter/pagination.
- **Performance:** mobile and desktop load < 2s for key screens; Lighthouse > 85; record actual measurements.
- **Payments:** Razorpay is an optional workshop/event workflow, but **success, failure, refund implementation is mandatory** (test mode, backend-verified).
- **Docs:** update `docs/task-log.md`, API docs, and decisions when changed.

## Task index

### Phase 0 — Foundation
- [Task 1.1 - Repo bootstrap & docs skeleton](Task-1.1-repo-bootstrap.md)
- [Task 1.2 - Security, RBAC & API contract baseline](Task-1.2-security-rbac-api-contract.md)
- [Task 1.3 - DynamoDB single-table design & status machine spec](Task-1.3-dynamodb-single-table-status-machine.md)
- [Task 1.4 - AWS SAM baseline & observability skeleton](Task-1.4-aws-sam-baseline-observability.md)

### Phase 1 — Authentication & user management
- [Task 2.1 - Cognito email OTP setup](Task-2.1-cognito-email-otp.md)
- [Task 2.2 - Backend auth middleware & user provisioning](Task-2.2-backend-auth-middleware-user-provisioning.md)
- [Task 2.3 - Web auth UX (Next.js)](Task-2.3-web-auth-ux.md)
- [Task 2.4 - Mobile auth UX (Expo)](Task-2.4-mobile-auth-ux.md)

### Phase 2 — Student profile & file management
- [Task 3.1 - Student profile domain/API](Task-3.1-student-profile-domain-api.md)
- [Task 3.2 - Resume upload (S3 presigned)](Task-3.2-resume-upload-s3-presigned.md)
- [Task 3.3 - Web student profile pages](Task-3.3-web-student-profile.md)
- [Task 3.4 - Mobile student profile & resume](Task-3.4-mobile-student-profile-resume.md)

### Phase 3 — Placement drives, companies, recruiter assignment
- [Task 4.1 - Company/drive domain & DB patterns](Task-4.1-company-drive-domain-db.md)
- [Task 4.2 - Drive/recruiter management APIs](Task-4.2-drive-recruiter-management-apis.md)
- [Task 4.3 - Web TPO drive management UI](Task-4.3-web-tpo-drive-management.md)
- [Task 4.4 - Mobile drive visibility & role-aware shell](Task-4.4-mobile-drive-visibility-role-shell.md)

### Phase 4 — Student discovery & applications
- [Task 5.1 - Discovery/query patterns](Task-5.1-discovery-query-patterns.md)
- [Task 5.2 - Eligibility & apply backend](Task-5.2-eligibility-apply-backend.md)
- [Task 5.3 - Application read models](Task-5.3-application-read-models.md)
- [Task 5.4 - Web & mobile student application UX](Task-5.4-web-mobile-student-application-ux.md)

### Phase 5 — Recruiter applicant management & status machine
- [Task 6.1 - Recruiter assignment/ownership enforcement](Task-6.1-recruiter-assignment-ownership.md)
- [Task 6.2 - Application status transitions (audited)](Task-6.2-application-status-transitions.md)
- [Task 6.3 - Web recruiter/TPO applicant management UI](Task-6.3-web-recruiter-tpo-applicant-ui.md)
- [Task 6.4 - Mobile recruiter scoped views/actions](Task-6.4-mobile-recruiter-scoped.md)

### Phase 6 — Interviews & offers
- [Task 7.1 - Interview rounds domain/API](Task-7.1-interview-rounds-domain-api.md)
- [Task 7.2 - Selection & offer workflow](Task-7.2-selection-offer-workflow.md)
- [Task 7.3 - Web interview/offer UI](Task-7.3-web-interview-offer-ui.md)
- [Task 7.4 - Mobile interview/offer UI](Task-7.4-mobile-interview-offer-ui.md)

### Phase 7 — Notifications & real-time
- [Task 9.1 - In-app notifications](Task-9.1-in-app-notifications.md)
- [Task 9.2 - Email notifications (SES)](Task-9.2-email-notifications-ses.md)
- [Task 9.3 - WebSocket real-time updates](Task-9.3-websocket-realtime-updates.md)
- [Task 9.4 - Web/mobile notification UX](Task-9.4-web-mobile-notification-ux.md)

### Phase 8 — TPO analytics, audit, admin operations
- [Task 10.1 - Analytics aggregation](Task-10.1-analytics-aggregation.md)
- [Task 10.2 - Audit log access](Task-10.2-audit-log-access.md)
- [Task 10.3 - Web admin dashboard](Task-10.3-web-admin-dashboard.md)

### Phase 9 — Payments (Razorpay test mode)
- [Task 11.1 - Payment domain & safety rules](Task-11.1-payment-domain-safety-rules.md)
- [Task 11.2 - Razorpay backend integration](Task-11.2-razorpay-backend-integration.md)
- [Task 11.3 - Web/mobile payment UX](Task-11.3-web-mobile-payment-ux.md)
- [Task 11.4 - Payment tests & verification](Task-11.4-payment-tests-verification.md)

### Phase 10 — Mobile offline sync
- [Task 12.1 - Local SQLite schema & cache layer](Task-12.1-local-sqlite-schema-cache.md)
- [Task 12.2 - Read caching & offline UX](Task-12.2-read-caching-offline-ux.md)
- [Task 12.3 - Pending offline application queue](Task-12.3-pending-offline-application-queue.md)
- [Task 12.4 - Sync engine & reconciliation](Task-12.4-sync-engine-reconciliation.md)
- [Task 12.5 - Mobile offline hardening](Task-12.5-mobile-offline-hardening.md)

### Phase 11 — Hardening, testing, deployment, demo
- [Task 13.1 - End-to-end test suite](Task-13.1-end-to-end-test-suite.md)
- [Task 13.2 - Security & observability pass](Task-13.2-security-observability-pass.md)
- [Task 13.3 - Deployment & runbooks](Task-13.3-deployment-runbooks.md)
- [Task 13.4 - Demo script & final acceptance](Task-13.4-demo-script-final-acceptance.md)

## Mandatory demo coverage

The final demo must show: TPO creates drive → student logs in (OTP) → sees drive → eligibility check → applies → recruiter sees applicant → shortlists → student gets real-time update (no refresh) → recruiter schedules interview → student views interview → recruiter issues offer → student accesses authorized offer letter → TPO sees analytics → audit records exist. Mobile must show same account/data, offline viewing, offline queued action, auto sync after reconnect. Payment must show Razorpay test-mode success, failure, refund.
