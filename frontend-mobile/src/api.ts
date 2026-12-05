import { getValidAccessToken, signOut } from "./auth";

const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:4000/v1";

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export type UserRole = "STUDENT" | "TPO" | "RECRUITER";

export type MeResponse = {
  user: { userId: string; email: string; role: UserRole; name?: string; status: "ACTIVE" | "INACTIVE" };
  studentProfile?: { completionPercentage: number; resumeUploaded: boolean };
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

export type CompleteResumeUploadResponse = {
  file: { fileId: string; fileName: string; contentType: string; sizeBytes: number; uploadedAt: string; status: "PENDING_UPLOAD" | "UPLOADED" };
  profileResumeFileId: string;
};

export type FileDownloadUrlResponse = { fileId: string; downloadUrl: string; expiresInSeconds: number; fileName: string; contentType: string };

// ---------------------------------------------------------------------------
// Placement contracts (mirrors packages/contracts/src/placement.ts)
// ---------------------------------------------------------------------------

export type PaginatedResponse<T> = { items: T[]; nextCursor?: string };
export type PaginationQuery = { limit?: number; cursor?: string };

export type DriveStatus = "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED";

export type EligibilityCriteria = {
  minCgpa?: number;
  allowedDepartments?: string[];
  allowedGraduationYears?: number[];
  requiredSkills?: string[];
  requireResume?: boolean;
  notes?: string;
};

export type EligibilityReason = { code: string; message: string };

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

export type ApplicationStatus =
  | "APPLIED"
  | "UNDER_REVIEW"
  | "SHORTLISTED"
  | "REJECTED"
  | "INTERVIEW_SCHEDULED"
  | "SELECTED"
  | "OFFERED"
  | "DECLINED";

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

export type ApplyToDriveRequest = { coverNote?: string };

export type InterviewRoundStatus = "SCHEDULED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";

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

export type OfferStatus = "ISSUED" | "ACCEPTED" | "DECLINED" | "WITHDRAWN";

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

export type IssueOfferRequest = { title?: string; ctc?: string; currency?: string; notes?: string };

export type OfferDownloadUrlResponse = {
  offerId: string;
  downloadUrl: string;
  fileName: string;
  expiresInSeconds: number;
};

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

export type RecruiterDriveView = DriveView;

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

export type PaymentStatus =
  | "CREATED"
  | "PENDING"
  | "AUTHORIZED"
  | "CAPTURED"
  | "FAILED"
  | "REFUND_PENDING"
  | "PARTIALLY_REFUNDED"
  | "REFUNDED";

export type PaymentOrderResponse = {
  paymentId: string;
  razorpayOrderId: string;
  amountMinor: number;
  currency: "INR";
  keyId: string;
  status: PaymentStatus;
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

export type VerifyPaymentRequest = {
  paymentId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
};

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------

function queryString(params: Record<string, string | number | boolean | undefined>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.length > 0 ? `?${parts.join("&")}` : "";
}

export function isNetworkError(error: unknown): boolean {
  if (error instanceof ApiError) return error.status >= 500;
  return error instanceof TypeError || (error instanceof Error && /network request failed|fetch failed|load failed/i.test(error.message));
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getValidAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) await signOut();
    const msg = (data as { error?: { message?: string } })?.error?.message ?? `Request failed (${res.status})`;
    const code = (data as { error?: { code?: string } })?.error?.code;
    const details = (data as { error?: { details?: unknown } })?.error?.details;
    throw new ApiError(res.status, msg, code, details);
  }
  return data as T;
}

function jsonInit(method: string, body?: unknown): RequestInit {
  return body === undefined ? { method } : { method, body: JSON.stringify(body) };
}

// ---------------------------------------------------------------------------
// Auth / profile
// ---------------------------------------------------------------------------

