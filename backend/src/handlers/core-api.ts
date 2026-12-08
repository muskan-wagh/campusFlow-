import { ApplicationStatus, UserRole } from "@campusflow/contracts";
import type {
  ApplicationListQuery,
  AuditListQuery,
  CreateCompanyRequest,
  CreateDriveRequest,
  CreateInterviewRequest,
  CreatePaymentOrderRequest,
  CreateRecruiterRequest,
  CreateRefundRequest,
  DriveListQuery,
  IssueOfferRequest,
  NotificationListQuery,
  OfferFileUploadUrlRequest,
  PaymentListQuery,
  UpdateApplicationStatusRequest,
  UpdateCompanyRequest,
  UpdateDriveRequest,
  UpdateInterviewRequest,
  UpdateOfferStatusRequest,
  UpdateRecruiterRequest,
  VerifyPaymentRequest,
} from "@campusflow/contracts";
import type { RequestAuthContext } from "../auth/context";
import type { JwtVerifier } from "../auth/jwt";
import { createDevAwareVerifier } from "../auth/local-dev";
import { requireActiveUser } from "../auth/rbac";
import { AppError, badRequest, forbidden } from "../lib/errors";
import { jsonResponse, parseJsonBody, withHttpLogging } from "../lib/http";
import type { ApiGatewayHttpEvent, ApiGatewayHttpResult, RequestContext } from "../lib/http";
import { asObject } from "../lib/validate";
import { createCoreServices, type CoreServices } from "../services/core-services";
import { isDynamoMode } from "../services/runtime";
import { UserService } from "../services/user-service";

let cachedServices: CoreServices | null = null;
let cachedVerifier: JwtVerifier | null = null;

function services(): CoreServices {
  cachedServices ??= createCoreServices();
  return cachedServices;
}
function verifier(): JwtVerifier {
  cachedVerifier ??= createDevAwareVerifier({
    dynamoMode: isDynamoMode(process.env),
    createCognitoVerifier: () => services().createVerifier(),
  });
  return cachedVerifier;
}

export function _resetCoreApiState(): void {
  cachedServices = null;
  cachedVerifier = null;
}
export function _setCoreApiState(state: { services?: CoreServices; verifier?: JwtVerifier }): void {
  if (state.services) cachedServices = state.services;
  if (state.verifier) cachedVerifier = state.verifier;
}

