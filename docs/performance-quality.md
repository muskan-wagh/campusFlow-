# Performance & Quality Criteria

These are mandatory acceptance criteria for CampusFlow.

## 1) Performance targets

- **Mobile and desktop load time:** below **2 seconds** for key screens (login, student dashboard/drives, TPO dashboard) on test/demo environment.
- **Lighthouse score:** above **85** (Performance/Best Practices/Accessibility/SEO as applicable; report actual category scores).
- **Measurements required:** do not claim targets without evidence.

## 2) Required measurements

Record actual measurements in task log/demo report:

- Lighthouse report (desktop and mobile) for key web pages.
- Web load timing (e.g., Lighthouse/Chrome DevTools/Next build metrics).
- Mobile app startup/navigation timing on emulator/device.
- API latency samples for key endpoints (list drives, apply, dashboard analytics).

## 3) Scale/data testing

- **1,000+ record testing is mandatory** for list/search/filter/pagination flows.
- Seed at least 1,000 records for relevant entities (applications/drives/students as applicable).
- Verify:
  - pagination works (no missing/duplicate pages)
  - search returns correct results
  - filters return correct results
  - sorting is stable/expected
  - UI remains usable on desktop and mobile widths

## 4) Quality gates

- CRUD flows tested (create/read/update/delete-or-archive as applicable).
- No unbounded list endpoints.
- Backend validation and RBAC covered by tests.
- Razorpay test mode success, failure, and refund are mandatory.
- Offline mobile sync tested with real reconnect.

## 5) Known measurement note

Actual Lighthouse/load numbers can only be captured after runnable web/mobile features exist. Task 1.1 captured startup/build smoke only; performance measurements will be recorded when feature screens are implemented.
