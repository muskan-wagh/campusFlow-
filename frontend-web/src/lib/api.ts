import { getValidAccessToken, signOut } from "./auth";
import { resolveApiBaseUrl } from "./api-base";

const resolvedApiBase = resolveApiBaseUrl(process.env.NEXT_PUBLIC_API_BASE_URL, process.env.NODE_ENV);
if (resolvedApiBase.warning && typeof console !== "undefined") {
  console.warn(`[campusflow] ${resolvedApiBase.warning}`);
}
const API_BASE = resolvedApiBase.url;

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type QueryValue = string | number | boolean | null | undefined;

function toQuery(params?: Record<string, QueryValue>): string {
  if (!params) return "";
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

function id(value: string): string {
  return encodeURIComponent(value);
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getValidAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      signOut();
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("campusflow:unauthorized"));
    }
    const error = (data as { error?: { message?: string; code?: string; details?: unknown } })?.error;
    const msg = error?.message ?? `Request failed (${res.status})`;
    throw new ApiError(res.status, msg, error?.code, error?.details);
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// Shared primitives (mirrors packages/contracts/src/placement.ts)
// ---------------------------------------------------------------------------

export type Role = "STUDENT" | "TPO" | "RECRUITER";
export type DriveStatus = "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED";
export type ApplicationStatus =
  | "APPLIED"
  | "UNDER_REVIEW"
  | "SHORTLISTED"
  | "REJECTED"
  | "INTERVIEW_SCHEDULED"
  | "SELECTED"
  | "OFFERED"
  | "DECLINED";
export type InterviewRoundStatus = "SCHEDULED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
export type OfferStatus = "ISSUED" | "ACCEPTED" | "DECLINED" | "WITHDRAWN";
export type PaymentStatus =
  | "CREATED"
  | "PENDING"
  | "AUTHORIZED"
  | "CAPTURED"
  | "FAILED"
  | "REFUND_PENDING"
  | "PARTIALLY_REFUNDED"
  | "REFUNDED";
export type RefundStatus = "REQUESTED" | "PENDING" | "PROCESSED" | "FAILED";

export type PaginatedResponse<T> = {
  items: T[];
  nextCursor?: string;
};

export type PaginationQuery = {
  limit?: number;
  cursor?: string;
};

export type MeResponse = {
  user: {
    userId: string;
    email: string;
    role: Role;
    name?: string;
    phone?: string;
    status: "ACTIVE" | "INACTIVE";
    createdAt?: string;
    updatedAt?: string;
  };
  studentProfile?: {
    userId?: string;
    profileExists?: boolean;
    completionPercentage: number;
    resumeUploaded: boolean;
  };
};

export type StudentProfile = {
  userId: string;
  fullName: string;
  phone: string;
  email: string;
  department: string;
  graduationYear: number | null;
  cgpa: number | null;
  skills: string[];
  resumeFileId?: string;
  completionPercentage: number;
  updatedAt: string;
};

export type StudentProfileCompletion = {
  userId: string;
  completionPercentage: number;
  missingFields: string[];
};

export type UpsertStudentProfileRequest = {
  fullName?: string;
  phone?: string;
  department?: string;
  graduationYear?: number;
  cgpa?: number;
  skills?: string[];
};

export type ResumeUploadUrlResponse = {
  fileId: string;
  uploadUrl: string;
  method: "PUT";
  expiresInSeconds: number;
  requiredHeaders: Record<string, string>;
  maxSizeBytes: number;
  allowedContentTypes: readonly string[];
};

export type ResumeFileView = {
  fileId: string;
  ownerId: string;
  kind: "RESUME";
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  status: "PENDING_UPLOAD" | "UPLOADED";
};

export type CompleteResumeUploadResponse = {
  file: ResumeFileView;
  profileResumeFileId: string;
};

export type FileDownloadUrlResponse = {
  fileId: string;
  downloadUrl: string;
  expiresInSeconds: number;
  fileName: string;
  contentType: string;
};

