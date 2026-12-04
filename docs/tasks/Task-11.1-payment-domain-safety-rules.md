# Task 11.1 — Payment domain & safety rules

**Phase:** 9 — Payments (Razorpay test mode)  
**Depends on:** Task 1.3  
**Blocks:** Task 11.2

## Goal / business purpose
Implement required Razorpay assessment capability safely without breaking placement flow.

**Mandatory (company requirement):** Razorpay test-mode **success, failure, and refund** flows must all be implemented and demonstrable. The workshop/event payment is optional for students, but the payment feature itself is not optional.

## User experience impact
- Students can pay for optional placement workshop/event registration in test mode.
- Job applications remain free.

## Prerequisites / setup
- Razorpay test account keys (stored in secrets manager/SSM).

## Step-by-step implementation
1. Define optional paid entity: `PlacementWorkshopRegistration` or `EventRegistration`.
2. Define payment states: `CREATED`, `PENDING`, `SUCCESS`, `FAILED`, `REFUNDED`.
3. Rules:
   - backend creates order
   - backend verifies signature
   - backend verifies webhook
   - frontend success message is not proof
   - idempotent processing
4. Document user flow and demo script.

## DB design / access patterns
- Payment: `PK=PAYMENT#<id> SK=META`, `GSI1PK=USER#<id> GSI1SK=PAYMENT#<createdAt>`
- Refund: `PK=PAYMENT#<id> SK=REFUND#<refundId>`
- Idempotency records for verify/webhook/refund.

## AWS services / configuration
- Secrets Manager/SSM for Razorpay keys.
- DynamoDB.

## API endpoints
- Defined in Task 11.2.

## Web implementation
- Payment UI for optional event only.

## Mobile implementation
- Same optional flow if implemented; web acceptable for demo with docs.

## Tests
- Unit: state transitions.

## Security / RBAC checks
- User owns their payment.
- TPO/admin refund rights defined.

## Observability
- Audit/payment logs.

## Documentation / task log updates
- Payment flow and safety rules.

## Acceptance criteria
- Payment domain documented and does not gate job applications.

## Manual verification checklist
- [ ] Apply flow has no payment requirement.

## Suggested git commit
```bash
git add .
git commit -m "docs: define razorpay payment domain and safety rules"
```
