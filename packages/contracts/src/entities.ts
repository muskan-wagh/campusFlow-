import type { ActorRole, UserRole } from "./roles";
import type { ApplicationStatus } from "./status";

/** ISO-8601 timestamp string. */
export type IsoTimestamp = string;

export type EntityId = string;

export interface VersionedEntity {
  version: number; // optimistic concurrency counter, increments on each write
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
}

export type UserAccountStatus = "ACTIVE" | "DEACTIVATED";

export interface User extends VersionedEntity {
  userId: EntityId;
  email: string;
  cognitoSub: string;
  role: UserRole;
  status: UserAccountStatus;
  displayName?: string;
  lastLoginAt?: IsoTimestamp;
}

export interface StudentProfile extends VersionedEntity {
  userId: EntityId; // owner (same as User.userId)
  fullName: string;
  phone?: string;
  department?: string;
  graduationYear?: number;
  cgpa?: number;
  skills?: string[];
  resumeFileId?: EntityId;
  defaultResumeFileId?: EntityId;
  profileComplete: boolean;
}

export interface RecruiterProfile extends VersionedEntity {
  userId: EntityId; // owner
  companyId: EntityId;
  fullName: string;
  phone?: string;
  designation?: string;
  active: boolean;
}

export interface Company extends VersionedEntity {
  companyId: EntityId;
  name: string;
  normalizedName: string;
  website?: string;
  industry?: string;
  location?: string;
  active: boolean;
}

export type DriveStatus = "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED";

export interface EligibilityCriteria {
  minCgpa?: number;
  allowedDepartments?: string[];
  allowedGraduationYears?: number[];
  requiredSkills?: string[];
  requireResume?: boolean;
  notes?: string;
}

export interface PlacementDrive extends VersionedEntity {
  driveId: EntityId;
  companyId: EntityId;
  companyName: string; // denormalized for list screens
  title: string;
  description?: string;
  jobLocation?: string;
  employmentType?: string;
  status: DriveStatus;
  applicationDeadline: IsoTimestamp;
  driveDate?: IsoTimestamp;
  eligibility: EligibilityCriteria;
  createdByUserId: EntityId;
  publishedAt?: IsoTimestamp;
  closedAt?: IsoTimestamp;
}

export interface RecruiterAssignment extends VersionedEntity {
  driveId: EntityId;
  recruiterId: EntityId;
  companyId: EntityId;
  assignedByUserId: EntityId;
  active: boolean;
}

export interface Application extends VersionedEntity {
  applicationId: EntityId;
  driveId: EntityId;
  studentId: EntityId;
  companyId: EntityId;
  companyName: string; // denormalized
  driveTitle: string; // denormalized
  status: ApplicationStatus;
  resumeFileId?: EntityId;
  coverNote?: string;
  appliedAt: IsoTimestamp;
  statusUpdatedAt: IsoTimestamp;
  statusUpdatedByUserId: EntityId;
  latestInterviewRoundId?: EntityId;
  offerId?: EntityId;
}

export type InterviewRoundStatus =
  | "SCHEDULED"
  | "COMPLETED"
  | "CANCELLED"
  | "NO_SHOW";

export interface InterviewFeedback {
  reviewerUserId: EntityId;
  reviewerRole: UserRole.TPO | UserRole.RECRUITER;
  rating?: number;
  notes?: string;
  submittedAt: IsoTimestamp;
}

export interface InterviewRound extends VersionedEntity {
  roundId: EntityId;
  applicationId: EntityId;
  driveId: EntityId;
  studentId: EntityId;
  roundNumber: number;
  roundType: string; // e.g. ONLINE_TEST, TECHNICAL, HR
  status: InterviewRoundStatus;
  scheduledAt: IsoTimestamp;
  scheduledEndAt?: IsoTimestamp;
  location?: string;
  meetingLink?: string;
  instructions?: string;
  feedback?: InterviewFeedback;
  createdByUserId: EntityId;
}

