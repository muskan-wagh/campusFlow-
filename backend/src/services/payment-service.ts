import {
  UserRole,
  paymentByStatusGsi2,
  paymentKey,
  paymentLookupGsi1,
  refundKey,
  refundLookupGsi1,
  WORKSHOP_FEE_AMOUNT_MINOR,
  WORKSHOP_FEE_PURPOSE,
} from "@campusflow/contracts";
import type {
  CreatePaymentOrderRequest,
  CreateRefundRequest,
  PaginatedResponse,
  PaymentListQuery,
  PaymentOrderResponse,
  PaymentView,
  RefundView,
  VerifyPaymentRequest,
} from "@campusflow/contracts";
import type { RequestUser } from "../auth/context";
import type { EntityStore } from "../db/entity-store";
import { queryAll } from "../db/entity-store";
import type { UserRepository } from "../repositories/user-repository";
import type { AuditService } from "./audit";
import type { NotificationService } from "./notifications";
import type { RazorpayProvider } from "./razorpay";
import { AppError, badRequest, conflict, forbidden } from "../lib/errors";
import { newId, nowIso } from "../lib/ids";
import { asObject, optionalNumber, optionalString, paginate } from "../lib/validate";

interface PaymentItem {
  PK: string;
  SK: string;
  GSI1PK: string;
  GSI1SK: string;
  GSI2PK: string;
  GSI2SK: string;
  paymentId: string;
  userId: string;
  purpose: string;
  amountMinor: number;
  currency: "INR";
  status: PaymentView["status"];
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignatureVerified?: boolean;
  failureReason?: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

interface RefundItem {
  PK: string;
  SK: string;
  GSI1PK: string;
  GSI1SK: string;
  refundId: string;
  paymentId: string;
  userId: string;
  amountMinor: number;
  currency: "INR";
  status: RefundView["status"];
  razorpayRefundId?: string;
  reason?: string;
  createdAt: string;
  updatedAt: string;
}

interface OrderLookupItem {
  PK: string;
  SK: string;
  paymentId: string;
  userId: string;
}

export interface PaymentServiceDeps {
  store: EntityStore;
  users: UserRepository;
  audit: AuditService;
  notifications: NotificationService;
  provider: RazorpayProvider;
}

const FINAL_STATUSES = new Set(["CAPTURED", "FAILED", "REFUNDED"]);

export class PaymentService {
  constructor(private readonly deps: PaymentServiceDeps) {}

  async createOrder(actor: RequestUser, input: CreatePaymentOrderRequest, requestId: string): Promise<PaymentOrderResponse> {
    this.requireStudent(actor);
    const body = asObject(input);
    if (body.purpose !== WORKSHOP_FEE_PURPOSE) {
      throw badRequest(`Only ${WORKSHOP_FEE_PURPOSE} payments are supported`);
    }
    if (!this.deps.provider.configured) {
      throw new AppError(503, "PAYMENTS_NOT_CONFIGURED", "Razorpay test keys are not configured on the backend.");
    }
    const paymentId = newId();
    const now = nowIso();
    const order = await this.deps.provider.createOrder({
      amountMinor: WORKSHOP_FEE_AMOUNT_MINOR,
      receipt: `cf_${paymentId.slice(0, 30)}`,
      notes: { paymentId, userId: actor.userId, purpose: WORKSHOP_FEE_PURPOSE },
    });
    const status = "PENDING" as const;
    const item: PaymentItem = {
      ...paymentKey(actor.userId, now, paymentId),
      ...paymentLookupGsi1(paymentId),
      ...paymentByStatusGsi2(status, now, paymentId),
      paymentId,
      userId: actor.userId,
      purpose: WORKSHOP_FEE_PURPOSE,
      amountMinor: WORKSHOP_FEE_AMOUNT_MINOR,
      currency: "INR",
      status,
      razorpayOrderId: order.id,
      createdAt: now,
      updatedAt: now,
    };
    await this.deps.store.put(item as unknown as { PK: string; SK: string });
    await this.deps.store.put({
      PK: `RZP_ORDER#${order.id}`,
      SK: "PAYMENT",
      paymentId,
      userId: actor.userId,
    });
    await this.deps.audit.record({
      entityType: "Payment", entityId: paymentId, action: "PAYMENT_ORDER_CREATED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      after: { amountMinor: WORKSHOP_FEE_AMOUNT_MINOR, status, razorpayOrderId: order.id },
    });
    return {
      paymentId,
      razorpayOrderId: order.id,
      amountMinor: WORKSHOP_FEE_AMOUNT_MINOR,
      currency: "INR",
      keyId: this.deps.provider.keyId,
      status,
    };
  }

