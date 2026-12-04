# Task 11.4 — Payment tests & verification

**Phase:** 9 — Payments (Razorpay test mode)  
**Depends on:** Task 11.2  
**Blocks:** Task 13.4

## Goal / business purpose
Prove payment handling is correct and secure.

## User experience impact
- Prevents false "paid" state.

## Prerequisites / setup
- Razorpay test keys.

## Step-by-step implementation
1. Unit tests for signature verification and state transitions.
2. Integration tests for create order/verify/webhook/refund.
3. Idempotency tests: duplicate verify/webhook/refund.
4. Failure path tests: invalid signature, failed payment.
5. Manual demo checklist.

## DB design / access patterns
- Payment/Refund/Idempotency records.

## AWS services / configuration
- Lambda endpoints, Secrets Manager/SSM.

## API endpoints
- All payment endpoints.

## Web implementation
- N/A.

## Mobile implementation
- N/A.

## Tests
- Automated + manual.

## Security / RBAC checks
- Verify no client-trusted payment confirmation.

## Observability
- Confirm logs/audit entries.

## Documentation / task log updates
- Test evidence in task log.

## Acceptance criteria
- Success/failure/refund verified.

## Manual verification checklist
- [ ] Success case.
- [ ] Failure case.
- [ ] Refund case.
- [ ] Duplicate webhook handled.

## Suggested git commit
```bash
git add .
git commit -m "test: verify razorpay success failure and refund flows"
```
