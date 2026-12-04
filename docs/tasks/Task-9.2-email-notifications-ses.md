# Task 9.2 — Email notifications (SES)

**Phase:** 7 — Notifications & real-time  
**Depends on:** Task 9.1  
**Blocks:** Task 13.4

## Goal / business purpose
Send important placement updates by email.

## User experience impact
- Users receive email for key events even when not in app.

## Prerequisites / setup
- AWS SES access.
- Verified sender identity/domain/email (sandbox constraints understood).

## Step-by-step implementation
1. Configure SES in SAM/IaC where possible.
2. Create email templates (simple HTML/text): drive published, application submitted, shortlisted/rejected, interview scheduled, offer issued.
3. Add notification dispatcher:
   - on domain event, create in-app notification
   - send SES email (async where possible)
4. Ensure no confidential docs/private data in email (link to app instead).
5. Handle bounces/failures with logs.

## DB design / access patterns
- Notification record stores `emailSentAt`/status.

## AWS services / configuration
- SES, Lambda IAM `ses:SendEmail`.
- Optional SQS for retry decoupling.

## API endpoints
- No public endpoint required; internal dispatch.

## Web implementation
- None.

## Mobile implementation
- None.

## Tests
- Unit: template rendering.
- Integration: mocked SES send.
- Manual: real SES sandbox email.

## Security / RBAC checks
- No sensitive attachment data.
- Only authorized event data included.

## Observability
- CloudWatch logs for send success/failure.

## Documentation / task log updates
- SES setup/runbook.

## Acceptance criteria
- Key events trigger email notifications.

## Manual verification checklist
- [ ] Application submitted email received.
- [ ] Interview scheduled email received.

## Suggested git commit
```bash
git add .
git commit -m "feat: add ses email notifications"
```
