import { UserRole } from "@campusflow/contracts";
import type { RequestUser } from "../auth/context";
import { LocalDevJwtVerifier } from "../auth/local-dev";
import { InMemoryEntityStore } from "../db/entity-store";
import { loadConfig } from "../lib/config";
import { InMemoryFileRepository } from "../repositories/file-repository";
import { InMemoryStudentProfileRepository } from "../repositories/student-profile-repository";
import { InMemoryUserRepository } from "../repositories/user-repository";
import { AuditService } from "../services/audit";
import type { CoreServices } from "../services/core-services";
import { FakeS3PresignService } from "../services/s3-presign";
import {
  InMemoryRealtimePublisher,
  LogEmailService,
  NotificationService,
  type EmailService,
} from "../services/notifications";
import { PaymentService } from "../services/payment-service";
import { PlacementService } from "../services/placement-service";
import type { RazorpayProvider } from "../services/razorpay";
import { UserService } from "../services/user-service";

export class FakeRazorpayProvider implements RazorpayProvider {
  readonly keyId = "rzp_test_fake";
  readonly configured = true;
  public payments = new Map<string, { id: string; order_id: string; amount: number; currency: string; status: string }>();
  public refunds: Array<{ id: string; payment_id: string; amount: number; currency: string; status: string }> = [];
  public webhookSecret = "whsec_test";

  async createOrder(input: { amountMinor: number; receipt: string }): Promise<{ id: string; amount: number; currency: string; receipt: string; status: string }> {
    return { id: `order_${input.receipt}`, amount: input.amountMinor, currency: "INR", receipt: input.receipt, status: "created" };
  }
  async fetchPayment(paymentId: string): Promise<{ id: string; order_id: string; amount: number; currency: string; status: string }> {
    const payment = this.payments.get(paymentId);
    if (!payment) throw new Error("Fake payment not found");
    return payment;
  }
  async createRefund(input: { paymentId: string; amountMinor: number }): Promise<{ id: string; payment_id: string; amount: number; currency: string; status: string }> {
    const refund = { id: `refund_${this.refunds.length + 1}`, payment_id: input.paymentId, amount: input.amountMinor, currency: "INR", status: "processed" };
    this.refunds.push(refund);
    return refund;
  }
  verifyPaymentSignature(input: { orderId: string; paymentId: string; signature: string }): boolean {
    return input.signature === `sig_${input.orderId}_${input.paymentId}`;
  }
  verifyWebhookSignature(input: { rawBody: string; signature: string }): boolean {
    return input.signature === this.webhookSecret;
  }
}

export interface TestCore {
  services: CoreServices;
  verifier: LocalDevJwtVerifier;
  razorpay: RazorpayProvider;
  user(role: UserRole): Promise<RequestUser>;
}

export async function createTestCore(options?: {
  configuredPayments?: boolean;
  emailEnabled?: boolean;
  email?: EmailService;
}): Promise<TestCore> {
  const config = loadConfig({
    STAGE: "test",
    AUTH_STORE: "memory",
    DOCUMENTS_BUCKET_NAME: "test-documents",
    PAYMENTS_ENABLED: "true",
    RAZORPAY_KEY_ID: options?.configuredPayments === false ? "" : "rzp_test_fake",
    RAZORPAY_KEY_SECRET: options?.configuredPayments === false ? "" : "secret",
    EMAIL_ENABLED: options?.emailEnabled ? "true" : "false",
    SES_FROM_EMAIL: options?.emailEnabled ? "noreply@campusflow.test" : "",
    SES_REGION: "ap-southeast-2",
    APP_BASE_URL: "https://app.campusflow.test",
  } as NodeJS.ProcessEnv);

  const store = new InMemoryEntityStore();
  const users = new InMemoryUserRepository();
  const profiles = new InMemoryStudentProfileRepository();
  const files = new InMemoryFileRepository();
  const s3 = new FakeS3PresignService();
  const realtime = new InMemoryRealtimePublisher();
  const notifications = new NotificationService(store, options?.email ?? new LogEmailService(), realtime, config);
  const audit = new AuditService(store);
  const placement = new PlacementService({ store, users, profiles, files, s3, audit, notifications, config });
  const razorpay = options?.configuredPayments === false ? unconfiguredProvider() : new FakeRazorpayProvider();
  const payments = new PaymentService({ store, users, audit, notifications, provider: razorpay });

  const services: CoreServices = {
    config,
    users,
    profiles,
    files,
    store,
    s3,
    audit,
    notifications,
    realtime,
    placement,
    payments,
    // Tests use the local verifier, which always supplies an email claim.
    userInfo: { resolveEmail: async () => undefined },
    createVerifier: () => new LocalDevJwtVerifier(),
  };

  const verifier = new LocalDevJwtVerifier();
  const service = new UserService(users);
  async function user(role: UserRole): Promise<RequestUser> {
    const identity = await verifier.verifyAuthorizationHeader(`Bearer local:${role}:${role.toLowerCase()}@campusflow.local`);
    return (await service.authenticateAndProvision(identity)).user;
  }

  return { services, verifier, razorpay, user };
}

function unconfiguredProvider(): RazorpayProvider {
  const fail = () => { throw new Error("unconfigured"); };
  return {
    keyId: "",
    configured: false,
    createOrder: fail,
    fetchPayment: fail,
    createRefund: fail,
    verifyPaymentSignature: () => false,
    verifyWebhookSignature: () => false,
  };
}
