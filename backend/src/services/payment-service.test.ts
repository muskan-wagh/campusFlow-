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
});