export type OfferStatus = "ISSUED" | "ACCEPTED" | "DECLINED" | "WITHDRAWN";

export interface Offer extends VersionedEntity {
  offerId: EntityId;
  applicationId: EntityId;
  driveId: EntityId;
  studentId: EntityId;
  companyId: EntityId;
  status: OfferStatus;
  title?: string;
  ctc?: string;
  currency?: string;
  issuedAt: IsoTimestamp;
  issuedByUserId: EntityId;
  offerFileId?: EntityId;
  notes?: string;
}

export type FileKind =
  | "RESUME"
  | "OFFER_LETTER"
  | "PROFILE_DOCUMENT"
  | "OTHER";

export type FileScanStatus = "PENDING" | "CLEAN" | "REJECTED" | "NOT_SCANNED";

export interface FileMetadata extends VersionedEntity {
  fileId: EntityId;
  ownerId: EntityId;
  kind: FileKind;
  bucket: string;
  s3Key: string;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
  checksumSha256?: string;
  scanStatus: FileScanStatus;
  relatedEntityType?: string;
  relatedEntityId?: string;
  uploadedAt: IsoTimestamp;
}

export type NotificationChannel = "IN_APP" | "EMAIL" | "REALTIME";

export type NotificationType =
  | "APPLICATION_SUBMITTED"
  | "APPLICATION_STATUS_CHANGED"
  | "INTERVIEW_SCHEDULED"
  | "INTERVIEW_UPDATED"
  | "OFFER_ISSUED"
  | "PAYMENT_STATUS_CHANGED"
  | "SYSTEM";

export interface Notification extends VersionedEntity {
  notificationId: EntityId;
  userId: EntityId;
  type: NotificationType;
  title: string;
  message: string;
  readAt?: IsoTimestamp;
  channels: NotificationChannel[];
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

export interface AuditEvent {
  auditId: EntityId;
  entityType: string;
  entityId: string;
  action: string;
  actorUserId: EntityId | "SYSTEM";
  actorRole: ActorRole;
  requestId: string;
  occurredAt: IsoTimestamp;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
}

export type PaymentStatus =
  | "CREATED"
  | "PENDING"
  | "AUTHORIZED"
  | "CAPTURED"
  | "FAILED"
  | "REFUND_PENDING"
  | "PARTIALLY_REFUNDED"
  | "REFUNDED";

export interface Payment extends VersionedEntity {
  paymentId: EntityId;
  userId: EntityId;
  purpose: string; // e.g. WORKSHOP_FEE
  amountMinor: number; // smallest currency unit (paise)
  currency: "INR";
  status: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignatureVerified?: boolean;
  failureReason?: string;
  idempotencyKey?: string;
}

export type RefundStatus = "REQUESTED" | "PENDING" | "PROCESSED" | "FAILED";

export interface Refund extends VersionedEntity {
  refundId: EntityId;
  paymentId: EntityId;
  userId: EntityId;
  amountMinor: number;
  currency: "INR";
  status: RefundStatus;
  razorpayRefundId?: string;
  reason?: string;
  requestedByUserId: EntityId;
  idempotencyKey?: string;
}

export interface WebSocketConnection {
  connectionId: string;
  userId: EntityId;
  connectedAt: IsoTimestamp;
  lastSeenAt: IsoTimestamp;
  ttl: number; // epoch seconds for DynamoDB TTL
}

export type IdempotencyRecordStatus = "IN_PROGRESS" | "COMPLETED" | "FAILED";

export interface IdempotencyRecord {
  actorId: EntityId;
  operation: string;
  idempotencyKey: string;
  requestHash: string;
  status: IdempotencyRecordStatus;
  responseStatusCode?: number;
  responseBody?: unknown;
  resourceType?: string;
  resourceId?: string;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  expiresAt: IsoTimestamp;
  ttl: number; // epoch seconds for DynamoDB TTL
}