  async verifyPayment(actor: RequestUser, input: VerifyPaymentRequest, requestId: string): Promise<PaymentView> {
    this.requireStudent(actor);
    const body = asObject(input);
    const paymentId = String(body.paymentId ?? "").trim();
    const razorpayOrderId = String(body.razorpayOrderId ?? "").trim();
    const razorpayPaymentId = String(body.razorpayPaymentId ?? "").trim();
    const razorpaySignature = String(body.razorpaySignature ?? "").trim();
    if (!paymentId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      throw badRequest("paymentId, razorpayOrderId, razorpayPaymentId and razorpaySignature are required");
    }
    const payment = await this.findPaymentById(paymentId);
    if (!payment) throw new AppError(404, "NOT_FOUND", "Payment not found");
    if (payment.userId !== actor.userId) throw forbidden();
    if (payment.razorpayPaymentId === razorpayPaymentId && payment.status === "CAPTURED") {
      return this.toPaymentView(payment);
    }
    if (!this.deps.provider.verifyPaymentSignature({ orderId: razorpayOrderId, paymentId: razorpayPaymentId, signature: razorpaySignature })) {
      await this.updatePaymentStatus(payment, "FAILED", { failureReason: "Invalid Razorpay signature" });
      throw badRequest("Payment signature verification failed");
    }
    if (payment.razorpayOrderId !== razorpayOrderId) {
      throw badRequest("Razorpay order does not match this payment");
    }
    const providerPayment = await this.deps.provider.fetchPayment(razorpayPaymentId);
    if (providerPayment.order_id !== razorpayOrderId) throw badRequest("Provider payment order mismatch");
    if (providerPayment.amount !== payment.amountMinor) throw badRequest("Provider payment amount mismatch");
    if (providerPayment.status !== "captured" && providerPayment.status !== "authorized") {
      const failed = await this.updatePaymentStatus(payment, "FAILED", {
        razorpayPaymentId,
        failureReason: providerPayment.error_description ?? `Provider status: ${providerPayment.status}`,
      });
      return this.toPaymentView(failed);
    }
    const updated = await this.updatePaymentStatus(payment, "CAPTURED", {
      razorpayPaymentId,
      razorpaySignatureVerified: true,
    });
    await this.deps.audit.record({
      entityType: "Payment", entityId: paymentId, action: "PAYMENT_CAPTURED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      before: { status: payment.status }, after: { status: "CAPTURED" },
      metadata: { razorpayPaymentId, razorpayOrderId },
    });
    await this.notifyOwner(updated, "Payment successful", `Your workshop payment of ₹${(updated.amountMinor / 100).toFixed(2)} was verified.`);
    return this.toPaymentView(updated);
  }

  async reportFailure(actor: RequestUser, paymentId: string, reason: string | undefined, requestId: string): Promise<PaymentView> {
    const payment = await this.findPaymentById(paymentId);
    if (!payment) throw new AppError(404, "NOT_FOUND", "Payment not found");
    if (payment.userId !== actor.userId) throw forbidden();
    if (FINAL_STATUSES.has(payment.status)) return this.toPaymentView(payment);
    const updated = await this.updatePaymentStatus(payment, "FAILED", {
      failureReason: optionalString(reason, "reason", 300) ?? "Payment was not completed",
    });
    await this.deps.audit.record({
      entityType: "Payment", entityId: paymentId, action: "PAYMENT_FAILED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      before: { status: payment.status }, after: { status: "FAILED" }, metadata: { reason: updated.failureReason },
    });
    return this.toPaymentView(updated);
  }

