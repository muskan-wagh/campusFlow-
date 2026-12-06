import type { ApplicationStatus } from "./status";
import type { DriveStatus, EligibilityCriteria, InterviewRoundStatus, OfferStatus, PaymentStatus, RefundStatus } from "./entities";
import type { UserRole } from "./roles";

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface PaginationQuery {
  limit?: number;
  cursor?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  nextCursor?: string;
}

export interface CompanyView {
  companyId: string;
  name: string;
  website?: string;
  industry?: string;
  location?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCompanyRequest {
  name: string;
  website?: string;
  industry?: string;
  location?: string;
}

export interface UpdateCompanyRequest {
  name?: string;
  website?: string;
  industry?: string;
  location?: string;
  active?: boolean;
}

export interface RecruiterSummary {
  recruiterId: string;
  email: string;
  fullName: string;
  companyId?: string;
  companyName?: string;
  designation?: string;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateRecruiterRequest {
  email: string;
  fullName: string;
  companyId: string;
  designation?: string;
}

export interface UpdateRecruiterRequest {
  fullName?: string;
  companyId?: string;
  designation?: string;
  active?: boolean;
}

export interface EligibilityReason {
  code: string;
  message: string;
}

export interface DriveView {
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
  /** Populated for STUDENT requests. */
  isEligible?: boolean;
  eligibilityReasons?: EligibilityReason[];
  hasApplied?: boolean;
  applicationId?: string;
  applicationCount?: number;
}

export interface CreateDriveRequest {
  companyId: string;
  title: string;
  description?: string;
  jobLocation?: string;
  employmentType?: string;
  applicationDeadline: string;
  driveDate?: string;
  eligibility?: EligibilityCriteria;
}

export interface UpdateDriveRequest {
  companyId?: string;
  title?: string;
  description?: string;
  jobLocation?: string;
  employmentType?: string;
  applicationDeadline?: string;
  driveDate?: string;
  eligibility?: EligibilityCriteria;
}

export interface AssignRecruiterRequest {
  recruiterId: string;
}

export interface DriveListQuery extends PaginationQuery {
  q?: string;
  branch?: string;
  jobType?: string;
  location?: string;
  status?: DriveStatus;
  eligibleOnly?: boolean;
  companyId?: string;
}

export interface EligibilityCheckResponse {
  driveId: string;
  studentId: string;
  eligible: boolean;
  reasons: EligibilityReason[];
}

export interface StatusHistoryEntry {
  status: ApplicationStatus;
  at: string;
  byUserId: string;
  note?: string;
}

export interface ApplicationView {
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
}

export interface ApplyToDriveRequest {
  coverNote?: string;
}

export interface UpdateApplicationStatusRequest {
  status: ApplicationStatus;
  note?: string;
}

export interface ApplicationListQuery extends PaginationQuery {
  status?: ApplicationStatus;
  q?: string;
  department?: string;
  minCgpa?: number;
  maxCgpa?: number;
}

export interface InterviewView {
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
}

export interface CreateInterviewRequest {
  roundType: string;
  scheduledAt: string;
  scheduledEndAt?: string;
  location?: string;
  meetingLink?: string;
  instructions?: string;
}

export interface UpdateInterviewRequest {
  status?: InterviewRoundStatus;
  scheduledAt?: string;
  scheduledEndAt?: string;
  location?: string;
  meetingLink?: string;
  instructions?: string;
  rating?: number;
  feedbackNotes?: string;
  outcome?: "SELECTED" | "REJECTED" | "NEXT_ROUND";
}

export interface OfferView {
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
}

export interface IssueOfferRequest {
  title?: string;
  ctc?: string;
  currency?: string;
  notes?: string;
}

export interface UpdateOfferStatusRequest {
  status: OfferStatus;
}

export interface OfferFileUploadUrlRequest {
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface NotificationView {
  notificationId: string;
  type: string;
  title: string;
  message: string;
  readAt?: string;
  entityType?: string;
  entityId?: string;
  createdAt: string;
}

export interface NotificationListQuery extends PaginationQuery {
  unreadOnly?: boolean;
}

export interface MarkNotificationsReadRequest {
  notificationIds?: string[];
  all?: boolean;
}

export interface AuditEventView {
  auditId: string;
  entityType: string;
  entityId: string;
  action: string;
  actorUserId: string;
  actorRole: UserRole | "SYSTEM";
  requestId: string;
  occurredAt: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
}

export interface AuditListQuery extends PaginationQuery {
  entityType?: string;
  entityId?: string;
  actorUserId?: string;
  action?: string;
  from?: string;
  to?: string;
}

export interface AnalyticsCount {
  label: string;
  count: number;
}

export interface TpoAnalytics {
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
  topCompanies: Array<{ companyId: string; companyName: string; applications: number; offers: number }>;
  monthlyApplications: Array<{ month: string; applications: number; offers: number }>;
  /** Application volume per calendar day (UTC), oldest first. */
  dailyApplications: Array<{ date: string; applications: number }>;
  upcomingInterviews: InterviewView[];
}

export const WORKSHOP_FEE_PURPOSE = "WORKSHOP_FEE";
export const WORKSHOP_FEE_AMOUNT_MINOR = 49900;

export interface CreatePaymentOrderRequest {
  purpose: typeof WORKSHOP_FEE_PURPOSE;
}

export interface PaymentOrderResponse {
  paymentId: string;
  razorpayOrderId: string;
  amountMinor: number;
  currency: "INR";
  keyId: string;
  status: PaymentStatus;
}

export interface VerifyPaymentRequest {
  paymentId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

export interface PaymentView {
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
}

export interface PaymentListQuery extends PaginationQuery {
  status?: PaymentStatus;
}

export interface CreateRefundRequest {
  paymentId: string;
  amountMinor?: number;
  reason?: string;
}

export interface RefundView {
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
}

export interface RealtimeEvent {
  type: string;
  entityType?: string;
  entityId?: string;
  title?: string;
  message?: string;
  occurredAt: string;
}

export interface HealthDependencyStatus {
  name: string;
  status: "ok" | "degraded" | "not_configured";
  detail?: string;
}
