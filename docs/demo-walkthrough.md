# CampusFlow Demo Walkthrough

> **Updated 2026-12-18:** CampusFlow is now production-AWS-only. Local `local-*` tokens, the on-screen Local OTP and the in-memory backend were removed. The `campusflow-dev` stack now declares DynamoDB, Cognito, S3 and SES (existing resources were imported, preserving data and users). Content below marked *historical* describes the former local/demo build.


This script demonstrates the product end-to-end. Steps marked **[local]** work
without any AWS credentials; steps marked **[AWS]** require the existing AWS
resources and credentials; **[payment]** requires Razorpay test keys.

## 0. Start the stack

```bash
pnpm install
pnpm dev:backend          # http://localhost:4000/v1 (in-memory, local tokens)
pnpm dev:web              # http://localhost:3000  (configure .env.local)
pnpm --filter frontend-mobile start
```

For a local-only demo without Cognito, the backend accepts dev tokens
(`a real Cognito student token`, `a real Cognito TPO token`, `a real Cognito recruiter token`) and uses an in-memory store.
The web/mobile apps sign in through Cognito, so use them when the pool is
configured, or exercise the API with Postman/curl.

## 1. Student registration and profile **[AWS]/[local]**

1. Open the web app, sign in with email OTP, land on the student dashboard.
2. Open **My profile**, complete name, phone, department, graduation year, CGPA,
   skills and save. Completion percentage updates.
3. Upload a PDF/JPG/PNG resume (max 5 MB) and download it again.

## 2. TPO setup **[local]**

1. Sign in as TPO (Cognito group `TPO`).
2. **Companies** → add a company.
3. **Recruiters** → add a recruiter with the email used by the recruiter account.
4. **Drives** → create a drive (company, deadline, eligibility), assign the
   recruiter, publish. Students receive a notification.

## 3. Student discovery and application **[local]**

1. As a student, open **Placement drives**, filter by branch/location/eligible.
2. Open a drive: eligibility card explains any blockers.
3. Submit an application with a cover note. The button is disabled while
   ineligible; duplicates are blocked server-side.

## 4. Recruiter review and status transitions **[local]**

1. Sign in as the recruiter, open the assigned drive.
2. Open the applicant, **Start review** → **Shortlist**.
3. The student's application timeline and notification update.

## 5. Interviews and offers **[local]**

1. On the shortlisted candidate, **Schedule interview** (round type, time,
   meeting link or location). Status becomes `INTERVIEW_SCHEDULED`.
2. Record the outcome (rating/feedback, `SELECTED`).
3. **Issue offer** with title/CTC. The student sees the offer and can accept or
   decline. The recruiter can upload an offer letter and the student can download
   it through a presigned URL.

## 6. Notifications and realtime **[local]**

1. Bell shows unread count; the notifications page lists events.
2. With a deployed WebSocket API, the bell updates without refresh.
3. Mark one/all as read.

## 7. Payments (Razorpay test mode) **[payment]**

1. As a student, open **Workshop & payments**.
2. Pay with a Razorpay test card. The page shows *pending*, then *verifying*, and
   only shows success after the backend verifies the signature.
3. Simulate a failure (dismiss/cancel or a failing test card). The payment is
   recorded as FAILED; workshop access and job applications are unaffected.
4. As TPO, open **Payments**, refund the captured payment (partial or full), and
   observe `PARTIALLY_REFUNDED` / `REFUNDED` on the student's history.
5. Webhook replay: send the same signed webhook twice; the second is ignored
   (`processed: false`).

## 8. Analytics and audit **[local]**

1. TPO **Analytics**: totals, placement rate, status/department breakdowns, top
   companies, monthly chart, upcoming interviews.
2. TPO **Audit log**: filter by entity/action; every mutation has actor,
   request id and before/after state.

## 9. Role-based access **[local]**

- Student cannot open TPO/recruiter routes (redirect on web, tabs on mobile).
- Recruiter cannot read unassigned drives or other students' applications.
- API returns 403 for cross-role access; depth is covered by automated tests.

## 10. Mobile offline queue **[local]**

1. Sign in on mobile, browse a drive (cached in SQLite).
2. Turn off the network: cached drives/applications remain readable.
3. Apply while offline: the application is queued locally with an idempotency
   key and shown as pending.
4. Reconnect: the sync banner runs, the queued application is submitted once,
   and the pending item reconciles to the server application (no duplicates).

## 11. Automated evidence

```bash
pnpm test                 # contracts 15, backend 92, web 18, mobile 18
pnpm --filter backend test:coverage
pnpm build                # web production build + backend/mobile typecheck
sam validate --lint -t infra/sam/template.yaml
sam build -t infra/sam/template.yaml
```

## Not demonstrable in this environment

- Real Cognito OTP delivery, S3 upload, Razorpay checkout and WebSocket updates
  require the AWS resources/credentials; they are documented as manual steps in
  `docs/acceptance-report.md`.
