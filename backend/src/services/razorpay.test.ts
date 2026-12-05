import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../lib/config";
import { createRazorpayProvider } from "./razorpay";

const KEY_ID = "rzp_test_unit";
const KEY_SECRET = "unit-key-secret";
const WEBHOOK_SECRET = "unit-webhook-secret";

function hmac(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

function provider(env: Record<string, string> = {}) {
  return createRazorpayProvider(
    loadConfig({
      PAYMENTS_ENABLED: "true",
      RAZORPAY_KEY_ID: KEY_ID,
      RAZORPAY_KEY_SECRET: KEY_SECRET,
      ...env,
    } as NodeJS.ProcessEnv),
  );
}

describe("Razorpay provider", () => {
  it("verifies webhook signatures with RAZORPAY_WEBHOOK_SECRET, not RAZORPAY_KEY_SECRET", () => {
    const razorpay = provider({ RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET });
    const rawBody = JSON.stringify({ event: "payment.captured" });

    expect(razorpay.verifyWebhookSignature({ rawBody, signature: hmac(WEBHOOK_SECRET, rawBody) })).toBe(true);
    expect(razorpay.verifyWebhookSignature({ rawBody, signature: hmac(KEY_SECRET, rawBody) })).toBe(false);
  });

  it("verifies payment signatures with RAZORPAY_KEY_SECRET, not RAZORPAY_WEBHOOK_SECRET", () => {
    const razorpay = provider({ RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET });
    const orderId = "order_unit";
    const paymentId = "pay_unit";
    const payload = `${orderId}|${paymentId}`;

    expect(razorpay.verifyPaymentSignature({ orderId, paymentId, signature: hmac(KEY_SECRET, payload) })).toBe(true);
    expect(razorpay.verifyPaymentSignature({ orderId, paymentId, signature: hmac(WEBHOOK_SECRET, payload) })).toBe(false);
  });

  it("stays usable but rejects webhooks when the webhook secret is missing", () => {
    const razorpay = provider();
    const rawBody = "{}";

    expect(razorpay.configured).toBe(true);
    expect(razorpay.keyId).toBe(KEY_ID);
    expect(razorpay.verifyWebhookSignature({ rawBody, signature: hmac(KEY_SECRET, rawBody) })).toBe(false);
  });

  it("returns the unconfigured provider when payments are disabled", () => {
    const razorpay = createRazorpayProvider(
      loadConfig({
        PAYMENTS_ENABLED: "false",
        RAZORPAY_KEY_ID: KEY_ID,
        RAZORPAY_KEY_SECRET: KEY_SECRET,
        RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
      } as NodeJS.ProcessEnv),
    );

    expect(razorpay.configured).toBe(false);
    expect(razorpay.keyId).toBe("");
    expect(razorpay.verifyWebhookSignature({ rawBody: "{}", signature: hmac(WEBHOOK_SECRET, "{}") })).toBe(false);
  });
});
