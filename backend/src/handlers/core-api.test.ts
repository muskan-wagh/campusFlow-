import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { ApplicationStatus, UserRole } from "@campusflow/contracts";
import type { RequestUser } from "../auth/context";
import type { ApiGatewayHttpEvent } from "../lib/http";
import type { CoreServices } from "../services/core-services";
import { createTestCore } from "../test-support/core";
import { _resetCoreApiState, _setCoreApiState, handler as coreLambda } from "./core-api";

interface Harness {
  svc: CoreServices;
  tpo: RequestUser;
  student: RequestUser;
  recruiter: RequestUser;
  companyId: string;
  recruiterId: string;
  driveId: string;
  applicationId: string;
}

async function call(
  token: string | undefined,
  method: string,
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
): Promise<{ status: number; body: any }> {
  const event: ApiGatewayHttpEvent = {
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      "content-type": "application/json",
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    requestContext: { requestId: "req-test", stage: "test", http: { method, path } },
    rawQueryString: path.includes("?") ? path.split("?")[1] : undefined,
    queryStringParameters: Object.fromEntries(new URLSearchParams(path.split("?")[1] ?? "")),
  };
  const result = await coreLambda(event);
  return { status: result.statusCode, body: JSON.parse(result.body) };
}

async function setupRecruiterStudent(configuredPayments = false): Promise<Harness> {
  const core = await createTestCore({ configuredPayments });
  const tpo = await core.user(UserRole.TPO);
  const student = await core.user(UserRole.STUDENT);
  const recruiter = await core.user(UserRole.RECRUITER);
  _setCoreApiState({ services: core.services, verifier: core.verifier });

  const company = await call("test-tpo", "POST", "/v1/companies", { name: "Acme Corp", industry: "Software", location: "Bengaluru" });
  expect(company.status).toBe(201);
  const recruiterRes = await call("test-tpo", "POST", "/v1/recruiters", {
    email: "recruiter@campusflow.local",
    fullName: "Rita Recruiter",
    companyId: company.body.companyId,
  });
  expect(recruiterRes.status).toBe(201);
  const drive = await call("test-tpo", "POST", "/v1/drives", {
    companyId: company.body.companyId,
    title: "SDE Intern",
    applicationDeadline: new Date(Date.now() + 86400000 * 30).toISOString(),
    eligibility: { minCgpa: 7, allowedDepartments: ["CSE"], graduationYears: [2027] },
  });
  expect(drive.status).toBe(201);
  const assigned = await call("test-tpo", "POST", `/v1/drives/${drive.body.driveId}/assign-recruiter`, { recruiterId: recruiterRes.body.recruiterId });
  expect(assigned.status).toBe(200);
  const published = await call("test-tpo", "POST", `/v1/drives/${drive.body.driveId}/publish`);
  expect(published.status).toBe(200);

  await core.services.profiles.put(student.userId, student.email, student.cognitoSub, {
    fullName: "Sam Student",
    phone: "+919999999999",
    department: "CSE",
    graduationYear: 2027,
    cgpa: 8.2,
    skills: ["TypeScript", "Node"],
  });

  const applied = await call("test-student", "POST", `/v1/drives/${drive.body.driveId}/applications`, { coverNote: "Hire me" }, { "idempotency-key": "test-key-0001" });
  expect(applied.status).toBe(201);

  return {
    svc: core.services,
    tpo,
    student,
    recruiter,
    companyId: company.body.companyId,
    recruiterId: recruiterRes.body.recruiterId,
    driveId: drive.body.driveId,
    applicationId: applied.body.applicationId,
  };
}

