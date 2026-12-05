# Razorpay webhook endpoint

> Status: **payments disabled** (`PAYMENTS_ENABLED=false`). No webhook is
> registered in Razorpay and no live payment is enabled. The backend is not
> deployed yet, so the public URL is **pending deployment**.

## 1. Implemented route

| Item | Value |
|---|---|
| HTTP method | `POST` |
| Route | `/v1/payments/webhook` |
| Handler | `backend/src/handlers/core-api.ts` (`route`, before Cognito auth) |
| Processing | `PaymentService.webhook` in `backend/src/services/payment-service.ts` |
| Signature header | `X-Razorpay-Signature` |
| Event id header | `X-Razorpay-Event-Id` |
| Authentication | HMAC webhook signature only - no Cognito JWT |

The route is served by the catch-all `ANY /v1/{proxy+}` integration on
`CoreApiFunction`.

## 2. Public URL

After deployment the base URL is the HTTP API endpoint in `ap-southeast-2`:

```
https://<http-api-id>.execute-api.ap-southeast-2.amazonaws.com/dev
```

Complete webhook URL:

```
https://<http-api-id>.execute-api.ap-southeast-2.amazonaws.com/dev/v1/payments/webhook
```

`<http-api-id>` is the `HttpApiId` stack output after deployment (or API
Gateway -> APIs). It does **not** exist yet - do not configure Razorpay until the
stack is deployed and the value is known. Local development uses
`http://localhost:4000/v1/payments/webhook` (Razorpay cannot reach localhost;
use a tunnel or send a manually signed request).

## 3. Events the backend handles

Only these events change state:

| Event | Action |
|---|---|
| `payment.captured` | Marks the matching order's payment `CAPTURED` when the amount matches and the status is not final. |
| `payment.failed` | Marks the matching payment `FAILED` with the provider reason when not final. |
| `refund.processed` | Marks the refund `PROCESSED` and the payment `REFUNDED` or `PARTIALLY_REFUNDED`. |

Any other event is acknowledged with `200` and recorded in the dedupe table but
has no business effect. Subscribe only to the three events above.

## 4. Signature verification (separate secret)

- Algorithm: HMAC-SHA256 of the **raw request body** using
  `RAZORPAY_WEBHOOK_SECRET`.
- Compared in constant time (`timingSafeEqual`).
- It is **not** `RAZORPAY_KEY_SECRET`: checkout payment signatures use the API
  key secret over `order_id|payment_id`, webhook signatures use the webhook
  secret over the raw body. Both paths are covered by
  `backend/src/services/razorpay.test.ts`.
- Missing webhook secret or invalid signature -> `400`
  `{"error":{"code":"INVALID_WEBHOOK_SIGNATURE"}}`; the event is not processed
  (fail closed).

## 5. Duplicate handling and idempotency

- Dedupe key: `X-Razorpay-Event-Id` when present, otherwise
  `<event>:<payment-or-refund-id>`.
- The event is claimed with a conditional `PutItem`
  (`attribute_not_exists(PK) AND attribute_not_exists(SK)`) **before** any
  processing. A concurrent duplicate loses the conditional write and returns
  `200 {"processed": false}` without reprocessing.
- On success the claim is updated to `status: PROCESSED` with a 30-day TTL. If
  processing throws, the claim is released so Razorpay's retry can reprocess.
- Final payment statuses (`CAPTURED`, `FAILED`, `REFUNDED`) are never
  overwritten by a later capture/failure event.
- Residual edge case: a Lambda crash between claim and release blocks retries
  until the 30-day TTL. A shorter TTL or stale-claim takeover can be added if
  needed.

## 6. Error responses

| Situation | Response |
|---|---|
| Missing/invalid signature, missing secret | `400 INVALID_WEBHOOK_SIGNATURE` |
| Signed but body is not JSON | `400 VALIDATION_ERROR` |
| Unknown order/payment for an event | `200` (recorded, no change) |
| Duplicate event | `200 {"processed": false}` |
| Unexpected failure (DynamoDB etc.) | `500 INTERNAL_ERROR` - Razorpay retries |

## 7. Environment variables

| Variable | Default | Notes |
|---|---|---|
| `PAYMENTS_ENABLED` | `false` | Must be `true` **and** both API keys set for the Razorpay provider to be configured. |
| `RAZORPAY_KEY_ID` | empty | Test-mode key id (`rzp_test_...`), public to checkout. |
| `RAZORPAY_KEY_SECRET` | empty | Secret, backend only. Used for checkout signature verification. |
| `RAZORPAY_WEBHOOK_SECRET` | empty | Separate secret for webhook HMAC. Webhook fails closed when empty. |

Razorpay stays in **test mode**. Do not enable live payments.

## 8. Manual configuration after deployment (do not do this yet)

1. Deploy the backend (with approval) and read the `HttpApiId` output.
2. Razorpay Dashboard -> Developers -> Webhooks -> Add webhook (test mode).
3. URL: the full HTTPS URL above.
4. Secret: generate a strong random value and store the same value as
   `RAZORPAY_WEBHOOK_SECRET` (never in git).
5. Events: `payment.captured`, `payment.failed`, `refund.processed`.
6. Keep `PAYMENTS_ENABLED=false` until keys, webhook secret and the deployed URL
   are all in place and approved.