export function getMe(): Promise<MeResponse> { return apiFetch<MeResponse>("/me"); }
export function getStudentProfile(): Promise<StudentProfile> { return apiFetch<StudentProfile>("/students/me/profile"); }
export function updateStudentProfile(payload: UpsertStudentProfileRequest): Promise<StudentProfile> {
  return apiFetch<StudentProfile>("/students/me/profile", jsonInit("PUT", payload));
}
export function createResumeUploadUrl(payload: { fileName: string; contentType: string; sizeBytes: number }): Promise<ResumeUploadUrlResponse> {
  return apiFetch<ResumeUploadUrlResponse>("/files/resume/upload-url", jsonInit("POST", payload));
}
export function completeResumeUpload(payload: { fileId: string }): Promise<CompleteResumeUploadResponse> {
  return apiFetch<CompleteResumeUploadResponse>("/files/resume/complete", jsonInit("POST", payload));
}
export function getFileDownloadUrl(fileId: string): Promise<FileDownloadUrlResponse> {
  return apiFetch<FileDownloadUrlResponse>(`/files/${encodeURIComponent(fileId)}/download-url`);
}

// ---------------------------------------------------------------------------
// Student placement reads/writes
// ---------------------------------------------------------------------------

export function getDrives(query: DriveListQuery = {}): Promise<PaginatedResponse<DriveView>> {
  return apiFetch<PaginatedResponse<DriveView>>(
    `/drives${queryString({
      limit: query.limit,
      cursor: query.cursor,
      q: query.q,
      branch: query.branch,
      jobType: query.jobType,
      location: query.location,
      status: query.status,
      eligibleOnly: query.eligibleOnly,
      companyId: query.companyId,
    })}`,
  );
}

export function getDrive(driveId: string): Promise<DriveView> {
  return apiFetch<DriveView>(`/drives/${encodeURIComponent(driveId)}`);
}

export function checkDriveEligibility(driveId: string): Promise<EligibilityCheckResponse> {
  return apiFetch<EligibilityCheckResponse>(`/drives/${encodeURIComponent(driveId)}/eligibility-check`, jsonInit("POST", {}));
}

export function applyToDrive(driveId: string, payload: ApplyToDriveRequest, idempotencyKey: string): Promise<ApplicationView> {
  return apiFetch<ApplicationView>(`/drives/${encodeURIComponent(driveId)}/applications`, {
    method: "POST",
    body: JSON.stringify(payload),
    headers: { "Idempotency-Key": idempotencyKey },
  });
}

export function getMyApplications(query: ApplicationListQuery = {}): Promise<PaginatedResponse<ApplicationView>> {
  return apiFetch<PaginatedResponse<ApplicationView>>(
    `/students/me/applications${queryString({
      limit: query.limit,
      cursor: query.cursor,
      status: query.status,
      q: query.q,
      department: query.department,
      minCgpa: query.minCgpa,
      maxCgpa: query.maxCgpa,
    })}`,
  );
}

export function getApplication(applicationId: string): Promise<ApplicationView> {
  return apiFetch<ApplicationView>(`/applications/${encodeURIComponent(applicationId)}`);
}

export function getMyInterviews(): Promise<PaginatedResponse<InterviewView>> {
  return apiFetch<PaginatedResponse<InterviewView>>("/students/me/interviews");
}

export function updateInterview(roundId: string, payload: UpdateInterviewRequest): Promise<InterviewView> {
  return apiFetch<InterviewView>(`/interviews/${encodeURIComponent(roundId)}`, jsonInit("PATCH", payload));
}

export function getMyOffers(): Promise<PaginatedResponse<OfferView>> {
  return apiFetch<PaginatedResponse<OfferView>>("/students/me/offers");
}

export function getOffer(offerId: string): Promise<OfferView> {
  return apiFetch<OfferView>(`/offers/${encodeURIComponent(offerId)}`);
}

export function getOfferDownloadUrl(offerId: string): Promise<OfferDownloadUrlResponse> {
  return apiFetch<OfferDownloadUrlResponse>(`/offers/${encodeURIComponent(offerId)}/download-url`);
}