describe("core API", () => {
  beforeEach(() => { _resetCoreApiState(); });
  afterEach(() => { _resetCoreApiState(); });

  it("matches routes when API Gateway prefixes the stage (e.g. /dev/v1/...)", async () => {
    const h = await setupRecruiterStudent();
    // simulate API Gateway HTTP API stage prefix in requestContext.http.path
    const event: ApiGatewayHttpEvent = {
      headers: { authorization: "Bearer test-tpo", "content-type": "application/json" },
      requestContext: { requestId: "req-test", stage: "dev", http: { method: "GET", path: "/dev/v1/admin/analytics/overview" } },
    };
    const result = await coreLambda(event);
    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.body).totals.applications).toBe(1);
    void h;
  });

  it("rejects unauthenticated and unknown requests", async () => {
    const core = await createTestCore();
    _setCoreApiState({ services: core.services, verifier: core.verifier });
    const noAuth = await call(undefined, "GET", "/v1/drives");
    expect(noAuth.status).toBe(401);
    const unknown = await call("test-student", "GET", "/v1/does-not-exist");
    expect(unknown.status).toBe(404);
  });

  it("enforces RBAC for company and drive management", async () => {
    const core = await createTestCore();
    _setCoreApiState({ services: core.services, verifier: core.verifier });
    const studentCompany = await call("test-student", "POST", "/v1/companies", { name: "Bad Co" });
    expect(studentCompany.status).toBe(403);
    const studentDrives = await call("test-student", "GET", "/v1/admin/analytics/overview");
    expect(studentDrives.status).toBe(403);
    const recruiterCompanies = await call("test-recruiter", "GET", "/v1/companies");
    expect(recruiterCompanies.status).toBe(200);
    const recruiterAnalytics = await call("test-recruiter", "GET", "/v1/admin/audit-events");
    expect(recruiterAnalytics.status).toBe(403);
  });

  it("runs the TPO setup, student application and recruiter pipeline", async () => {
    const h = await setupRecruiterStudent();

    const duplicate = await call("test-student", "POST", `/v1/drives/${h.driveId}/applications`, { coverNote: "Hire me" }, { "idempotency-key": "test-key-0001" });
    expect(duplicate.status).toBe(201);
    expect(duplicate.body.applicationId).toBe(h.applicationId);

    const studentDrive = await call("test-student", "GET", `/v1/drives/${h.driveId}`);
    expect(studentDrive.body.hasApplied).toBe(true);
    expect(studentDrive.body.isEligible).toBe(true);

    const recruiterDrives = await call("test-recruiter", "GET", "/v1/recruiters/me/drives");
    expect(recruiterDrives.status).toBe(200);
    expect(recruiterDrives.body.items.map((d: { driveId: string }) => d.driveId)).toContain(h.driveId);

    const applicantList = await call("test-recruiter", "GET", `/v1/drives/${h.driveId}/applications?minCgpa=8`);
    expect(applicantList.status).toBe(200);
    expect(applicantList.body.items).toHaveLength(1);

    const review = await call("test-recruiter", "POST", `/v1/applications/${h.applicationId}/review`, { note: "Looks good" });
    expect(review.status).toBe(200);
    expect(review.body.status).toBe(ApplicationStatus.UNDER_REVIEW);

    const shortlist = await call("test-recruiter", "POST", `/v1/applications/${h.applicationId}/shortlist`);
    expect(shortlist.body.status).toBe(ApplicationStatus.SHORTLISTED);

    const interview = await call("test-recruiter", "POST", `/v1/applications/${h.applicationId}/interviews`, {
      roundType: "Technical",
      scheduledAt: new Date(Date.now() + 86400000 * 2).toISOString(),
      meetingLink: "https://meet.example.com/abc",
    });
    expect(interview.status).toBe(201);
    expect(interview.body.status).toBe("SCHEDULED");

    const studentInterviews = await call("test-student", "GET", "/v1/students/me/interviews");
    expect(studentInterviews.body.items).toHaveLength(1);

    const offer = await call("test-recruiter", "POST", `/v1/applications/${h.applicationId}/offer`, { title: "SDE Intern", ctc: "12 LPA" });
    expect(offer.status).toBe(201);
    expect(offer.body.status).toBe("ISSUED");

    const studentOffers = await call("test-student", "GET", "/v1/students/me/offers");
    expect(studentOffers.body.items).toHaveLength(1);
    const offerId = offer.body.offerId;
    const accept = await call("test-student", "PATCH", `/v1/offers/${offerId}/status`, { status: "ACCEPTED" });
    expect(accept.status).toBe(200);
    expect(accept.body.status).toBe("ACCEPTED");

    const notifications = await call("test-student", "GET", "/v1/notifications");
    expect(notifications.body.items.length).toBeGreaterThanOrEqual(3);
    const unread = await call("test-student", "GET", "/v1/notifications/unread-count");
    expect(unread.body.unreadCount).toBeGreaterThan(0);
    const firstId = notifications.body.items[0].notificationId;
    const markOne = await call("test-student", "POST", `/v1/notifications/${firstId}/read`);
    expect(markOne.body.markedRead).toBe(1);
    const markAll = await call("test-student", "POST", "/v1/notifications/read-all");
    expect(markAll.body.markedRead).toBeGreaterThanOrEqual(0);

    const analytics = await call("test-tpo", "GET", "/v1/admin/analytics/overview");
    expect(analytics.status).toBe(200);
    expect(analytics.body.totals.applications).toBe(1);
    expect(analytics.body.totals.offers).toBe(1);
    expect(analytics.body.totals.placedStudents).toBe(1);

    const audit = await call("test-tpo", "GET", "/v1/admin/audit-events?limit=100");
    expect(audit.status).toBe(200);
    expect(audit.body.items.some((e: { action: string }) => e.action === "OFFER_ISSUED")).toBe(true);

    const users = await call("test-tpo", "GET", "/v1/admin/users?role=RECRUITER");
    expect(users.status).toBe(200);
    expect(users.body.items).toHaveLength(1);
  });

  it("blocks ineligible applications and recruiter access to unassigned drives", async () => {
    const h = await setupRecruiterStudent();
    const otherDrive = await call("test-tpo", "POST", "/v1/drives", {
      companyId: h.companyId,
      title: "Data Analyst",
      applicationDeadline: new Date(Date.now() + 86400000 * 20).toISOString(),
      eligibility: { minCgpa: 9.5 },
    });
    await call("test-tpo", "POST", `/v1/drives/${otherDrive.body.driveId}/publish`);
    const denied = await call("test-student", "POST", `/v1/drives/${otherDrive.body.driveId}/applications`, {}, { "idempotency-key": "test-key-0002" });
    expect(denied.status).toBe(422);
    expect(denied.body.error.code).toBe("NOT_ELIGIBLE");

    const unassigned = await call("test-tpo", "POST", "/v1/drives", {
      companyId: h.companyId,
      title: "Unassigned Role",
      applicationDeadline: new Date(Date.now() + 86400000 * 20).toISOString(),
    });
    await call("test-tpo", "POST", `/v1/drives/${unassigned.body.driveId}/publish`);
    const recruiterAccess = await call("test-recruiter", "GET", `/v1/drives/${unassigned.body.driveId}`);
    expect(recruiterAccess.status).toBe(403);

    const badTransition = await call("test-recruiter", "PATCH", `/v1/applications/${h.applicationId}/status`, { status: ApplicationStatus.SELECTED });
    expect(badTransition.status).toBe(409);
  });

  it("returns PAYMENTS_NOT_CONFIGURED when Razorpay keys are absent", async () => {
    await setupRecruiterStudent(false);
    const order = await call("test-student", "POST", "/v1/payments/orders", { purpose: "WORKSHOP_FEE" });
    expect(order.status).toBe(503);
    expect(order.body.error.code).toBe("PAYMENTS_NOT_CONFIGURED");
  });

  it("supports payment create, verify, failure, list and refund with a provider", async () => {
    const h = await setupRecruiterStudent(true);
    const core = { services: h.svc };
    const order = await call("test-student", "POST", "/v1/payments/orders", { purpose: "WORKSHOP_FEE" });
    expect(order.status).toBe(201);
    expect(order.body.amountMinor).toBe(49900);

    const provider = h.svc.payments as unknown as { deps?: unknown };
    void provider;
    const fake = h.svc as unknown as { razorpay?: unknown };
    void fake;

    const razorpay = h.svc as unknown as { config: { razorpayKeyId?: string } };
    expect(razorpay.config.razorpayKeyId).toBe("rzp_test_fake");

    // Retrieve the fake provider through the service dependency in tests.
    const paymentsService = h.svc.payments as unknown as { deps: { provider: { payments: Map<string, any> } } };
    const providerMap = paymentsService.deps.provider.payments;
    providerMap.set("pay_test_1", { id: "pay_test_1", order_id: order.body.razorpayOrderId, amount: 49900, currency: "INR", status: "captured" });

    const verify = await call("test-student", "POST", "/v1/payments/verify", {
      paymentId: order.body.paymentId,
      razorpayOrderId: order.body.razorpayOrderId,
      razorpayPaymentId: "pay_test_1",
      razorpaySignature: `sig_${order.body.razorpayOrderId}_pay_test_1`,
    });
    expect(verify.status).toBe(200);
    expect(verify.body.status).toBe("CAPTURED");

    const myPayments = await call("test-student", "GET", "/v1/payments/me");
    expect(myPayments.body.items).toHaveLength(1);

    const allPayments = await call("test-tpo", "GET", "/v1/admin/payments?status=CAPTURED");
    expect(allPayments.body.items).toHaveLength(1);

    const refund = await call("test-tpo", "POST", `/v1/payments/${order.body.paymentId}/refund`, { reason: "Test refund" });
    expect(refund.status).toBe(200);
    expect(refund.body.status).toBe("PROCESSED");
    const after = await call("test-student", "GET", `/v1/payments/${order.body.paymentId}`);
    expect(after.body.status).toBe("REFUNDED");

    const failureOrder = await call("test-student", "POST", "/v1/payments/orders", { purpose: "WORKSHOP_FEE" });
    const failure = await call("test-student", "POST", `/v1/payments/${failureOrder.body.paymentId}/failure`, { reason: "User cancelled" });
    expect(failure.status).toBe(200);
    expect(failure.body.status).toBe("FAILED");

    void core;
  });

  it("does not gate job applications on payment", async () => {
    const h = await setupRecruiterStudent(false);
    const apps = await call("test-student", "GET", "/v1/students/me/applications");
    expect(apps.status).toBe(200);
    expect(apps.body.items).toHaveLength(1);
    expect(apps.body.items[0].applicationId).toBe(h.applicationId);
    const payments = await call("test-student", "GET", "/v1/payments/me");
    expect(payments.body.items).toHaveLength(0);
  });

  it("accepts signed Razorpay webhooks exactly once and rejects bad signatures", async () => {
    await setupRecruiterStudent(true);
    const order = await call("test-student", "POST", "/v1/payments/orders", { purpose: "WORKSHOP_FEE" });
    expect(order.status).toBe(201);
    const body = {
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_wh_http", order_id: order.body.razorpayOrderId, amount: order.body.amountMinor } } },
    };
    const headers = { "x-razorpay-signature": "whsec_test", "x-razorpay-event-id": "evt_http_1" };
    const first = await call(undefined, "POST", "/v1/payments/webhook", body, headers);
    expect(first.status).toBe(200);
    expect(first.body.processed).toBe(true);
    const duplicate = await call(undefined, "POST", "/v1/payments/webhook", body, headers);
    expect(duplicate.body.processed).toBe(false);
    const payment = await call("test-student", "GET", `/v1/payments/${order.body.paymentId}`);
    expect(payment.body.status).toBe("CAPTURED");

    const bad = await call(undefined, "POST", "/v1/payments/webhook", body, { "x-razorpay-signature": "nope", "x-razorpay-event-id": "evt_http_2" });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe("INVALID_WEBHOOK_SIGNATURE");
  });

  it("allows only TPO to change user roles/status and records an audit event", async () => {
    const h = await setupRecruiterStudent();
    const denied = await call("test-student", "PATCH", `/v1/admin/users/${h.student.userId}`, { role: "TPO" });
    expect(denied.status).toBe(403);

    const invalid = await call("test-tpo", "PATCH", `/v1/admin/users/${h.student.userId}`, { role: "HACKER" });
    expect(invalid.status).toBe(400);

    const self = await call("test-tpo", "PATCH", `/v1/admin/users/${h.tpo.userId}`, { role: UserRole.STUDENT });
    expect(self.status).toBe(403);

    const promoted = await call("test-tpo", "PATCH", `/v1/admin/users/${h.student.userId}`, { role: "RECRUITER" });
    expect(promoted.status).toBe(200);
    expect(promoted.body.role).toBe("RECRUITER");

    const users = await call("test-tpo", "GET", "/v1/admin/users?role=RECRUITER");
    expect(users.status).toBe(200);
    expect(users.body.items.some((u: any) => u.userId === h.student.userId)).toBe(true);

    const audit = await call("test-tpo", "GET", "/v1/admin/audit-events?limit=100");
    expect(audit.status).toBe(200);
    expect(audit.body.items.some((e: any) => e.action === "USER_ADMIN_UPDATED" && e.entityId === h.student.userId)).toBe(true);

    const missing = await call("test-tpo", "PATCH", "/v1/admin/users/nope", { status: "INACTIVE" });
    expect(missing.status).toBe(404);
  });

  it("supports DELETE for company soft-delete and drive archive with RBAC", async () => {
    const h = await setupRecruiterStudent();
    const studentDelete = await call("test-student", "DELETE", `/v1/companies/${h.companyId}`);
    expect(studentDelete.status).toBe(403);

    const withDrives = await call("test-tpo", "DELETE", `/v1/companies/${h.companyId}`);
    expect(withDrives.status).toBe(409);

    const empty = await call("test-tpo", "POST", "/v1/companies", { name: "Empty Corp" });
    expect(empty.status).toBe(201);
    const deleted = await call("test-tpo", "DELETE", `/v1/companies/${empty.body.companyId}`);
    expect(deleted.status).toBe(200);
    expect(deleted.body.active).toBe(false);

    const driveDeleted = await call("test-tpo", "DELETE", `/v1/drives/${h.driveId}`);
    expect(driveDeleted.status).toBe(200);
    expect(driveDeleted.body.status).toBe("ARCHIVED");
  });
});