  async webhook(rawBody: string, signature: string | undefined, eventId: string | undefined): Promise<{ processed: boolean }> {
    if (!signature || !this.deps.provider.verifyWebhookSignature({ rawBody, signature })) {
      throw new AppError(400, "INVALID_WEBHOOK_SIGNATURE", "Invalid Razorpay webhook signature");
    }
    let event: { event?: string; payload?: Record<string, { entity?: Record<string, unknown> }> };
    try {
      event = JSON.parse(rawBody) as typeof event;
    } catch {
      throw badRequest("Webhook body must be valid JSON");
    }
    const dedupeKey = eventId || `${event.event ?? "unknown"}:${String(event.payload?.payment?.entity?.id ?? event.payload?.refund?.entity?.id ?? "")}`;
    const dedupePk = `WEBHOOK#${dedupeKey}`;
    const ttl = Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60;

    // Claim the event atomically before doing any work. A concurrent duplicate
    // loses the conditional write and is acknowledged without reprocessing.
    try {
      await this.deps.store.put({
        PK: dedupePk,
        SK: "PROCESSED",
        eventId: dedupeKey,
        eventType: event.event ?? "unknown",
        status: "IN_PROGRESS",
        claimedAt: nowIso(),
        ttl,
      }, { ifNotExists: true });
    } catch (err) {
      if (err instanceof AppError && err.code === "CONFLICT") return { processed: false };
      throw err;
    }

    try {
      const paymentEntity = event.payload?.payment?.entity;
      const refundEntity = event.payload?.refund?.entity;
      if (event.event === "payment.captured" && paymentEntity) {
        const orderId = String(paymentEntity.order_id ?? "");
        const lookup = await this.deps.store.get<OrderLookupItem>(`RZP_ORDER#${orderId}`, "PAYMENT");
        if (lookup) {
          const payment = await this.findPaymentById(lookup.paymentId);
          const webhookAmount = Number(paymentEntity.amount);
          const amountMatches = !Number.isFinite(webhookAmount) || webhookAmount === payment?.amountMinor;
          if (payment && amountMatches && !FINAL_STATUSES.has(payment.status)) {
            await this.updatePaymentStatus(payment, "CAPTURED", {
              razorpayPaymentId: String(paymentEntity.id ?? ""),
              razorpaySignatureVerified: false,
            });
          }
        }
      } else if (event.event === "payment.failed" && paymentEntity) {
        const orderId = String(paymentEntity.order_id ?? "");
        const lookup = await this.deps.store.get<OrderLookupItem>(`RZP_ORDER#${orderId}`, "PAYMENT");
        if (lookup) {
          const payment = await this.findPaymentById(lookup.paymentId);
          if (payment && !FINAL_STATUSES.has(payment.status)) {
            await this.updatePaymentStatus(payment, "FAILED", {
              razorpayPaymentId: String(paymentEntity.id ?? ""),
              failureReason: String(paymentEntity.error_description ?? "Provider reported failure"),
            });
          }
        }
      } else if (event.event === "refund.processed" && refundEntity) {
        const providerPaymentId = String(refundEntity.payment_id ?? "");
        const payment = await this.findPaymentByProviderId(providerPaymentId);
        if (payment) {
          const refunds = await this.listRefundsForPayment(payment.paymentId);
          const refund = refunds.find((r) => r.razorpayRefundId === String(refundEntity.id ?? ""));
          if (refund && refund.status !== "PROCESSED") {
            await this.deps.store.put({ ...refund, status: "PROCESSED", updatedAt: nowIso() } as unknown as { PK: string; SK: string });
          }
          const fullRefund = refunds.reduce((sum, r) => sum + r.amountMinor, 0) >= payment.amountMinor;
          await this.updatePaymentStatus(payment, fullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED", {});
        }
      }

      await this.deps.store.put({
        PK: dedupePk,
        SK: "PROCESSED",
        eventId: dedupeKey,
        eventType: event.event ?? "unknown",
        status: "PROCESSED",
        processedAt: nowIso(),
        ttl,
      });
      return { processed: true };
    } catch (err) {
      // Release the claim so Razorpay's retry can reprocess the event.
      await this.deps.store.delete(dedupePk, "PROCESSED").catch(() => undefined);
      throw err;
    }
  }

  async refund(actor: RequestUser, input: CreateRefundRequest, requestId: string): Promise<RefundView> {
    if (actor.role !== UserRole.TPO) throw forbidden("Only TPO can issue refunds");
    const body = asObject(input);
    const paymentId = String(body.paymentId ?? "").trim();
    if (!paymentId) throw badRequest("paymentId is required");
    const payment = await this.findPaymentById(paymentId);
    if (!payment) throw new AppError(404, "NOT_FOUND", "Payment not found");
    if (payment.status !== "CAPTURED" && payment.status !== "PARTIALLY_REFUNDED") {
      throw conflict("Only captured payments can be refunded");
    }
    if (!payment.razorpayPaymentId) throw conflict("Payment has no Razorpay payment ID");
    const previous = await this.listRefundsForPayment(paymentId);
    const alreadyRefunded = previous.filter((r) => r.status !== "FAILED").reduce((sum, r) => sum + r.amountMinor, 0);
    const remaining = payment.amountMinor - alreadyRefunded;
    if (remaining <= 0) throw conflict("Payment has already been fully refunded");
    const amountMinor = optionalNumber(body.amountMinor, "amountMinor", 1, remaining) ?? remaining;
    if (!Number.isInteger(amountMinor)) throw badRequest("amountMinor must be an integer");
    const reason = optionalString(body.reason, "reason", 300) ?? "CampusFlow refund";
    const providerRefund = await this.deps.provider.createRefund({
      paymentId: payment.razorpayPaymentId,
      amountMinor,
      notes: { paymentId, reason },
    });
    const now = nowIso();
    const refundId = newId();
    const refund: RefundItem = {
      ...refundKey(paymentId, now, refundId),
      ...refundLookupGsi1(refundId),
      refundId,
      paymentId,
      userId: payment.userId,
      amountMinor,
      currency: "INR",
      status: providerRefund.status === "processed" ? "PROCESSED" : "PENDING",
      razorpayRefundId: providerRefund.id,
      reason,
      createdAt: now,
      updatedAt: now,
    };
    await this.deps.store.put(refund as unknown as { PK: string; SK: string });
    const totalRefunded = alreadyRefunded + amountMinor;
    const status = totalRefunded >= payment.amountMinor ? "REFUNDED" : "PARTIALLY_REFUNDED";
    await this.updatePaymentStatus(payment, status, {});
    await this.deps.audit.record({
      entityType: "Payment", entityId: paymentId, action: "PAYMENT_REFUNDED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      after: { refundId, amountMinor, status, razorpayRefundId: providerRefund.id },
    });
    await this.notifyOwner(payment, "Refund processed", `A refund of ₹${(amountMinor / 100).toFixed(2)} was processed for your workshop payment.`);
    return this.toRefundView(refund);
  }

  async listMyPayments(actor: RequestUser, query: PaymentListQuery): Promise<PaginatedResponse<PaymentView>> {
    this.requireStudent(actor);
    const all = await queryAll<PaymentItem>((opts) => this.deps.store.query<PaymentItem>(`USER#${actor.userId}`, "PAYMENT#", opts));
    return this.paginatePayments(all, query);
  }

  async listAllPayments(actor: RequestUser, query: PaymentListQuery): Promise<PaginatedResponse<PaymentView>> {
    if (actor.role !== UserRole.TPO) throw forbidden();
    const statuses = query.status ? [query.status] : ["CREATED", "PENDING", "AUTHORIZED", "CAPTURED", "FAILED", "REFUND_PENDING", "PARTIALLY_REFUNDED", "REFUNDED"];
    const all: PaymentItem[] = [];
    for (const status of statuses) {
      const items = await queryAll<PaymentItem>((opts) =>
        this.deps.store.queryGsi2<PaymentItem>(`PAYMENT_STATUS#${status}`, undefined, opts));
      all.push(...items);
    }
    return this.paginatePayments(Array.from(new Map(all.map((p) => [p.paymentId, p])).values()), query);
  }

  async getPayment(actor: RequestUser, paymentId: string): Promise<PaymentView> {
    const payment = await this.findPaymentById(paymentId);
    if (!payment) throw new AppError(404, "NOT_FOUND", "Payment not found");
    if (actor.role !== UserRole.TPO && payment.userId !== actor.userId) throw forbidden();
    return this.toPaymentView(payment);
  }

  private paginatePayments(all: PaymentItem[], query: PaymentListQuery): PaginatedResponse<PaymentView> {
    const filtered = all
      .filter((p) => !query.status || p.status === query.status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const page = paginate(filtered, Math.min(Math.max(query.limit ?? 20, 1), 100), query.cursor);
    return { ...page, items: page.items.map((p) => this.toPaymentView(p)) };
  }

  private requireStudent(actor: RequestUser): void {
    if (actor.role !== UserRole.STUDENT) throw forbidden();
  }

  private async findPaymentById(paymentId: string): Promise<PaymentItem | null> {
    const page = await this.deps.store.queryGsi1<PaymentItem>(paymentLookupGsi1(paymentId).GSI1PK, "PAYMENT", { limit: 1 });
    return page.items[0] ?? null;
  }

  private async findPaymentByProviderId(providerPaymentId: string): Promise<PaymentItem | null> {
    const statuses = ["CREATED", "PENDING", "AUTHORIZED", "CAPTURED", "FAILED", "REFUND_PENDING", "PARTIALLY_REFUNDED", "REFUNDED"];
    for (const status of statuses) {
      const items = await queryAll<PaymentItem>((opts) =>
        this.deps.store.queryGsi2<PaymentItem>(`PAYMENT_STATUS#${status}`, undefined, opts));
      const match = items.find((p) => p.razorpayPaymentId === providerPaymentId);
      if (match) return match;
    }
    return null;
  }

  private async listRefundsForPayment(paymentId: string): Promise<RefundItem[]> {
    return queryAll<RefundItem>((opts) => this.deps.store.query<RefundItem>(`PAYMENT#${paymentId}`, "REFUND#", opts));
  }

  private async updatePaymentStatus(
    payment: PaymentItem,
    status: PaymentItem["status"],
    patch: Partial<Pick<PaymentItem, "razorpayPaymentId" | "razorpaySignatureVerified" | "failureReason">>,
  ): Promise<PaymentItem> {
    const now = nowIso();
    const updated: PaymentItem = {
      ...payment,
      ...patch,
      ...paymentByStatusGsi2(status, payment.createdAt, payment.paymentId),
      status,
      updatedAt: now,
    };
    await this.deps.store.put(updated as unknown as { PK: string; SK: string });
    return updated;
  }

  private async notifyOwner(payment: PaymentItem, title: string, message: string): Promise<void> {
    const user = await this.deps.users.getById(payment.userId);
    await this.deps.notifications.notify(
      { userId: payment.userId, email: user?.email, name: user?.name },
      {
        type: "PAYMENT_STATUS_CHANGED",
        title,
        message,
        entityType: "Payment",
        entityId: payment.paymentId,
        metadata: {
          status: payment.status,
          amountLabel: `₹${(payment.amountMinor / 100).toFixed(2)}`,
          reason: payment.failureReason,
        },
      },
    ).catch(() => undefined);
  }

  private toPaymentView(item: PaymentItem): PaymentView {
    return {
      paymentId: item.paymentId,
      userId: item.userId,
      purpose: item.purpose,
      amountMinor: item.amountMinor,
      currency: "INR",
      status: item.status,
      razorpayOrderId: item.razorpayOrderId,
      razorpayPaymentId: item.razorpayPaymentId,
      failureReason: item.failureReason,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  private toRefundView(item: RefundItem): RefundView {
    return {
      refundId: item.refundId,
      paymentId: item.paymentId,
      userId: item.userId,
      amountMinor: item.amountMinor,
      currency: "INR",
      status: item.status,
      razorpayRefundId: item.razorpayRefundId,
      reason: item.reason,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }
}
