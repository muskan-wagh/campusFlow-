# Task 11.3 — Web/mobile payment UX

**Phase:** 9 — Payments (Razorpay test mode)  
**Depends on:** Task 11.2  
**Blocks:** Task 13.4

## Goal / business purpose
Provide demoable UI for optional paid workshop/event flow.

## User experience impact
- User can start payment, see verified success/failure, and see refund status.

## Prerequisites / setup
- Payment APIs ready.

## Step-by-step implementation
1. Web page: optional workshop registration/payment.
2. Call backend to create order.
3. Launch Razorpay test checkout.
4. Send result to backend verify endpoint.
5. Show verified status from backend.
6. Admin/refund UI or admin action for demo.
7. Mobile: implement equivalent flow or document web demo path.

## DB design / access patterns
- Via APIs.

## AWS services / configuration
- Razorpay test mode.

## API endpoints
- Payment endpoints from Task 11.2.

## Web implementation
- Next.js payment page.

## Mobile implementation
- Optional; must be honest about scope.

## Tests
- Manual test-mode success/failure/refund.

## Security / RBAC checks
- Show backend-verified status only.

## Observability
- Display payment reference IDs.

## Documentation / task log updates
- Demo instructions.

## Acceptance criteria
- UI demonstrates success/failure/refund.

## Manual verification checklist
- [ ] Test success.
- [ ] Test failure.
- [ ] Refund visible.

## Suggested git commit
```bash
git add .
git commit -m "feat: add razorpay test payment demo ui"
```
