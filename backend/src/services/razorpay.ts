import { createHmac, timingSafeEqual } from "node:crypto";
import type { AppConfig } from "../lib/config";
import { AppError } from "../lib/errors";

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt?: string;
  status: string;
}

export interface RazorpayPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  error_description?: string;
}

export interface RazorpayRefund {
  id: string;
  payment_id: string;
  amount: number;
  currency: string;
  status: string;
}

export interface RazorpayProvider {
  readonly keyId: string;
  readonly configured: boolean;
  createOrder(input: { amountMinor: number; receipt: string; notes: Record<string, string> }): Promise<RazorpayOrder>;
  fetchPayment(paymentId: string): Promise<RazorpayPayment>;
  createRefund(input: { paymentId: string; amountMinor: number; notes: Record<string, string> }): Promise<RazorpayRefund>;
  verifyPaymentSignature(input: { orderId: string; paymentId: string; signature: string }): boolean;
  verifyWebhookSignature(input: { rawBody: string; signature: string }): boolean;
}

class RazorpayHttpProvider implements RazorpayProvider {
  readonly configured = true;
  constructor(
    readonly keyId: string,
    private readonly keySecret: string,
    private readonly webhookSecret?: string,
  ) {}

  private authHeader(): string {
    return `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64")}`;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(`https://api.razorpay.com/v1${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          authorization: this.authHeader(),
          "content-type": "application/json",
          accept: "application/json",
          ...(init?.headers as Record<string, string> | undefined),
        },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message = (body as { error?: { description?: string } })?.error?.description ?? `Razorpay request failed (${res.status})`;
        throw new AppError(502, "PAYMENT_PROVIDER_ERROR", message);
      }
      return body as T;
    } catch (err) {
      if (err instanceof AppError) throw err;
      if (err instanceof Error && err.name === "AbortError") {
        throw new AppError(504, "PAYMENT_PROVIDER_TIMEOUT", "Payment provider timed out");
      }
      throw new AppError(502, "PAYMENT_PROVIDER_ERROR", "Payment provider is unavailable");
    } finally {
      clearTimeout(timer);
    }
  }

  async createOrder(input: { amountMinor: number; receipt: string; notes: Record<string, string> }): Promise<RazorpayOrder> {
    return this.request<RazorpayOrder>("/orders", {
      method: "POST",
      body: JSON.stringify({
        amount: input.amountMinor,
        currency: "INR",
        receipt: input.receipt,
        notes: input.notes,
        payment_capture: 1,
      }),
    });
  }

  async fetchPayment(paymentId: string): Promise<RazorpayPayment> {
    return this.request<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}`);
  }

  async createRefund(input: { paymentId: string; amountMinor: number; notes: Record<string, string> }): Promise<RazorpayRefund> {
    return this.request<RazorpayRefund>(`/payments/${encodeURIComponent(input.paymentId)}/refunds`, {
      method: "POST",
      body: JSON.stringify({ amount: input.amountMinor, notes: input.notes, speed: "normal" }),
    });
  }

  verifyPaymentSignature(input: { orderId: string; paymentId: string; signature: string }): boolean {
    const expected = createHmac("sha256", this.keySecret)
      .update(`${input.orderId}|${input.paymentId}`)
      .digest("hex");
    return safeEqual(expected, input.signature);
  }

  verifyWebhookSignature(input: { rawBody: string; signature: string }): boolean {
    if (!this.webhookSecret) return false;
    const expected = createHmac("sha256", this.webhookSecret).update(input.rawBody).digest("hex");
    return safeEqual(expected, input.signature);
  }
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export class UnconfiguredRazorpayProvider implements RazorpayProvider {
  readonly keyId = "";
  readonly configured = false;
  private fail(): never {
    throw new AppError(
      503,
      "PAYMENTS_NOT_CONFIGURED",
      "Razorpay test keys are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET on the backend; never expose the secret to clients.",
    );
  }
  async createOrder(): Promise<RazorpayOrder> { return this.fail(); }
  async fetchPayment(): Promise<RazorpayPayment> { return this.fail(); }
  async createRefund(): Promise<RazorpayRefund> { return this.fail(); }
  verifyPaymentSignature(): boolean { return false; }
  verifyWebhookSignature(): boolean { return false; }
}

export function createRazorpayProvider(config: AppConfig): RazorpayProvider {
  if (!config.paymentsEnabled || !config.razorpayKeyId || !config.razorpayKeySecret) {
    return new UnconfiguredRazorpayProvider();
  }
  return new RazorpayHttpProvider(config.razorpayKeyId, config.razorpayKeySecret, config.razorpayWebhookSecret);
}