function method(event: ApiGatewayHttpEvent): string {
  return (event.requestContext?.http?.method ?? "GET").toUpperCase();
}
function fullPath(event: ApiGatewayHttpEvent): string {
  return event.requestContext?.http?.path ?? "/";
}
function pathOnly(event: ApiGatewayHttpEvent): string {
  let p = fullPath(event).split("?")[0];
  // API Gateway HTTP APIs prefix requestContext.http.path with the stage
  // (e.g. /dev/v1/...). Strip it so route matching works on every deployment.
  const stage = event.requestContext?.stage;
  if (stage && stage !== "$default" && (p === `/${stage}` || p.startsWith(`/${stage}/`))) {
    p = p.slice(`/${stage}`.length) || "/";
  }
  return p;
}
function getHeader(event: ApiGatewayHttpEvent, name: string): string | undefined {
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(event.headers ?? {})) {
    if (key.toLowerCase() === target) return value;
  }
  return undefined;
}
function getQuery(event: ApiGatewayHttpEvent): Record<string, string | undefined> {
  const result: Record<string, string | undefined> = {};
  const fromParams = event.queryStringParameters ?? {};
  for (const [key, value] of Object.entries(fromParams)) result[key] = value;
  const raw = event.rawQueryString ?? (fullPath(event).includes("?") ? fullPath(event).split("?")[1] : "");
  if (raw) {
    for (const [key, value] of new URLSearchParams(raw)) result[key] = value;
  }
  return result;
}
function numeric(value: string | undefined): number | undefined {
  if (value === undefined || value === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}
function routeMatch(path: string, pattern: RegExp): RegExpMatchArray | null {
  return path.match(pattern);
}
function requestBody<T>(event: ApiGatewayHttpEvent): T {
  return parseJsonBody<T>(event);
}

async function authenticate(event: ApiGatewayHttpEvent): Promise<{ ctx: RequestAuthContext; svc: CoreServices }> {
  const svc = services();
  const identity = await verifier().verifyAuthorizationHeader(getHeader(event, "authorization"));
  const ctx = await new UserService(svc.users, svc.audit, svc.userInfo).authenticateAndProvision(identity);
  requireActiveUser(ctx.user);
  await svc.placement.linkRecruiterUser(ctx.user);
  return { ctx, svc };
}

async function route(event: ApiGatewayHttpEvent, request: RequestContext): Promise<ApiGatewayHttpResult> {
  const m = method(event);
  const path = pathOnly(event);
  const query = getQuery(event);

  // Razorpay webhook authenticates with its own signature, not a Cognito JWT.
  if (m === "POST" && path === "/v1/payments/webhook") {
    const svc = services();
    const raw = event.isBase64Encoded && event.body
      ? Buffer.from(event.body, "base64").toString("utf8")
      : event.body ?? "";
    const result = await svc.payments.webhook(
      raw,
      getHeader(event, "x-razorpay-signature"),
      getHeader(event, "x-razorpay-event-id"),
    );
    return jsonResponse(200, result, request.requestId);
  }

  const { ctx, svc } = await authenticate(event);

  // ---------------- Auth: sign-in role validation ----------------
  // The role selected on the sign-in screen is re-validated server-side against
  // the verified identity + authoritative user record. Client input is never
  // trusted; a mismatch or unknown role is rejected (no self-assignment).
  if (m === "POST" && path === "/v1/auth/validate-role") {
    const body = asObject(requestBody<Record<string, unknown>>(event));
    const result = new UserService(svc.users, svc.audit).validateSelectedRole(ctx, body.role);
    return jsonResponse(200, result, request.requestId);
  }

  // ---------------- Companies ----------------
  if (m === "POST" && path === "/v1/companies") {
    const body = requestBody<CreateCompanyRequest>(event);
    return jsonResponse(201, await svc.placement.createCompany(ctx.user, body, request.requestId), request.requestId);
  }
  if (m === "GET" && path === "/v1/companies") {
    return jsonResponse(200, await svc.placement.listCompanies(ctx.user, query), request.requestId);
  }
  let match = routeMatch(path, /^\/v1\/companies\/([^/]+)$/);
  if (match && m === "GET") {
    return jsonResponse(200, await svc.placement.getCompany(ctx.user, decodeURIComponent(match[1])), request.requestId);
  }
  if (match && m === "PATCH") {
    const body = requestBody<UpdateCompanyRequest>(event);
    return jsonResponse(200, await svc.placement.updateCompany(ctx.user, decodeURIComponent(match[1]), body, request.requestId), request.requestId);
  }
  if (match && m === "DELETE") {
    return jsonResponse(200, await svc.placement.deleteCompany(ctx.user, decodeURIComponent(match[1]), request.requestId), request.requestId);
  }

  // ---------------- Recruiters ----------------
  if (m === "POST" && path === "/v1/recruiters") {
    const body = requestBody<CreateRecruiterRequest>(event);
    return jsonResponse(201, await svc.placement.createRecruiter(ctx.user, body, request.requestId), request.requestId);
  }
  if (m === "GET" && path === "/v1/recruiters") {
    return jsonResponse(200, await svc.placement.listRecruiters(ctx.user, query), request.requestId);
  }
  if (m === "GET" && path === "/v1/recruiters/me") {
    return jsonResponse(200, { recruiter: await svc.placement.getMyRecruiterProfile(ctx.user) }, request.requestId);
  }
  if (m === "GET" && path === "/v1/recruiters/me/drives") {
    if (ctx.user.role !== UserRole.RECRUITER) throw forbidden();
    const driveQuery: DriveListQuery = { ...query };
    return jsonResponse(200, await svc.placement.listDrives(ctx.user, driveQuery, query), request.requestId);
  }
  match = routeMatch(path, /^\/v1\/recruiters\/([^/]+)$/);
  if (match && m === "PATCH") {
    const body = requestBody<UpdateRecruiterRequest>(event);
    return jsonResponse(200, await svc.placement.updateRecruiter(ctx.user, decodeURIComponent(match[1]), body, request.requestId), request.requestId);
  }

  // ---------------- Drives ----------------
  if (m === "POST" && path === "/v1/drives") {
    const body = requestBody<CreateDriveRequest>(event);
    return jsonResponse(201, await svc.placement.createDrive(ctx.user, body, request.requestId), request.requestId);
  }
  if (m === "GET" && path === "/v1/drives") {
    const driveQuery: DriveListQuery = {
      ...query,
      status: query.status as DriveListQuery["status"],
      eligibleOnly: query.eligibleOnly === "true",
      limit: numeric(query.limit),
    };
    return jsonResponse(200, await svc.placement.listDrives(ctx.user, driveQuery, query), request.requestId);
  }
  const driveAction = routeMatch(path, /^\/v1\/drives\/([^/]+)\/(publish|close|archive|assign-recruiter|eligibility-check|applications)$/);
  if (driveAction) {
    const driveId = decodeURIComponent(driveAction[1]);
    const action = driveAction[2];
    if (action === "publish" && m === "POST") {
      return jsonResponse(200, await svc.placement.publishDrive(ctx.user, driveId, request.requestId), request.requestId);
    }
    if (action === "close" && m === "POST") {
      return jsonResponse(200, await svc.placement.closeDrive(ctx.user, driveId, request.requestId), request.requestId);
    }
    if (action === "archive" && m === "POST") {
      return jsonResponse(200, await svc.placement.archiveDrive(ctx.user, driveId, request.requestId), request.requestId);
    }
    if (action === "assign-recruiter" && m === "POST") {
      const body = requestBody<{ recruiterId: string }>(event);
      return jsonResponse(200, await svc.placement.assignRecruiter(ctx.user, driveId, body, request.requestId), request.requestId);
    }
    if (action === "eligibility-check" && m === "POST") {
      return jsonResponse(200, await svc.placement.checkEligibility(ctx.user, driveId), request.requestId);
    }
    if (action === "applications" && m === "POST") {
      const body = requestBody<{ coverNote?: string }>(event);
      const application = await svc.placement.applyToDrive(
        ctx.user,
        driveId,
        body,
        getHeader(event, "idempotency-key") ?? "",
        request.requestId,
      );
      return jsonResponse(201, application, request.requestId);
    }
    if (action === "applications" && m === "GET") {
      const listQuery: ApplicationListQuery = {
        ...query,
        status: query.status as ApplicationStatus | undefined,
        minCgpa: numeric(query.minCgpa),
        maxCgpa: numeric(query.maxCgpa),
      };
      return jsonResponse(200, await svc.placement.listDriveApplications(ctx.user, driveId, listQuery), request.requestId);
    }
  }
  match = routeMatch(path, /^\/v1\/drives\/([^/]+)$/);
  if (match && m === "GET") {
    return jsonResponse(200, await svc.placement.getDrive(ctx.user, decodeURIComponent(match[1])), request.requestId);
  }
  if (match && (m === "PUT" || m === "PATCH")) {
    const body = requestBody<UpdateDriveRequest>(event);
    return jsonResponse(200, await svc.placement.updateDrive(ctx.user, decodeURIComponent(match[1]), body, request.requestId), request.requestId);
  }
  if (match && m === "DELETE") {
    // Drive deletion is an archive: applications and audit history are kept.
    return jsonResponse(200, await svc.placement.archiveDrive(ctx.user, decodeURIComponent(match[1]), request.requestId), request.requestId);
  }

  // ---------------- Applications ----------------
  if (m === "GET" && path === "/v1/students/me/applications") {
    const listQuery: ApplicationListQuery = { ...query, status: query.status as ApplicationStatus | undefined };
    return jsonResponse(200, await svc.placement.listMyApplications(ctx.user, listQuery), request.requestId);
  }
  const applicationAction = routeMatch(path, /^\/v1\/applications\/([^/]+)\/(review|shortlist|reject|select|status|interviews|offer)$/);
  if (applicationAction) {
    const applicationId = decodeURIComponent(applicationAction[1]);
    const action = applicationAction[2];
    if (action === "status" && m === "PATCH") {
      const body = requestBody<UpdateApplicationStatusRequest>(event);
      return jsonResponse(200, await svc.placement.updateApplicationStatus(ctx.user, applicationId, body, request.requestId), request.requestId);
    }
    if (["review", "shortlist", "reject", "select"].includes(action) && m === "POST") {
      const body = asObject(requestBody<Record<string, unknown>>(event));
      const status = action === "review"
        ? ApplicationStatus.UNDER_REVIEW
        : action === "shortlist"
          ? ApplicationStatus.SHORTLISTED
          : action === "select"
            ? ApplicationStatus.SELECTED
            : ApplicationStatus.REJECTED;
      const note = typeof body.note === "string" ? body.note : typeof body.reason === "string" ? body.reason : undefined;
      return jsonResponse(200, await svc.placement.updateApplicationStatus(ctx.user, applicationId, { status, note }, request.requestId), request.requestId);
    }
    if (action === "interviews" && m === "POST") {
      const body = requestBody<CreateInterviewRequest>(event);
      return jsonResponse(201, await svc.placement.scheduleInterview(ctx.user, applicationId, body, request.requestId), request.requestId);
    }
    if (action === "interviews" && m === "GET") {
      return jsonResponse(200, await svc.placement.listApplicationInterviews(ctx.user, applicationId), request.requestId);
    }
    if (action === "offer" && m === "POST") {
      const body = requestBody<IssueOfferRequest>(event);
      return jsonResponse(201, await svc.placement.issueOffer(ctx.user, applicationId, body, request.requestId), request.requestId);
    }
  }
  match = routeMatch(path, /^\/v1\/applications\/([^/]+)$/);
  if (match && m === "GET") {
    return jsonResponse(200, await svc.placement.getApplication(ctx.user, decodeURIComponent(match[1])), request.requestId);
  }

  // ---------------- Interviews ----------------
  if (m === "GET" && path === "/v1/students/me/interviews") {
    return jsonResponse(200, await svc.placement.listStudentInterviews(ctx.user), request.requestId);
  }
  match = routeMatch(path, /^\/v1\/interviews\/([^/]+)$/);
  if (match && (m === "PUT" || m === "PATCH")) {
    const body = requestBody<UpdateInterviewRequest>(event);
    return jsonResponse(200, await svc.placement.updateInterview(ctx.user, decodeURIComponent(match[1]), body, request.requestId), request.requestId);
  }

  // ---------------- Offers ----------------
  if (m === "GET" && path === "/v1/students/me/offers") {
    return jsonResponse(200, await svc.placement.listMyOffers(ctx.user), request.requestId);
  }
  const offerAction = routeMatch(path, /^\/v1\/offers\/([^/]+)\/(status|upload-url|complete|download-url)$/);
  if (offerAction) {
    const offerId = decodeURIComponent(offerAction[1]);
    const action = offerAction[2];
    if (action === "status" && (m === "PATCH" || m === "POST")) {
      const body = requestBody<UpdateOfferStatusRequest>(event);
      return jsonResponse(200, await svc.placement.updateOfferStatus(ctx.user, offerId, body, request.requestId), request.requestId);
    }
    if (action === "upload-url" && m === "POST") {
      const body = requestBody<OfferFileUploadUrlRequest>(event);
      return jsonResponse(200, await svc.placement.createOfferUploadUrl(ctx.user, offerId, body, request.requestId), request.requestId);
    }
    if (action === "complete" && m === "POST") {
      const body = asObject(requestBody<Record<string, unknown>>(event));
      const fileId = typeof body.fileId === "string" ? body.fileId.trim() : "";
      if (!fileId) throw badRequest("fileId is required");
      return jsonResponse(200, await svc.placement.completeOfferUpload(ctx.user, offerId, fileId, request.requestId), request.requestId);
    }
    if (action === "download-url" && m === "GET") {
      return jsonResponse(200, { offerId, ...(await svc.placement.createOfferDownloadUrl(ctx.user, offerId)) }, request.requestId);
    }
  }
  match = routeMatch(path, /^\/v1\/offers\/([^/]+)$/);
  if (match && m === "GET") {
    return jsonResponse(200, await svc.placement.getOffer(ctx.user, decodeURIComponent(match[1])), request.requestId);
  }

  // ---------------- Notifications ----------------
  if (m === "GET" && path === "/v1/notifications") {
    const listQuery: NotificationListQuery = {
      ...query,
      unreadOnly: query.unreadOnly === "true",
      limit: numeric(query.limit),
    };
    return jsonResponse(200, await svc.notifications.list(ctx.user.userId, listQuery), request.requestId);
  }
  if (m === "GET" && path === "/v1/notifications/unread-count") {
    return jsonResponse(200, { unreadCount: await svc.notifications.unreadCount(ctx.user.userId) }, request.requestId);
  }
  if (m === "POST" && path === "/v1/notifications/read-all") {
    return jsonResponse(200, { markedRead: await svc.notifications.markAllRead(ctx.user.userId) }, request.requestId);
  }
  match = routeMatch(path, /^\/v1\/notifications\/([^/]+)\/read$/);
  if (match && m === "POST") {
    return jsonResponse(200, { markedRead: await svc.notifications.markRead(ctx.user.userId, [decodeURIComponent(match[1])]) }, request.requestId);
  }

  // ---------------- Payments ----------------
  if (m === "POST" && path === "/v1/payments/orders") {
    const body = requestBody<CreatePaymentOrderRequest>(event);
    return jsonResponse(201, await svc.payments.createOrder(ctx.user, body, request.requestId), request.requestId);
  }
  if (m === "POST" && path === "/v1/payments/verify") {
    const body = requestBody<VerifyPaymentRequest>(event);
    return jsonResponse(200, await svc.payments.verifyPayment(ctx.user, body, request.requestId), request.requestId);
  }
  if (m === "GET" && path === "/v1/payments/me") {
    const listQuery: PaymentListQuery = { ...query, status: query.status as PaymentListQuery["status"], limit: numeric(query.limit) };
    return jsonResponse(200, await svc.payments.listMyPayments(ctx.user, listQuery), request.requestId);
  }
  if (m === "GET" && path === "/v1/admin/payments") {
    if (ctx.user.role !== UserRole.TPO) throw forbidden();
    const listQuery: PaymentListQuery = { ...query, status: query.status as PaymentListQuery["status"], limit: numeric(query.limit) };
    return jsonResponse(200, await svc.payments.listAllPayments(ctx.user, listQuery), request.requestId);
  }
  const paymentAction = routeMatch(path, /^\/v1\/payments\/([^/]+)\/(refund|failure)$/);
  if (paymentAction) {
    const paymentId = decodeURIComponent(paymentAction[1]);
    const action = paymentAction[2];
    if (action === "refund" && m === "POST") {
      const body = requestBody<Omit<CreateRefundRequest, "paymentId">>(event);
      return jsonResponse(200, await svc.payments.refund(ctx.user, { ...body, paymentId }, request.requestId), request.requestId);
    }
    if (action === "failure" && m === "POST") {
      const body = asObject(requestBody<Record<string, unknown>>(event));
      const reason = typeof body.reason === "string" ? body.reason : undefined;
      return jsonResponse(200, await svc.payments.reportFailure(ctx.user, paymentId, reason, request.requestId), request.requestId);
    }
  }
  match = routeMatch(path, /^\/v1\/payments\/([^/]+)$/);
  if (match && m === "GET") {
    return jsonResponse(200, await svc.payments.getPayment(ctx.user, decodeURIComponent(match[1])), request.requestId);
  }

  // ---------------- Admin: analytics, audit, users ----------------
  if (m === "GET" && path === "/v1/admin/analytics/overview") {
    return jsonResponse(200, await svc.placement.analyticsOverview(ctx.user), request.requestId);
  }
  if (m === "GET" && path === "/v1/admin/audit-events") {
    if (ctx.user.role !== UserRole.TPO) throw forbidden();
    const listQuery: AuditListQuery = {
      ...query,
      limit: numeric(query.limit),
    };
    return jsonResponse(200, await svc.audit.list(listQuery), request.requestId);
  }
  if (m === "GET" && path === "/v1/admin/users") {
    if (ctx.user.role !== UserRole.TPO) throw forbidden();
    const role = query.role as UserRole | undefined;
    if (role && !Object.values(UserRole).includes(role)) throw badRequest("role is invalid");
    const users = await svc.users.listUsers(role);
    return jsonResponse(200, {
      items: users.map((u) => ({
        userId: u.userId,
        email: u.email,
        role: u.role,
        status: u.status,
        name: u.name,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
      })),
    }, request.requestId);
  }
  match = routeMatch(path, /^\/v1\/admin\/users\/([^/]+)$/);
  if (match && m === "PATCH") {
    if (ctx.user.role !== UserRole.TPO) throw forbidden();
    const body = asObject(requestBody<Record<string, unknown>>(event));
    const patch: { role?: UserRole; status?: "ACTIVE" | "INACTIVE" } = {};
    if (body.role !== undefined) patch.role = body.role as UserRole;
    if (body.status !== undefined) patch.status = body.status as "ACTIVE" | "INACTIVE";
    const updated = await new UserService(svc.users, svc.audit).adminUpdateUser(
      ctx.user, decodeURIComponent(match[1]), patch, request.requestId,
    );
    return jsonResponse(200, updated, request.requestId);
  }

  throw new AppError(404, "NOT_FOUND", "Not found");
}

export async function coreApiHandler(event: ApiGatewayHttpEvent, request: RequestContext): Promise<ApiGatewayHttpResult> {
  return route(event, request);
}

export const handler = withHttpLogging("core-api", coreApiHandler);
