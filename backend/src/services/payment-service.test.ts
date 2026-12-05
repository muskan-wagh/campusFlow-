import { describe, expect, it, beforeEach } from "vitest";
import { UserRole } from "@campusflow/contracts";
import type { RequestUser } from "../auth/context";
import { createTestCore, type FakeRazorpayProvider, type TestCore } from "../test-support/core";

describe("PaymentService", () => {
  let core: TestCore;
  let provider: FakeRazorpayProvider;

  beforeEach(async () => {
    core = await createTestCore();
    provider = core.razorpay as FakeRazorpayProvider;
  });

  async function studentActor() {
    return core.user(UserRole.STUDENT);
  }

  async function capturedPayment(actor: RequestUser) {
    const order = await core.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "req-1");
    provider.payments.set("pay_1", {
      id: "pay_1",
      order_id: order.razorpayOrderId,
      amount: order.amountMinor,
      currency: "INR",
      status: "captured",
    });
    const verified = await core.services.payments.verifyPayment(actor, {
      paymentId: order.paymentId,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: "pay_1",
      razorpaySignature: `sig_${order.razorpayOrderId}_pay_1`,
    }, "req-2");
    return { order, verified };
  }

  it("rejects unconfigured provider", async () => {
    const unconfigured = await createTestCore({ configuredPayments: false });
    const actor = await unconfigured.user(UserRole.STUDENT);
    await expect(unconfigured.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "r"))
      .rejects.toMatchObject({ code: "PAYMENTS_NOT_CONFIGURED" });
  });

  it("rejects non-student and unknown purpose", async () => {
    const tpo = await core.user(UserRole.TPO);
    await expect(core.services.payments.createOrder(tpo, { purpose: "WORKSHOP_FEE" }, "r")).rejects.toMatchObject({ code: "FORBIDDEN" });
    const student = await studentActor();
    await expect(core.services.payments.createOrder(student, { purpose: "OTHER" as "WORKSHOP_FEE" }, "r")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("creates and verifies a captured payment, then lists it", async () => {
    const actor = await studentActor();
    const { order, verified } = await capturedPayment(actor);
    expect(verified.status).toBe("CAPTURED");
    expect(verified.razorpayPaymentId).toBe("pay_1");

    const mine = await core.services.payments.listMyPayments(actor, {});
    expect(mine.items).toHaveLength(1);
    expect(mine.items[0].paymentId).toBe(order.paymentId);

    const tpo = await core.user(UserRole.TPO);
    const all = await core.services.payments.listAllPayments(tpo, { status: "CAPTURED" });
    expect(all.items).toHaveLength(1);

    const byId = await core.services.payments.getPayment(tpo, order.paymentId);
    expect(byId.status).toBe("CAPTURED");
  });

  it("marks invalid signatures and provider failures as FAILED", async () => {
    const actor = await studentActor();
    const order = await core.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "r");
    await expect(core.services.payments.verifyPayment(actor, {
      paymentId: order.paymentId,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: "pay_bad",
      razorpaySignature: "wrong",
    }, "r")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    const failedList = await core.services.payments.listMyPayments(actor, { status: "FAILED" });
    expect(failedList.items).toHaveLength(1);

    const second = await core.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "r");
    provider.payments.set("pay_failed", {
      id: "pay_failed",
      order_id: second.razorpayOrderId,
      amount: second.amountMinor,
      currency: "INR",
      status: "failed",
    });
    const result = await core.services.payments.verifyPayment(actor, {
      paymentId: second.paymentId,
      razorpayOrderId: second.razorpayOrderId,
      razorpayPaymentId: "pay_failed",
      razorpaySignature: `sig_${second.razorpayOrderId}_pay_failed`,
    }, "r");
    expect(result.status).toBe("FAILED");
  });

  it("supports explicit failure reporting idempotently", async () => {
    const actor = await studentActor();
    const order = await core.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "r");
    const failed = await core.services.payments.reportFailure(actor, order.paymentId, "User cancelled", "r");
    expect(failed.status).toBe("FAILED");
    const again = await core.services.payments.reportFailure(actor, order.paymentId, "User cancelled", "r");
    expect(again.status).toBe("FAILED");
  });

  it("processes signed webhooks once and deduplicates retries", async () => {
    const actor = await studentActor();
    const order = await core.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "r");
    const body = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_wh", order_id: order.razorpayOrderId, amount: order.amountMinor, status: "captured" } } },
    });
    const first = await core.services.payments.webhook(body, "whsec_test", "evt_1");
    expect(first.processed).toBe(true);
    const second = await core.services.payments.webhook(body, "whsec_test", "evt_1");
    expect(second.processed).toBe(false);
    const view = await core.services.payments.getPayment(actor, order.paymentId);
    expect(view.status).toBe("CAPTURED");

    await expect(core.services.payments.webhook(body, "bad", "evt_2")).rejects.toMatchObject({ code: "INVALID_WEBHOOK_SIGNATURE" });
  });

  it("processes concurrent duplicate deliveries exactly once via a conditional claim", async () => {
    const actor = await studentActor();
    const order = await core.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "r");
    const body = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_concurrent", order_id: order.razorpayOrderId, amount: order.amountMinor } } },
    });

    const results = await Promise.all([
      core.services.payments.webhook(body, "whsec_test", "evt_concurrent"),
      core.services.payments.webhook(body, "whsec_test", "evt_concurrent"),
    ]);

    expect(results.filter((r) => r.processed)).toHaveLength(1);
    expect(results.filter((r) => !r.processed)).toHaveLength(1);
    expect((await core.services.payments.getPayment(actor, order.paymentId)).status).toBe("CAPTURED");
  });

  it("deduplicates retries without an event id and acknowledges unknown events", async () => {
    const actor = await studentActor();
    const order = await core.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "r");
    const body = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_no_event_id", order_id: order.razorpayOrderId, amount: order.amountMinor } } },
    });
    expect((await core.services.payments.webhook(body, "whsec_test", undefined)).processed).toBe(true);
    expect((await core.services.payments.webhook(body, "whsec_test", undefined)).processed).toBe(false);

    const second = await core.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "r");
    const unknown = JSON.stringify({
      event: "payment.authorized",
      payload: { payment: { entity: { id: "pay_auth", order_id: second.razorpayOrderId } } },
    });
    expect((await core.services.payments.webhook(unknown, "whsec_test", "evt_unknown")).processed).toBe(true);
    expect((await core.services.payments.getPayment(actor, second.paymentId)).status).toBe("PENDING");
  });

  it("rejects malformed JSON only after the signature check passes", async () => {
    await expect(core.services.payments.webhook("{not json", "whsec_test", "evt_badjson"))
      .rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(core.services.payments.webhook("{not json", "bad", "evt_badjson"))
      .rejects.toMatchObject({ code: "INVALID_WEBHOOK_SIGNATURE" });
  });

  it("rejects webhooks cleanly when the webhook secret is not configured", async () => {
    const actor = await studentActor();
    const order = await core.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "r");
    provider.webhookSecret = "";
    const body = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_no_secret", order_id: order.razorpayOrderId, amount: order.amountMinor } } },
    });
    await expect(core.services.payments.webhook(body, "anything", "evt_no_secret"))
      .rejects.toMatchObject({ code: "INVALID_WEBHOOK_SIGNATURE" });
    expect((await core.services.payments.getPayment(actor, order.paymentId)).status).toBe("PENDING");
  });

  it("supports partial and full refunds with TPO-only access", async () => {
    const actor = await studentActor();
    const { order } = await capturedPayment(actor);
    const tpo = await core.user(UserRole.TPO);

    await expect(core.services.payments.refund(actor, { paymentId: order.paymentId }, "r")).rejects.toMatchObject({ code: "FORBIDDEN" });

    const partial = await core.services.payments.refund(tpo, { paymentId: order.paymentId, amountMinor: 20000, reason: "Partial" }, "r");
    expect(partial.status).toBe("PROCESSED");
    expect((await core.services.payments.getPayment(tpo, order.paymentId)).status).toBe("PARTIALLY_REFUNDED");

    const second = await core.services.payments.refund(tpo, { paymentId: order.paymentId }, "r");
    expect(second.amountMinor).toBe(29900);
    expect((await core.services.payments.getPayment(tpo, order.paymentId)).status).toBe("REFUNDED");

    await expect(core.services.payments.refund(tpo, { paymentId: order.paymentId }, "r")).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("blocks students from other students' payments and admin list", async () => {
    const actor = await studentActor();
    const { order } = await capturedPayment(actor);
    const other = await core.user(UserRole.STUDENT);
    // Same local role token resolves to a single user; check TPO list forbidden for students instead.
    await expect(core.services.payments.listAllPayments(actor, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await core.services.payments.getPayment(actor, order.paymentId)).userId).toBe(actor.userId);
    expect(other.userId).toBe(actor.userId);
  });

  it("verifies the same payment idempotently without creating a duplicate", async () => {
    const actor = await studentActor();
    const { order, verified } = await capturedPayment(actor);
    const again = await core.services.payments.verifyPayment(actor, {
      paymentId: order.paymentId,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: "pay_1",
      razorpaySignature: `sig_${order.razorpayOrderId}_pay_1`,
    }, "req-3");
    expect(again.status).toBe("CAPTURED");
    expect(again.paymentId).toBe(verified.paymentId);
    const mine = await core.services.payments.listMyPayments(actor, {});
    expect(mine.items).toHaveLength(1);
  });

  it("rejects order and amount mismatches from the provider", async () => {
    const actor = await studentActor();
    const order = await core.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "r");
    provider.payments.set("pay_mismatch", {
      id: "pay_mismatch",
      order_id: "order_other",
      amount: order.amountMinor,
      currency: "INR",
      status: "captured",
    });
    await expect(core.services.payments.verifyPayment(actor, {
      paymentId: order.paymentId,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: "pay_mismatch",
      razorpaySignature: `sig_${order.razorpayOrderId}_pay_mismatch`,
    }, "r")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    const second = await core.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "r");
    provider.payments.set("pay_amount", {
      id: "pay_amount",
      order_id: second.razorpayOrderId,
      amount: 1,
      currency: "INR",
      status: "captured",
    });
    await expect(core.services.payments.verifyPayment(actor, {
      paymentId: second.paymentId,
      razorpayOrderId: second.razorpayOrderId,
      razorpayPaymentId: "pay_amount",
      razorpaySignature: `sig_${second.razorpayOrderId}_pay_amount`,
    }, "r")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("prevents one student from reading or verifying another student's payment", async () => {
    const identity = await core.verifier.verifyAuthorizationHeader("Bearer local:STUDENT:student2@campusflow.local");
    const { UserService } = await import("./user-service");
    const otherStudent = (await new UserService(core.services.users).authenticateAndProvision(identity)).user;
    const actor = await studentActor();
    const order = await core.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "r");
    await expect(core.services.payments.getPayment(otherStudent, order.paymentId)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(core.services.payments.reportFailure(otherStudent, order.paymentId, "x", "r")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(core.services.payments.verifyPayment(otherStudent, {
      paymentId: order.paymentId,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: "pay_x",
      razorpaySignature: "sig",
    }, "r")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("ignores webhook capture with a mismatched amount and keeps final statuses", async () => {
    const actor = await studentActor();
    const order = await core.services.payments.createOrder(actor, { purpose: "WORKSHOP_FEE" }, "r");
    const mismatch = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_wh_bad", order_id: order.razorpayOrderId, amount: 1 } } },
    });
    await core.services.payments.webhook(mismatch, "whsec_test", "evt_bad");
    expect((await core.services.payments.getPayment(actor, order.paymentId)).status).toBe("PENDING");

    const failed = JSON.stringify({
      event: "payment.failed",
      payload: { payment: { entity: { id: "pay_wh_fail", order_id: order.razorpayOrderId, error_description: "Card declined" } } },
    });
    await core.services.payments.webhook(failed, "whsec_test", "evt_fail");
    const failedView = await core.services.payments.getPayment(actor, order.paymentId);
    expect(failedView.status).toBe("FAILED");
    expect(failedView.failureReason).toBe("Card declined");

    const lateCapture = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_wh_late", order_id: order.razorpayOrderId, amount: order.amountMinor } } },
    });
    await core.services.payments.webhook(lateCapture, "whsec_test", "evt_late");
    expect((await core.services.payments.getPayment(actor, order.paymentId)).status).toBe("FAILED");
  });

  it("processes refund webhooks idempotently", async () => {
    const actor = await studentActor();
    const { order } = await capturedPayment(actor);
    const tpo = await core.user(UserRole.TPO);
    const refund = await core.services.payments.refund(tpo, { paymentId: order.paymentId, amountMinor: 20000 }, "r");
    expect(refund.razorpayRefundId).toBeTruthy();
    const body = JSON.stringify({
      event: "refund.processed",
      payload: { refund: { entity: { id: refund.razorpayRefundId, payment_id: "pay_1", amount: 20000 } } },
    });
    const first = await core.services.payments.webhook(body, "whsec_test", "evt_refund_1");
    expect(first.processed).toBe(true);
    const second = await core.services.payments.webhook(body, "whsec_test", "evt_refund_1");
    expect(second.processed).toBe(false);
    const view = await core.services.payments.getPayment(tpo, order.paymentId);
    expect(view.status).toBe("PARTIALLY_REFUNDED");
  });
});