export function updateOfferStatus(offerId: string, status: "ACCEPTED" | "DECLINED"): Promise<OfferView> {
  return apiFetch<OfferView>(`/offers/${encodeURIComponent(offerId)}/status`, jsonInit("PATCH", { status }));
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export function getNotifications(query: NotificationListQuery = {}): Promise<PaginatedResponse<NotificationView>> {
  return apiFetch<PaginatedResponse<NotificationView>>(
    `/notifications${queryString({ limit: query.limit, cursor: query.cursor, unreadOnly: query.unreadOnly })}`,
  );
}

export function getUnreadNotificationCount(): Promise<UnreadCountResponse> {
  return apiFetch<UnreadCountResponse>("/notifications/unread-count");
}

export function markNotificationRead(notificationId: string): Promise<MarkReadResponse> {
  return apiFetch<MarkReadResponse>(`/notifications/${encodeURIComponent(notificationId)}/read`, jsonInit("POST", {}));
}

export function markAllNotificationsRead(): Promise<MarkReadResponse> {
  return apiFetch<MarkReadResponse>("/notifications/read-all", jsonInit("POST", {}));
}

// ---------------------------------------------------------------------------
// Recruiter
// ---------------------------------------------------------------------------

export function getMyRecruiterProfile(): Promise<{ recruiter: RecruiterSummary | null }> {
  return apiFetch<{ recruiter: RecruiterSummary | null }>("/recruiters/me");
}

export function getMyRecruiterDrives(query: DriveListQuery = {}): Promise<PaginatedResponse<RecruiterDriveView>> {
  return apiFetch<PaginatedResponse<RecruiterDriveView>>(
    `/recruiters/me/drives${queryString({ limit: query.limit, cursor: query.cursor, q: query.q, status: query.status })}`,
  );
}

export function getDriveApplications(driveId: string, query: ApplicationListQuery = {}): Promise<PaginatedResponse<ApplicationView>> {
  return apiFetch<PaginatedResponse<ApplicationView>>(
    `/drives/${encodeURIComponent(driveId)}/applications${queryString({
      limit: query.limit,
      cursor: query.cursor,
      status: query.status,
      q: query.q,
      department: query.department,
      minCgpa: query.minCgpa,
      maxCgpa: query.maxCgpa,
    })}`,
  );
}

export type RecruiterApplicationAction = "review" | "shortlist" | "reject" | "select";

export function actOnApplication(applicationId: string, action: RecruiterApplicationAction, note?: string): Promise<ApplicationView> {
  return apiFetch<ApplicationView>(
    `/applications/${encodeURIComponent(applicationId)}/${action}`,
    jsonInit("POST", note ? { note } : {}),
  );
}

export function scheduleInterview(applicationId: string, payload: CreateInterviewRequest): Promise<InterviewView> {
  return apiFetch<InterviewView>(`/applications/${encodeURIComponent(applicationId)}/interviews`, jsonInit("POST", payload));
}

export function getApplicationInterviews(applicationId: string): Promise<PaginatedResponse<InterviewView>> {
  return apiFetch<PaginatedResponse<InterviewView>>(`/applications/${encodeURIComponent(applicationId)}/interviews`);
}

export function issueOffer(applicationId: string, payload: IssueOfferRequest): Promise<OfferView> {
  return apiFetch<OfferView>(`/applications/${encodeURIComponent(applicationId)}/offer`, jsonInit("POST", payload));
}

// ---------------------------------------------------------------------------
// Payments (Razorpay checkout itself requires a native dev build)
// ---------------------------------------------------------------------------

export function createPaymentOrder(purpose: "WORKSHOP_FEE" = "WORKSHOP_FEE"): Promise<PaymentOrderResponse> {
  return apiFetch<PaymentOrderResponse>("/payments/orders", jsonInit("POST", { purpose }));
}

export function verifyPayment(payload: VerifyPaymentRequest): Promise<PaymentView> {
  return apiFetch<PaymentView>("/payments/verify", jsonInit("POST", payload));
}

export function getMyPayments(): Promise<PaginatedResponse<PaymentView>> {
  return apiFetch<PaginatedResponse<PaymentView>>("/payments/me");
}