// ---------------------------------------------------------------------------
// Companies
// ---------------------------------------------------------------------------

export type CompanyView = {
  companyId: string;
  name: string;
  website?: string;
  industry?: string;
  location?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreateCompanyRequest = {
  name: string;
  website?: string;
  industry?: string;
  location?: string;
};

export type UpdateCompanyRequest = Partial<CreateCompanyRequest> & { active?: boolean };

// ---------------------------------------------------------------------------
// Recruiters
// ---------------------------------------------------------------------------

export type RecruiterSummary = {
  recruiterId: string;
  email: string;
  fullName: string;
  companyId?: string;
  companyName?: string;
  designation?: string;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type CreateRecruiterRequest = {
  email: string;
  fullName: string;
  companyId: string;
  designation?: string;
};

export type UpdateRecruiterRequest = {
  fullName?: string;
  companyId?: string;
  designation?: string;
  active?: boolean;
};

// ---------------------------------------------------------------------------
// Drives
// ---------------------------------------------------------------------------

export type EligibilityCriteria = {
  minCgpa?: number;
  allowedDepartments?: string[];
  allowedGraduationYears?: number[];
  requiredSkills?: string[];
  requireResume?: boolean;
  notes?: string;
};

export type EligibilityReason = {
  code: string;
  message: string;
};

export type DriveView = {
  driveId: string;
  companyId: string;
  companyName: string;
  title: string;
  description?: string;
  jobLocation?: string;
  employmentType?: string;
  status: DriveStatus;
  applicationDeadline: string;
  driveDate?: string;
  eligibility: EligibilityCriteria;
  createdByUserId: string;
  publishedAt?: string;
  closedAt?: string;
  assignedRecruiterIds: string[];
  createdAt: string;
  updatedAt: string;
  isEligible?: boolean;
  eligibilityReasons?: EligibilityReason[];
  hasApplied?: boolean;
  applicationId?: string;
  applicationCount?: number;
};

export type CreateDriveRequest = {
  companyId: string;
  title: string;
  description?: string;
  jobLocation?: string;
  employmentType?: string;
  applicationDeadline: string;
  driveDate?: string;
  eligibility?: EligibilityCriteria;
};

export type UpdateDriveRequest = Partial<CreateDriveRequest>;

export type DriveListQuery = PaginationQuery & {
  q?: string;
  branch?: string;
  jobType?: string;
  location?: string;
  status?: DriveStatus;
  eligibleOnly?: boolean;
  companyId?: string;
};

export type EligibilityCheckResponse = {
  driveId: string;
  studentId: string;
  eligible: boolean;
  reasons: EligibilityReason[];
};

export type AssignRecruiterResponse = {
  driveId: string;
  recruiter: RecruiterSummary;
};

// ---------------------------------------------------------------------------
// Applications
// ---------------------------------------------------------------------------

export type StatusHistoryEntry = {
  status: ApplicationStatus;
  at: string;
  byUserId: string;
  note?: string;
};

export type ApplicationView = {
  applicationId: string;
  driveId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  department?: string;
  graduationYear?: number;
  cgpa?: number;
  skills?: string[];
  companyId: string;
  companyName: string;
  driveTitle: string;
  status: ApplicationStatus;
  resumeFileId?: string;
  coverNote?: string;
  appliedAt: string;
  statusUpdatedAt: string;
  statusUpdatedByUserId: string;
  allowedNextStatuses: ApplicationStatus[];
  timeline?: StatusHistoryEntry[];
};

export type ApplicationListQuery = PaginationQuery & {
  status?: ApplicationStatus;
  q?: string;
  department?: string;
  minCgpa?: number;
  maxCgpa?: number;
};

export type ApplyToDriveRequest = {
  coverNote?: string;
};

export type UpdateApplicationStatusRequest = {
  status: ApplicationStatus;
  note?: string;
};

export type StatusActionResponse = ApplicationView;

// ---------------------------------------------------------------------------
// Interviews
// ---------------------------------------------------------------------------

export type InterviewView = {
  roundId: string;
  applicationId: string;
  driveId: string;
  studentId: string;
  studentName?: string;
  driveTitle?: string;
  roundNumber: number;
  roundType: string;
  status: InterviewRoundStatus;
  scheduledAt: string;
  scheduledEndAt?: string;
  location?: string;
  meetingLink?: string;
  instructions?: string;
  rating?: number;
  feedbackNotes?: string;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
};

export type CreateInterviewRequest = {
  roundType: string;
  scheduledAt: string;
  scheduledEndAt?: string;
  location?: string;
  meetingLink?: string;
  instructions?: string;
};

export type UpdateInterviewRequest = {
  status?: InterviewRoundStatus;
  scheduledAt?: string;
  scheduledEndAt?: string;
  location?: string;
  meetingLink?: string;
  instructions?: string;
  rating?: number;
  feedbackNotes?: string;
  outcome?: "SELECTED" | "REJECTED" | "NEXT_ROUND";
};

// ---------------------------------------------------------------------------
// Offers
// ---------------------------------------------------------------------------

export type OfferView = {
  offerId: string;
  applicationId: string;
  driveId: string;
  studentId: string;
  studentName?: string;
  companyId: string;
  companyName?: string;
  driveTitle?: string;
  status: OfferStatus;
  title?: string;
  ctc?: string;
  currency?: string;
  issuedAt: string;
  issuedByUserId: string;
  offerFileId?: string;
  offerFileName?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

export type IssueOfferRequest = {
  title?: string;
  ctc?: string;
  currency?: string;
  notes?: string;
};

export type OfferFileUploadUrlRequest = {
  fileName: string;
  contentType: string;
  sizeBytes: number;
};

export type OfferFileUploadUrlResponse = {
  fileId: string;
  uploadUrl: string;
  method: "PUT";
  expiresInSeconds: number;
  requiredHeaders: Record<string, string>;
};

export type OfferDownloadUrlResponse = {
  offerId: string;
  downloadUrl: string;
  fileName: string;
  expiresInSeconds: number;
};

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export type NotificationView = {
  notificationId: string;
  type: string;
  title: string;
  message: string;
  readAt?: string;
  entityType?: string;
  entityId?: string;
  createdAt: string;
};

export type NotificationListQuery = PaginationQuery & { unreadOnly?: boolean };

export type UnreadCountResponse = { unreadCount: number };
export type MarkReadResponse = { markedRead: number };

// ---------------------------------------------------------------------------
// Payments & refunds
// ---------------------------------------------------------------------------

export const WORKSHOP_FEE_PURPOSE = "WORKSHOP_FEE";
export const WORKSHOP_FEE_AMOUNT_MINOR = 49900;

export type CreatePaymentOrderRequest = {
  purpose: typeof WORKSHOP_FEE_PURPOSE;
};

export type PaymentOrderResponse = {
  paymentId: string;
  razorpayOrderId: string;
  amountMinor: number;
  currency: "INR";
  keyId: string;
  status: PaymentStatus;
};

export type VerifyPaymentRequest = {
  paymentId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
};

export type PaymentView = {
  paymentId: string;
  userId: string;
  purpose: string;
  amountMinor: number;
  currency: "INR";
  status: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
};

export type PaymentListQuery = PaginationQuery & { status?: PaymentStatus };

export type CreateRefundRequest = {
  amountMinor?: number;
  reason?: string;
};

export type RefundView = {
  refundId: string;
  paymentId: string;
  userId: string;
  amountMinor: number;
  currency: "INR";
  status: RefundStatus;
  razorpayRefundId?: string;
  reason?: string;
  createdAt: string;
  updatedAt: string;
};

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export type AuditEventView = {
  auditId: string;
  entityType: string;
  entityId: string;
  action: string;
  actorUserId: string;
  actorRole: Role | "SYSTEM";
  requestId: string;
  occurredAt: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
};

export type AuditListQuery = PaginationQuery & {
  entityType?: string;
  entityId?: string;
  actorUserId?: string;
  action?: string;
  from?: string;
  to?: string;
};

export type AnalyticsCount = { label: string; count: number };

export type TpoAnalytics = {
  totals: {
    students: number;
    recruiters: number;
    companies: number;
    drives: number;
    publishedDrives: number;
    applications: number;
    offers: number;
    selectedStudents: number;
    placedStudents: number;
    placementRate: number;
  };
  applicationsByStatus: AnalyticsCount[];
  applicationsByDepartment: AnalyticsCount[];
  topCompanies: Array<{
    companyId: string;
    companyName: string;
    applications: number;
    offers: number;
  }>;
  monthlyApplications: Array<{ month: string; applications: number; offers: number }>;
  dailyApplications?: Array<{ date: string; applications: number }>;
  upcomingInterviews: InterviewView[];
};

export type AdminUserView = {
  userId: string;
  email: string;
  role: Role;
  status: "ACTIVE" | "INACTIVE";
  name?: string;
  createdAt?: string;
  updatedAt?: string;
};

// ---------------------------------------------------------------------------
// ME + student profile
// ---------------------------------------------------------------------------

export function getMe() {
  return apiFetch<MeResponse>("/me");
}

/**
 * Backend re-validation of the role selected at sign-in. The client-side
 * selection is only a claim: the backend verifies it against the server-side
 * role and rejects mismatches/unknown roles. Role-based permissions are then
 * enforced per-request server-side regardless of what the client sends.
 */
export function validateRole(role: Role) {
  return apiFetch<{ ok: true; role: Role; userId: string; email: string; status: "ACTIVE" | "INACTIVE" }>(
    "/auth/validate-role",
    { method: "POST", body: JSON.stringify({ role }) },
  );
}

export function getStudentProfile() {
  return apiFetch<StudentProfile>("/students/me/profile");
}

export function updateStudentProfile(payload: UpsertStudentProfileRequest) {
  return apiFetch<StudentProfile>("/students/me/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function getStudentProfileCompletion() {
  return apiFetch<StudentProfileCompletion>("/students/me/profile/completion");
}

export function createResumeUploadUrl(payload: { fileName: string; contentType: string; sizeBytes: number }) {
  return apiFetch<ResumeUploadUrlResponse>("/files/resume/upload-url", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function completeResumeUpload(payload: { fileId: string }) {
  return apiFetch<CompleteResumeUploadResponse>("/files/resume/complete", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getFileDownloadUrl(fileId: string) {
  return apiFetch<FileDownloadUrlResponse>(`/files/${id(fileId)}/download-url`);
}

// ---------------------------------------------------------------------------
// Companies API
// ---------------------------------------------------------------------------

export function listCompanies(params?: PaginationQuery & { q?: string }) {
  return apiFetch<PaginatedResponse<CompanyView>>(`/companies${toQuery(params)}`);
}

export function getCompany(companyId: string) {
  return apiFetch<CompanyView>(`/companies/${id(companyId)}`);
}

export function createCompany(payload: CreateCompanyRequest) {
  return apiFetch<CompanyView>("/companies", { method: "POST", body: JSON.stringify(payload) });
}

export function updateCompany(companyId: string, payload: UpdateCompanyRequest) {
  return apiFetch<CompanyView>(`/companies/${id(companyId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Recruiters API
// ---------------------------------------------------------------------------

export function listRecruiters(params?: PaginationQuery & { q?: string }) {
  return apiFetch<PaginatedResponse<RecruiterSummary>>(`/recruiters${toQuery(params)}`);
}

export function getMyRecruiterProfile() {
  return apiFetch<{ recruiter: RecruiterSummary | null }>("/recruiters/me");
}

export function getMyRecruiterDrives(params?: DriveListQuery) {
  return apiFetch<PaginatedResponse<DriveView>>(`/recruiters/me/drives${toQuery(params)}`);
}

export function createRecruiter(payload: CreateRecruiterRequest) {
  return apiFetch<RecruiterSummary>("/recruiters", { method: "POST", body: JSON.stringify(payload) });
}

export function updateRecruiter(recruiterId: string, payload: UpdateRecruiterRequest) {
  return apiFetch<RecruiterSummary>(`/recruiters/${id(recruiterId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Drives API
// ---------------------------------------------------------------------------

export function listDrives(params?: DriveListQuery) {
  return apiFetch<PaginatedResponse<DriveView>>(`/drives${toQuery(params)}`);
}

export function getDrive(driveId: string) {
  return apiFetch<DriveView>(`/drives/${id(driveId)}`);
}

export function createDrive(payload: CreateDriveRequest) {
  return apiFetch<DriveView>("/drives", { method: "POST", body: JSON.stringify(payload) });
}

export function updateDrive(driveId: string, payload: UpdateDriveRequest) {
  return apiFetch<DriveView>(`/drives/${id(driveId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function publishDrive(driveId: string) {
  return apiFetch<DriveView>(`/drives/${id(driveId)}/publish`, { method: "POST" });
}

export function closeDrive(driveId: string) {
  return apiFetch<DriveView>(`/drives/${id(driveId)}/close`, { method: "POST" });
}

export function archiveDrive(driveId: string) {
  return apiFetch<DriveView>(`/drives/${id(driveId)}/archive`, { method: "POST" });
}

export function assignRecruiterToDrive(driveId: string, recruiterId: string) {
  return apiFetch<AssignRecruiterResponse>(`/drives/${id(driveId)}/assign-recruiter`, {
    method: "POST",
    body: JSON.stringify({ recruiterId }),
  });
}

export function checkDriveEligibility(driveId: string) {
  return apiFetch<EligibilityCheckResponse>(`/drives/${id(driveId)}/eligibility-check`, { method: "POST" });
}

export function listDriveApplications(driveId: string, params?: ApplicationListQuery) {
  return apiFetch<PaginatedResponse<ApplicationView>>(
    `/drives/${id(driveId)}/applications${toQuery(params)}`,
  );
}

export function applyToDrive(driveId: string, payload: ApplyToDriveRequest, idempotencyKey: string) {
  return apiFetch<ApplicationView>(`/drives/${id(driveId)}/applications`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Applications API
// ---------------------------------------------------------------------------

export function listMyApplications(params?: ApplicationListQuery) {
  return apiFetch<PaginatedResponse<ApplicationView>>(`/students/me/applications${toQuery(params)}`);
}

export function getApplication(applicationId: string) {
  return apiFetch<ApplicationView>(`/applications/${id(applicationId)}`);
}

export function updateApplicationStatus(
  applicationId: string,
  payload: UpdateApplicationStatusRequest,
) {
  return apiFetch<ApplicationView>(`/applications/${id(applicationId)}/status`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

function applicationAction(applicationId: string, action: "review" | "shortlist" | "reject" | "select", note?: string) {
  return apiFetch<ApplicationView>(`/applications/${id(applicationId)}/${action}`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });
}

export function reviewApplication(applicationId: string, note?: string) {
  return applicationAction(applicationId, "review", note);
}

export function shortlistApplication(applicationId: string, note?: string) {
  return applicationAction(applicationId, "shortlist", note);
}

export function rejectApplication(applicationId: string, note?: string) {
  return applicationAction(applicationId, "reject", note);
}

export function selectApplication(applicationId: string, note?: string) {
  return applicationAction(applicationId, "select", note);
}

export function scheduleInterview(applicationId: string, payload: CreateInterviewRequest) {
  return apiFetch<InterviewView>(`/applications/${id(applicationId)}/interviews`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listApplicationInterviews(applicationId: string) {
  return apiFetch<PaginatedResponse<InterviewView>>(`/applications/${id(applicationId)}/interviews`);
}

export function issueOffer(applicationId: string, payload: IssueOfferRequest) {
  return apiFetch<OfferView>(`/applications/${id(applicationId)}/offer`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Interviews API
// ---------------------------------------------------------------------------

export function listMyInterviews() {
  return apiFetch<PaginatedResponse<InterviewView>>("/students/me/interviews");
}

export function updateInterview(roundId: string, payload: UpdateInterviewRequest) {
  return apiFetch<InterviewView>(`/interviews/${id(roundId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Offers API
// ---------------------------------------------------------------------------

export function listMyOffers() {
  return apiFetch<PaginatedResponse<OfferView>>("/students/me/offers");
}

export function getOffer(offerId: string) {
  return apiFetch<OfferView>(`/offers/${id(offerId)}`);
}

export function updateOfferStatus(offerId: string, status: OfferStatus) {
  return apiFetch<OfferView>(`/offers/${id(offerId)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function createOfferUploadUrl(offerId: string, payload: OfferFileUploadUrlRequest) {
  return apiFetch<OfferFileUploadUrlResponse>(`/offers/${id(offerId)}/upload-url`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function completeOfferUpload(offerId: string, fileId: string) {
  return apiFetch<OfferView>(`/offers/${id(offerId)}/complete`, {
    method: "POST",
    body: JSON.stringify({ fileId }),
  });
}

export function getOfferDownloadUrl(offerId: string) {
  return apiFetch<OfferDownloadUrlResponse>(`/offers/${id(offerId)}/download-url`);
}

// ---------------------------------------------------------------------------
// Notifications API
// ---------------------------------------------------------------------------

export function listNotifications(params?: NotificationListQuery) {
  return apiFetch<PaginatedResponse<NotificationView>>(`/notifications${toQuery(params)}`);
}

export function getUnreadNotificationCount() {
  return apiFetch<UnreadCountResponse>("/notifications/unread-count");
}

export function markNotificationRead(notificationId: string) {
  return apiFetch<MarkReadResponse>(`/notifications/${id(notificationId)}/read`, { method: "POST" });
}

export function markAllNotificationsRead() {
  return apiFetch<MarkReadResponse>("/notifications/read-all", { method: "POST" });
}

// ---------------------------------------------------------------------------
// Payments API
// ---------------------------------------------------------------------------

export function createPaymentOrder(purpose: typeof WORKSHOP_FEE_PURPOSE = WORKSHOP_FEE_PURPOSE) {
  return apiFetch<PaymentOrderResponse>("/payments/orders", {
    method: "POST",
    body: JSON.stringify({ purpose }),
  });
}

export function verifyPayment(payload: VerifyPaymentRequest) {
  return apiFetch<PaymentView>("/payments/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function reportPaymentFailure(paymentId: string, reason?: string) {
  return apiFetch<PaymentView>(`/payments/${id(paymentId)}/failure`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export function listMyPayments(params?: PaymentListQuery) {
  return apiFetch<PaginatedResponse<PaymentView>>(`/payments/me${toQuery(params)}`);
}

export function getPayment(paymentId: string) {
  return apiFetch<PaymentView>(`/payments/${id(paymentId)}`);
}

export function listAllPayments(params?: PaymentListQuery) {
  return apiFetch<PaginatedResponse<PaymentView>>(`/admin/payments${toQuery(params)}`);
}

export function refundPayment(paymentId: string, payload: CreateRefundRequest) {
  return apiFetch<RefundView>(`/payments/${id(paymentId)}/refund`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Admin API
// ---------------------------------------------------------------------------

export function getAnalyticsOverview() {
  return apiFetch<TpoAnalytics>("/admin/analytics/overview");
}

export function listAuditEvents(params?: AuditListQuery) {
  return apiFetch<PaginatedResponse<AuditEventView>>(`/admin/audit-events${toQuery(params)}`);
}

export function listAdminUsers(params?: { role?: Role }) {
  return apiFetch<{ items: AdminUserView[] }>(`/admin/users${toQuery(params)}`);
}
