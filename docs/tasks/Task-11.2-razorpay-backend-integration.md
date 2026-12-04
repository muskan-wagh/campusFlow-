# Task 11.2 — Razorpay backend integration

**Phase:** 9 — Payments (Razorpay test mode)  
**Depends on:** Task 11.1  
**Blocks:** Tasks 11.3, 11.4

## Goal / business purpose
Support Razorpay test-mode success, failure, and refund with server-side verification.

## User experience impact
- User can attempt payment and see verified status.
- Admin/demo can issue refund.

## Prerequisites / setup
- Razorpay test key id/secret.
- Webhook secret.

## Step-by-step implementation
1. `POST /v1/payments/orders` (auth): create Razorpay order server-side, store Payment as `CREATED/PENDING`.
2. `POST /v1/payments/verify`: verify Razorpay signature server-side; mark SUCCESS/FAILED; idempotent.
3. `POST /v1/payments/webhook`: verify webhook signature; process events idempotently.
4. `POST /v1/payments/{id}/refund` (TPO/admin or authorized flow): create refund in Razorpay test mode, store Refund, mark REFUNDED.
5. `GET /v1/payments/me` and `GET /v1/payments/{id}`.
6. Store raw provider IDs (order/payment/refund) and verified timestamps.

## DB design / access patterns
- Payment and Refund items.
- Idempotency by provider event/payment ID.

## AWS services / configuration
- Lambda, API Gateway.
- Secrets Manager/SSM Parameter Store.
- DynamoDB.

## API endpoints
- `POST /v1/payments/orders`
- `POST /v1/payments/verify`
- `POST /v1/payments/webhook`
- `POST /v1/payments/{id}/refund`
- `GET /v1/payments/me`

## Web implementation
- Razorpay checkout uses backend-created order.

## Mobile implementation
- Same backend; use supported RN Razorpay flow or keep web demo (document).

## Tests
- Unit: signature verification.
- Integration: success/failure/refund paths.
- Integration: webhook idempotency.

## Security / RBAC checks
- Never trust frontend success callback alone.
- Verify signatures on backend.
- Secrets never in client.

## Observability
- Audit payment state changes.
- Log provider event IDs.

## Documentation / task log updates
- Payment API and demo steps.

## Acceptance criteria
- Test success, failure, and refund all work.

## Manual verification checklist
- [ ] Success updates payment to SUCCESS.
- [ ] Failure recorded.
- [ ] Refund recorded.

## Suggested git commit
```bash
git add .
git commit -m "feat: add razorpay test payments with verification and refunds"
```
