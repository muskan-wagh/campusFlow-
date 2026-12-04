# Task 13.4 — Demo script & final acceptance

**Phase:** 11 — Hardening, testing, deployment, demo  
**Depends on:** All previous tasks  
**Blocks:** None (final)

## Goal / business purpose
Demonstrate complete, real CampusFlow product behavior for Cybernetics assessment.

## User experience impact
- Confirms end-to-end value for student, TPO, recruiter.

## Prerequisites / setup
- All features deployed.
- Demo accounts: TPO, recruiter, student.

## Step-by-step implementation
1. Prepare demo data and clean state.
2. Run full web demo:
   - TPO creates real drive
   - student logs in via email OTP
   - student sees drive and checks eligibility
   - student applies
   - recruiter sees applicant
   - recruiter shortlists
   - student receives real-time update without refresh
   - recruiter schedules interview
   - student views interview
   - recruiter issues offer
   - student accesses authorized offer letter
   - TPO sees analytics
   - audit records exist
3. Run mobile demo:
   - same student account
   - same application data
   - offline viewing
   - offline queued action
   - auto sync after reconnect
4. Run payment demo (Razorpay test mode): success, failure, refund.
5. Capture evidence (screenshots/video notes).

## DB design / access patterns
- Verify records in DynamoDB (audit/application/payment/file metadata).

## AWS services / configuration
- Cognito, API GW, Lambda, DynamoDB, S3, SES, WebSocket, CloudWatch, Razorpay.

## API endpoints
- End-to-end across system.

## Web implementation
- Full flow.

## Mobile implementation
- Full student flow + offline.

## Tests
- Acceptance checklist.

## Security / RBAC checks
- Show unauthorized access blocked in at least one case.

## Observability
- Show CloudWatch logs/audit trail.

## Documentation / task log updates
- Final demo script and acceptance report.

## Acceptance criteria
- Every mandatory demo item passes.
- 1,000+ record CRUD/pagination/search/filter evidence captured.
- Performance evidence captured (mobile/desktop load <2s, Lighthouse >85).

## Manual verification checklist
- [ ] Web end-to-end passes.
- [ ] Real-time update no refresh.
- [ ] Mobile offline+sync passes.
- [ ] Razorpay success/failure/refund passes (mandatory).
- [ ] Audit records visible.
- [ ] 1,000+ record pagination/search/filter demo passes.
- [ ] Lighthouse/load measurements recorded.

## Suggested git commit
```bash
git add .
git commit -m "docs: add final demo script and acceptance checklist"
```
