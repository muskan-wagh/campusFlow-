import {
  ApplicationStatus,
  UserRole,
  companyNameGsi1,
  companyProfileKey,
  driveCreatedGsi2,
  driveProfileKey,
  driveStatusGsi1,
  getAllowedApplicationTransitions,
  validateApplicationStatusTransition,
  applicationByStudentGsi1,
  applicationByStatusGsi2,
  applicationKey,
  applicationLookupKey,
  applicationUniquenessLockKey,
  idempotencyRecordKey,
  interviewByStudentGsi1,
  interviewRoundKey,
  offerByStudentGsi1,
  offerKey,
  recruiterAssignmentGsi1,
  recruiterAssignmentKey,
  RESUME_MAX_SIZE_BYTES,
  isAllowedResumeContentType,
  isAllowedResumeExtensionForContentType,
  sanitizeFileName,
} from "@campusflow/contracts";
import type {
  ApplicationListQuery,
  ApplicationView,
  ApplyToDriveRequest,
  AssignRecruiterRequest,
  CompanyView,
  CreateCompanyRequest,
  CreateDriveRequest,
  CreateInterviewRequest,
  CreateRecruiterRequest,
  DriveListQuery,
  DriveView,
  EligibilityCheckResponse,
  EligibilityReason,
  InterviewView,
  IssueOfferRequest,
  NotificationView,
  OfferFileUploadUrlRequest,
  OfferView,
  PaginatedResponse,
  RecruiterSummary,
  StatusHistoryEntry,
  TpoAnalytics,
  UpdateApplicationStatusRequest,
  UpdateCompanyRequest,
  UpdateDriveRequest,
  UpdateInterviewRequest,
  UpdateOfferStatusRequest,
  UpdateRecruiterRequest,
} from "@campusflow/contracts";
import type { DriveStatus, EligibilityCriteria, InterviewRoundStatus, OfferStatus } from "@campusflow/contracts";
import type { RequestUser } from "../auth/context";
import type { AppConfig } from "../lib/config";
import type { EntityStore } from "../db/entity-store";
import { queryAll } from "../db/entity-store";
import type { UserRepository } from "../repositories/user-repository";
import type { StudentProfileRepository } from "../repositories/student-profile-repository";
import type { FileRepository } from "../repositories/file-repository";
import type { S3PresignService } from "../services/s3-presign";
import type { AuditService } from "./audit";
import type { NotificationService, NotificationRecipient } from "./notifications";
import { badRequest, conflict, forbidden, AppError } from "../lib/errors";
import { normalizeEmail, nowIso, newId, stableId, monthKey } from "../lib/ids";

/** Bucket ISO timestamps into UTC calendar days, oldest first. */
function buildDailyApplications(timestamps: string[]): Array<{ date: string; applications: number }> {
  const counts = new Map<string, number>();
  for (const ts of timestamps) {
    const day = (ts || "").slice(0, 10);
    if (!day) continue;
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-90)
    .map(([date, applications]) => ({ date, applications }));
}
import {
  asObject,
  optionalBoolean,
  optionalIsoDate,
  optionalNumber,
  optionalString,
  optionalStringArray,
  optionalUrl,
  paginate,
  parsePagination,
  requireEmail,
  requireIsoDate,
  requireString,
} from "../lib/validate";

interface CompanyItem {
  PK: string;
  SK: string;
  GSI1PK: string;
  GSI1SK: string;
  companyId: string;
  name: string;
  normalizedName: string;
  website?: string;
  industry?: string;
  location?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

interface RecruiterItem {
  PK: string;
  SK: string;
  GSI1PK?: string;
  GSI1SK?: string;
  GSI2PK: string;
  GSI2SK: string;
  recruiterId: string;
  email: string;
  fullName: string;
  companyId: string;
  designation?: string;
  active: boolean;
  linkedUserId?: string;
  createdAt: string;
  updatedAt: string;
}

interface AssignmentItem {
  PK: string;
  SK: string;
  GSI1PK: string;
  GSI1SK: string;
  driveId: string;
  recruiterId: string;
  recruiterEmail: string;
  linkedUserId?: string;
  companyId: string;
  assignedByUserId: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

interface DriveItem {
  PK: string;
  SK: string;
  GSI1PK: string;
  GSI1SK: string;
  GSI2PK: string;
  GSI2SK: string;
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
  createdAt: string;
  updatedAt: string;
}

interface ApplicationItem {
  PK: string;
  SK: string;
  GSI1PK?: string;
  GSI1SK?: string;
  GSI2PK?: string;
  GSI2SK?: string;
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
  latestInterviewRoundId?: string;
  offerId?: string;
  createdAt: string;
  updatedAt: string;
}

interface TimelineItem {
  PK: string;
  SK: string;
  entityType: "APPLICATION_STATUS";
  applicationId: string;
  status: ApplicationStatus;
  at: string;
  byUserId: string;
  note?: string;
}

interface InterviewItem {
  PK: string;
  SK: string;
  GSI1PK: string;
  GSI1SK: string;
  GSI2PK: string;
  GSI2SK: string;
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

interface OfferItem {
  PK: string;
  SK: string;
  GSI1PK: string;
  GSI1SK: string;
  GSI2PK: string;
  GSI2SK: string;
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

interface IdempotencyItem {
  PK: string;
  SK: string;
  actorId: string;
  operation: string;
  idempotencyKey: string;
  status: "IN_PROGRESS" | "COMPLETED" | "FAILED";
  responseBody?: unknown;
  createdAt: string;
  updatedAt: string;
  ttl: number;
}

export interface PlacementServiceDeps {
  store: EntityStore;
  users: UserRepository;
  profiles: StudentProfileRepository;
  files: FileRepository;
  s3: S3PresignService;
  audit: AuditService;
  notifications: NotificationService;
  config: AppConfig;
}

export class PlacementService {
  constructor(private readonly deps: PlacementServiceDeps) {}

  // -------------------------------------------------------------------------
  // Companies
  // -------------------------------------------------------------------------

  async createCompany(actor: RequestUser, input: CreateCompanyRequest, requestId: string): Promise<CompanyView> {
    this.requireRole(actor, UserRole.TPO);
    const body = asObject(input);
    const name = requireString(body.name, "name", 2, 120);
    const normalizedName = name.trim().toLowerCase().replace(/\s+/g, " ");
    const existing = await this.deps.store.queryGsi1<CompanyItem>("COMPANY", "COMPANY#", { limit: 1000 });
    if (existing.items.some((c) => c.normalizedName === normalizedName)) {
      throw conflict("A company with this name already exists");
    }
    const companyId = newId();
    const now = nowIso();
    const item: CompanyItem = {
      ...companyProfileKey(companyId),
      ...companyNameGsi1(name, companyId),
      companyId,
      name,
      normalizedName,
      website: optionalUrl(body.website, "website"),
      industry: optionalString(body.industry, "industry", 100),
      location: optionalString(body.location, "location", 160),
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    await this.deps.store.put(item as unknown as { PK: string; SK: string });
    await this.deps.audit.record({
      entityType: "Company",
      entityId: companyId,
      action: "COMPANY_CREATED",
      actor: { userId: actor.userId, role: actor.role },
      requestId,
      after: { name, industry: item.industry, location: item.location },
    });
    return this.toCompanyView(item);
  }

  async listCompanies(actor: RequestUser, query: Record<string, string | undefined>): Promise<PaginatedResponse<CompanyView>> {
    this.requireAnyRole(actor);
    const { limit, cursor } = parsePagination(query);
    const q = query.q?.trim().toLowerCase();
    const all = await queryAll<CompanyItem>((opts) => this.deps.store.queryGsi1<CompanyItem>("COMPANY", "COMPANY#", opts));
    const filtered = all
      .filter((c) => !q || c.name.toLowerCase().includes(q) || (c.industry ?? "").toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
    return paginate(filtered.map((c) => this.toCompanyView(c)), limit, cursor);
  }

  async getCompany(actor: RequestUser, companyId: string): Promise<CompanyView> {
    this.requireAnyRole(actor);
    const item = await this.deps.store.get<CompanyItem>(companyProfileKey(companyId).PK, "PROFILE");
    if (!item) throw new AppError(404, "NOT_FOUND", "Company not found");
    return this.toCompanyView(item);
  }

  async updateCompany(actor: RequestUser, companyId: string, input: UpdateCompanyRequest, requestId: string): Promise<CompanyView> {
    this.requireRole(actor, UserRole.TPO);
    const body = asObject(input);
    const existing = await this.deps.store.get<CompanyItem>(companyProfileKey(companyId).PK, "PROFILE");
    if (!existing) throw new AppError(404, "NOT_FOUND", "Company not found");
    const name = body.name === undefined ? existing.name : requireString(body.name, "name", 2, 120);
    const updated: CompanyItem = {
      ...existing,
      name,
      normalizedName: name.trim().toLowerCase().replace(/\s+/g, " "),
      website: body.website === undefined ? existing.website : optionalUrl(body.website, "website"),
      industry: body.industry === undefined ? existing.industry : optionalString(body.industry, "industry", 100),
      location: body.location === undefined ? existing.location : optionalString(body.location, "location", 160),
      active: optionalBoolean(body.active, "active") ?? existing.active,
      updatedAt: nowIso(),
    };
    await this.deps.store.put(updated as unknown as { PK: string; SK: string });
    await this.deps.audit.record({
      entityType: "Company", entityId: companyId, action: "COMPANY_UPDATED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      before: { name: existing.name, active: existing.active }, after: { name, active: updated.active },
    });
    return this.toCompanyView(updated);
  }

  /** Soft delete. Companies with non-archived drives cannot be removed. */
  async deleteCompany(actor: RequestUser, companyId: string, requestId: string): Promise<CompanyView> {
    this.requireRole(actor, UserRole.TPO);
    const existing = await this.deps.store.get<CompanyItem>(companyProfileKey(companyId).PK, "PROFILE");
    if (!existing) throw new AppError(404, "NOT_FOUND", "Company not found");
    const drives = await queryAll<DriveItem>((opts) =>
      this.deps.store.queryGsi2<DriveItem>("DRIVES", "CREATED#", opts));
    if (drives.some((d) => d.companyId === companyId && d.status !== "ARCHIVED")) {
      throw conflict("Archive this company's drives before deleting it");
    }
    const updated: CompanyItem = { ...existing, active: false, updatedAt: nowIso() };
    await this.deps.store.put(updated as unknown as { PK: string; SK: string });
    await this.deps.audit.record({
      entityType: "Company", entityId: companyId, action: "COMPANY_DELETED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      before: { active: existing.active }, after: { active: false },
    });
    return this.toCompanyView(updated);
  }

  // -------------------------------------------------------------------------
  // Recruiters
  // -------------------------------------------------------------------------

  async createRecruiter(actor: RequestUser, input: CreateRecruiterRequest, requestId: string): Promise<RecruiterSummary> {
    this.requireRole(actor, UserRole.TPO);
    const body = asObject(input);
    const email = requireEmail(body.email);
    const fullName = requireString(body.fullName, "fullName", 2, 100);
    const companyId = requireString(body.companyId, "companyId", 1, 80);
    const company = await this.deps.store.get<CompanyItem>(companyProfileKey(companyId).PK, "PROFILE");
    if (!company) throw badRequest("companyId does not reference an existing company");

    const existing = await this.findRecruiterByEmail(email);
    if (existing) throw conflict("A recruiter with this email already exists");
    const now = nowIso();
    const recruiterId = stableId("recruiter", email);
    const item: RecruiterItem = {
      PK: `RECRUITER#${recruiterId}`,
      SK: "PROFILE",
      ...this.recruiterEmailGsi(email),
      GSI2PK: "RECRUITERS",
      GSI2SK: `RECRUITER#${now}#${recruiterId}`,
      recruiterId,
      email,
      fullName,
      companyId,
      designation: optionalString(body.designation, "designation", 100),
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    await this.deps.store.put(item as unknown as { PK: string; SK: string });
    await this.deps.audit.record({
      entityType: "Recruiter", entityId: recruiterId, action: "RECRUITER_CREATED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      after: { email, fullName, companyId },
    });
    return this.toRecruiterSummary(item, company.name);
  }

  async listRecruiters(actor: RequestUser, query: Record<string, string | undefined>): Promise<PaginatedResponse<RecruiterSummary>> {
    this.requireRole(actor, UserRole.TPO);
    const { limit, cursor } = parsePagination(query);
    const q = query.q?.trim().toLowerCase();
    const all = await queryAll<RecruiterItem>((opts) => this.deps.store.queryGsi2<RecruiterItem>("RECRUITERS", "RECRUITER#", opts));
    const companies = await queryAll<CompanyItem>((opts) => this.deps.store.queryGsi1<CompanyItem>("COMPANY", "COMPANY#", opts));
    const names = new Map(companies.map((c) => [c.companyId, c.name]));
    const filtered = all
      .filter((r) => !q || r.fullName.toLowerCase().includes(q) || r.email.includes(q))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    return paginate(filtered.map((r) => this.toRecruiterSummary(r, names.get(r.companyId))), limit, cursor);
  }

  async updateRecruiter(actor: RequestUser, recruiterId: string, input: UpdateRecruiterRequest, requestId: string): Promise<RecruiterSummary> {
    this.requireRole(actor, UserRole.TPO);
    const body = asObject(input);
    const item = await this.deps.store.get<RecruiterItem>(`RECRUITER#${recruiterId}`, "PROFILE");
    if (!item) throw new AppError(404, "NOT_FOUND", "Recruiter not found");
    const companyId = body.companyId === undefined ? item.companyId : requireString(body.companyId, "companyId", 1, 80);
    const company = await this.deps.store.get<CompanyItem>(companyProfileKey(companyId).PK, "PROFILE");
    if (!company) throw badRequest("companyId does not reference an existing company");
    const updated: RecruiterItem = {
      ...item,
      fullName: body.fullName === undefined ? item.fullName : requireString(body.fullName, "fullName", 2, 100),
      companyId,
      designation: body.designation === undefined ? item.designation : optionalString(body.designation, "designation", 100),
      active: optionalBoolean(body.active, "active") ?? item.active,
      updatedAt: nowIso(),
    };
    await this.deps.store.put(updated as unknown as { PK: string; SK: string });
    await this.deps.audit.record({
      entityType: "Recruiter", entityId: recruiterId, action: "RECRUITER_UPDATED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      before: { active: item.active, companyId: item.companyId }, after: { active: updated.active, companyId },
    });
    return this.toRecruiterSummary(updated, company.name);
  }

  async getMyRecruiterProfile(actor: RequestUser): Promise<RecruiterSummary | null> {
    this.requireRole(actor, UserRole.RECRUITER);
    const recruiter = await this.findRecruiterByEmail(actor.email);
    if (!recruiter) return null;
    const company = await this.deps.store.get<CompanyItem>(companyProfileKey(recruiter.companyId).PK, "PROFILE");
    return this.toRecruiterSummary(recruiter, company?.name);
  }

  async linkRecruiterUser(actor: RequestUser): Promise<void> {
    if (actor.role !== UserRole.RECRUITER) return;
    const recruiter = await this.findRecruiterByEmail(actor.email);
    if (!recruiter || recruiter.linkedUserId === actor.userId) return;
    await this.deps.store.put({ ...recruiter, linkedUserId: actor.userId, updatedAt: nowIso() } as unknown as { PK: string; SK: string });
  }

  private recruiterEmailGsi(email: string): { GSI1PK: string; GSI1SK: string } {
    return { GSI1PK: `RECRUITER_EMAIL#${normalizeEmail(email)}`, GSI1SK: "RECRUITER" };
  }

  private async findRecruiterByEmail(email: string): Promise<RecruiterItem | null> {
    const page = await this.deps.store.queryGsi1<RecruiterItem>(`RECRUITER_EMAIL#${normalizeEmail(email)}`, "RECRUITER", { limit: 1 });
    return page.items[0] ?? null;
  }

  // -------------------------------------------------------------------------
  // Drives
  // -------------------------------------------------------------------------

  async createDrive(actor: RequestUser, input: CreateDriveRequest, requestId: string): Promise<DriveView> {
    this.requireRole(actor, UserRole.TPO);
    const body = asObject(input);
    const companyId = requireString(body.companyId, "companyId", 1, 80);
    const company = await this.deps.store.get<CompanyItem>(companyProfileKey(companyId).PK, "PROFILE");
    if (!company || !company.active) throw badRequest("companyId does not reference an active company");
    const title = requireString(body.title, "title", 2, 160);
    const applicationDeadline = requireIsoDate(body.applicationDeadline, "applicationDeadline");
    if (Date.parse(applicationDeadline) <= Date.now()) throw badRequest("applicationDeadline must be in the future");
    const eligibility = this.validateEligibility(body.eligibility);
    const now = nowIso();
    const driveId = newId();
    const item: DriveItem = {
      ...driveProfileKey(driveId),
      ...driveStatusGsi1("DRAFT", applicationDeadline, driveId),
      ...driveCreatedGsi2(now, driveId),
      driveId,
      companyId,
      companyName: company.name,
      title,
      description: optionalString(body.description, "description", 5000),
      jobLocation: optionalString(body.jobLocation, "jobLocation", 160),
      employmentType: optionalString(body.employmentType, "employmentType", 80),
      status: "DRAFT",
      applicationDeadline,
      driveDate: optionalIsoDate(body.driveDate, "driveDate"),
      eligibility,
      createdByUserId: actor.userId,
      createdAt: now,
      updatedAt: now,
    };
    await this.deps.store.put(item as unknown as { PK: string; SK: string });
    await this.deps.audit.record({
      entityType: "Drive", entityId: driveId, action: "DRIVE_CREATED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      after: { title, companyId, status: "DRAFT" },
    });
    return this.toDriveView(item);
  }

  async updateDrive(actor: RequestUser, driveId: string, input: UpdateDriveRequest, requestId: string): Promise<DriveView> {
    this.requireRole(actor, UserRole.TPO);
    const body = asObject(input);
    const existing = await this.getDriveItem(driveId);
    if (existing.status === "ARCHIVED") throw conflict("Archived drives cannot be edited");
    let companyId = existing.companyId;
    let companyName = existing.companyName;
    if (body.companyId !== undefined) {
      companyId = requireString(body.companyId, "companyId", 1, 80);
      const company = await this.deps.store.get<CompanyItem>(companyProfileKey(companyId).PK, "PROFILE");
      if (!company || !company.active) throw badRequest("companyId does not reference an active company");
      companyName = company.name;
    }
    const deadline = body.applicationDeadline === undefined
      ? existing.applicationDeadline
      : requireIsoDate(body.applicationDeadline, "applicationDeadline");
    if (Date.parse(deadline) <= Date.now() && existing.status === "DRAFT") {
      throw badRequest("applicationDeadline must be in the future");
    }
    const updated: DriveItem = {
      ...existing,
      companyId,
      companyName,
      title: body.title === undefined ? existing.title : requireString(body.title, "title", 2, 160),
      description: body.description === undefined ? existing.description : optionalString(body.description, "description", 5000),
      jobLocation: body.jobLocation === undefined ? existing.jobLocation : optionalString(body.jobLocation, "jobLocation", 160),
      employmentType: body.employmentType === undefined ? existing.employmentType : optionalString(body.employmentType, "employmentType", 80),
      applicationDeadline: deadline,
      driveDate: body.driveDate === undefined ? existing.driveDate : optionalIsoDate(body.driveDate, "driveDate"),
      eligibility: body.eligibility === undefined ? existing.eligibility : this.validateEligibility(body.eligibility),
      updatedAt: nowIso(),
    };
    updated.GSI1PK = driveStatusGsi1(updated.status, updated.applicationDeadline, driveId).GSI1PK;
    updated.GSI1SK = driveStatusGsi1(updated.status, updated.applicationDeadline, driveId).GSI1SK;
    await this.deps.store.put(updated as unknown as { PK: string; SK: string });
    await this.deps.audit.record({
      entityType: "Drive", entityId: driveId, action: "DRIVE_UPDATED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      before: { title: existing.title, status: existing.status, deadline: existing.applicationDeadline },
      after: { title: updated.title, status: updated.status, deadline: updated.applicationDeadline },
    });
    return this.toDriveView(updated);
  }

  async publishDrive(actor: RequestUser, driveId: string, requestId: string): Promise<DriveView> {
    return this.changeDriveStatus(actor, driveId, "PUBLISHED", requestId);
  }

  async closeDrive(actor: RequestUser, driveId: string, requestId: string): Promise<DriveView> {
    return this.changeDriveStatus(actor, driveId, "CLOSED", requestId);
  }

  async archiveDrive(actor: RequestUser, driveId: string, requestId: string): Promise<DriveView> {
    return this.changeDriveStatus(actor, driveId, "ARCHIVED", requestId);
  }

  private async changeDriveStatus(actor: RequestUser, driveId: string, status: DriveStatus, requestId: string): Promise<DriveView> {
    this.requireRole(actor, UserRole.TPO);
    const existing = await this.getDriveItem(driveId);
    if (existing.status === status) throw conflict(`Drive is already ${status}`);
    if (status === "PUBLISHED") {
      if (existing.status !== "DRAFT" && existing.status !== "CLOSED") {
        throw conflict("Only DRAFT or CLOSED drives can be published");
      }
      if (Date.parse(existing.applicationDeadline) <= Date.now()) {
        throw conflict("Cannot publish a drive whose application deadline has passed");
      }
    }
    if (status === "CLOSED" && existing.status !== "PUBLISHED") throw conflict("Only published drives can be closed");
    if (status === "ARCHIVED" && existing.status === "ARCHIVED") throw conflict("Drive is already archived");
    const now = nowIso();
    const gsi = driveStatusGsi1(status, existing.applicationDeadline, driveId);
    const updated: DriveItem = {
      ...existing,
      ...gsi,
      status,
      publishedAt: status === "PUBLISHED" ? now : existing.publishedAt,
      closedAt: status === "CLOSED" ? now : existing.closedAt,
      updatedAt: now,
    };
    await this.deps.store.put(updated as unknown as { PK: string; SK: string });
    await this.deps.audit.record({
      entityType: "Drive", entityId: driveId, action: `DRIVE_${status}`,
      actor: { userId: actor.userId, role: actor.role }, requestId,
      before: { status: existing.status }, after: { status },
    });
    if (status === "PUBLISHED") {
      const students = await this.deps.users.listUsers(UserRole.STUDENT);
      await Promise.all(students.slice(0, 500).map((student) => this.notify(student.userId, {
        type: "DRIVE_PUBLISHED",
        title: "New placement drive published",
        message: `${updated.title} at ${updated.companyName} is open. Apply by ${new Date(updated.applicationDeadline).toLocaleDateString()}.`,
        entityType: "Drive",
        entityId: driveId,
      }).catch(() => undefined)));
    }
    return this.toDriveView(updated);
  }

  async assignRecruiter(actor: RequestUser, driveId: string, input: AssignRecruiterRequest, requestId: string): Promise<{ driveId: string; recruiter: RecruiterSummary }> {
    this.requireRole(actor, UserRole.TPO);
    const body = asObject(input);
    const recruiterId = requireString(body.recruiterId, "recruiterId", 1, 80);
    const drive = await this.getDriveItem(driveId);
    const recruiter = await this.deps.store.get<RecruiterItem>(`RECRUITER#${recruiterId}`, "PROFILE");
    if (!recruiter) throw badRequest("recruiterId does not reference an existing recruiter");
    if (!recruiter.active) throw conflict("Recruiter is inactive");
    const now = nowIso();
    const item: AssignmentItem = {
      ...recruiterAssignmentKey(driveId, recruiterId),
      ...recruiterAssignmentGsi1(recruiterId, driveId),
      driveId,
      recruiterId,
      recruiterEmail: recruiter.email,
      linkedUserId: recruiter.linkedUserId,
      companyId: drive.companyId,
      assignedByUserId: actor.userId,
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    await this.deps.store.put(item as unknown as { PK: string; SK: string });
    await this.deps.audit.record({
      entityType: "Drive", entityId: driveId, action: "RECRUITER_ASSIGNED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      after: { recruiterId, recruiterEmail: recruiter.email },
    });
    if (recruiter.linkedUserId) {
      await this.notify(recruiter.linkedUserId, {
        type: "DRIVE_ASSIGNED",
        title: "Drive assigned to you",
        message: `${drive.title} at ${drive.companyName} was assigned to you.`,
        entityType: "Drive", entityId: driveId,
      }).catch(() => undefined);
    }
    return { driveId, recruiter: this.toRecruiterSummary(recruiter) };
  }

  async listDrives(actor: RequestUser, query: DriveListQuery, rawQuery: Record<string, string | undefined>): Promise<PaginatedResponse<DriveView>> {
    this.requireAnyRole(actor);
    const { limit, cursor } = parsePagination(rawQuery);
    let drives: DriveItem[] = [];

    if (actor.role === UserRole.STUDENT) {
      drives = await queryAll<DriveItem>((opts) =>
        this.deps.store.queryGsi1<DriveItem>("DRIVE_STATUS#PUBLISHED", "DEADLINE#", opts));
    } else if (actor.role === UserRole.RECRUITER) {
      const recruiter = await this.findRecruiterByEmail(actor.email);
      if (!recruiter) return { items: [], nextCursor: undefined };
      const assignments = await queryAll<AssignmentItem>((opts) =>
        this.deps.store.queryGsi1<AssignmentItem>(`USER#${recruiter.recruiterId}`, "ASSIGNMENT#DRIVE#", opts));
      const driveIds = new Set(assignments.filter((a) => a.active).map((a) => a.driveId));
      for (const driveId of driveIds) {
        const drive = await this.deps.store.get<DriveItem>(driveProfileKey(driveId).PK, "PROFILE");
        if (drive) drives.push(drive);
      }
    } else {
      drives = await queryAll<DriveItem>((opts) => this.deps.store.queryGsi2<DriveItem>("DRIVES", "CREATED#", opts));
    }

    const statusFilter = query.status ?? (actor.role === UserRole.STUDENT ? "PUBLISHED" : undefined);
    const q = query.q?.trim().toLowerCase();
    const location = query.location?.trim().toLowerCase();
    const jobType = query.jobType?.trim().toLowerCase();
    const branch = query.branch?.trim().toLowerCase();

    let filtered = drives.filter((d) => {
      if (statusFilter && d.status !== statusFilter) return false;
      if (!statusFilter && actor.role === UserRole.STUDENT && d.status !== "PUBLISHED") return false;
      if (q && !`${d.title} ${d.companyName} ${d.description ?? ""}`.toLowerCase().includes(q)) return false;
      if (location && !(d.jobLocation ?? "").toLowerCase().includes(location)) return false;
      if (jobType && !(d.employmentType ?? "").toLowerCase().includes(jobType)) return false;
      if (branch) {
        const allowed = d.eligibility.allowedDepartments;
        if (allowed && allowed.length > 0 && !allowed.some((dep) => dep.toLowerCase() === branch)) return false;
      }
      if (query.companyId && d.companyId !== query.companyId) return false;
      return true;
    });

    const profile = actor.role === UserRole.STUDENT ? await this.deps.profiles.get(actor.userId) : null;
    const views: DriveView[] = [];
    for (const drive of filtered) {
      const view = await this.enrichDrive(drive, actor, profile);
      if (query.eligibleOnly && actor.role === UserRole.STUDENT && !view.isEligible) continue;
      views.push(view);
    }

    views.sort((a, b) => actor.role === UserRole.TPO
      ? b.createdAt.localeCompare(a.createdAt)
      : a.applicationDeadline.localeCompare(b.applicationDeadline));
    filtered = [];
    return paginate(views, limit, cursor);
  }

  async getDrive(actor: RequestUser, driveId: string): Promise<DriveView> {
    this.requireAnyRole(actor);
    const drive = await this.getDriveItem(driveId);
    if (actor.role === UserRole.STUDENT && drive.status !== "PUBLISHED") {
      throw new AppError(404, "NOT_FOUND", "Drive not found");
    }
    if (actor.role === UserRole.RECRUITER) await this.requireAssignedRecruiter(actor, driveId);
    const profile = actor.role === UserRole.STUDENT ? await this.deps.profiles.get(actor.userId) : null;
    return this.enrichDrive(drive, actor, profile);
  }

  async checkEligibility(actor: RequestUser, driveId: string): Promise<EligibilityCheckResponse> {
    this.requireRole(actor, UserRole.STUDENT);
    const drive = await this.getDriveItem(driveId);
    const profile = await this.deps.profiles.get(actor.userId);
    const reasons = this.evaluateEligibility(drive, profile);
    return { driveId, studentId: actor.userId, eligible: reasons.length === 0, reasons };
  }

  private evaluateEligibility(
    drive: DriveItem,
    profile: Awaited<ReturnType<StudentProfileRepository["get"]>>,
  ): EligibilityReason[] {
    const reasons: EligibilityReason[] = [];
    if (drive.status !== "PUBLISHED") {
      reasons.push({ code: "DRIVE_NOT_PUBLISHED", message: "This drive is not currently accepting applications." });
    }
    if (Date.parse(drive.applicationDeadline) <= Date.now()) {
      reasons.push({ code: "DEADLINE_PASSED", message: "The application deadline has passed." });
    }
    if (!profile) {
      reasons.push({ code: "PROFILE_MISSING", message: "Complete your student profile before applying." });
      return reasons;
    }
    if (!profile.fullName?.trim()) reasons.push({ code: "PROFILE_INCOMPLETE", message: "Add your full name to your profile." });
    if (!profile.department?.trim()) reasons.push({ code: "PROFILE_INCOMPLETE", message: "Add your department to your profile." });
    if (profile.graduationYear == null) reasons.push({ code: "PROFILE_INCOMPLETE", message: "Add your graduation year to your profile." });
    if (profile.cgpa == null) reasons.push({ code: "PROFILE_INCOMPLETE", message: "Add your CGPA to your profile." });

    const criteria = drive.eligibility;
    if (criteria.requireResume && !profile.resumeFileId) {
      reasons.push({ code: "RESUME_REQUIRED", message: "Upload a resume before applying to this drive." });
    }
    if (criteria.minCgpa !== undefined && profile.cgpa != null && profile.cgpa < criteria.minCgpa) {
      reasons.push({ code: "CGPA_BELOW_MIN", message: `Minimum CGPA is ${criteria.minCgpa}; your CGPA is ${profile.cgpa}.` });
    }
    if (criteria.allowedDepartments?.length && profile.department) {
      const allowed = criteria.allowedDepartments.map((d) => d.toLowerCase());
      if (!allowed.includes(profile.department.toLowerCase())) {
        reasons.push({ code: "DEPARTMENT_NOT_ALLOWED", message: `This drive is open to: ${criteria.allowedDepartments.join(", ")}.` });
      }
    }
    if (criteria.allowedGraduationYears?.length && profile.graduationYear != null && !criteria.allowedGraduationYears.includes(profile.graduationYear)) {
      reasons.push({ code: "GRADUATION_YEAR_NOT_ALLOWED", message: `Graduation year must be one of: ${criteria.allowedGraduationYears.join(", ")}.` });
    }
    if (criteria.requiredSkills?.length) {
      const studentSkills = new Set((profile.skills ?? []).map((s) => s.toLowerCase()));
      const missing = criteria.requiredSkills.filter((s) => !studentSkills.has(s.toLowerCase()));
      if (missing.length) {
        reasons.push({ code: "REQUIRED_SKILLS_MISSING", message: `Missing required skills: ${missing.join(", ")}.` });
      }
    }
    return reasons;
  }

  // -------------------------------------------------------------------------
  // Applications
  // -------------------------------------------------------------------------

  async applyToDrive(actor: RequestUser, driveId: string, input: ApplyToDriveRequest, idempotencyKey: string, requestId: string): Promise<ApplicationView> {
    this.requireRole(actor, UserRole.STUDENT);
    if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 200) {
      throw badRequest("Idempotency-Key header is required (8-200 characters)");
    }
    const body = asObject(input);
    const coverNote = optionalString(body.coverNote, "coverNote", 2000);
    const operation = "APPLY_DRIVE";

    const existingRecord = await this.getIdempotency(actor.userId, operation, idempotencyKey);
    if (existingRecord?.status === "COMPLETED" && existingRecord.responseBody) {
      return existingRecord.responseBody as ApplicationView;
    }
    if (existingRecord?.status === "IN_PROGRESS") throw conflict("An identical request is already in progress");
    await this.putIdempotency(actor.userId, operation, idempotencyKey, "IN_PROGRESS");

    try {
      const drive = await this.getDriveItem(driveId);
      const profile = await this.deps.profiles.get(actor.userId);
      const reasons = this.evaluateEligibility(drive, profile);
      if (reasons.length) {
        throw new AppError(422, "NOT_ELIGIBLE", "You are not eligible to apply to this drive", { reasons });
      }
      const lock = applicationUniquenessLockKey(driveId, actor.userId);
      try {
        await this.deps.store.put({
          ...lock,
          entityType: "APPLICATION_LOCK",
          driveId,
          studentId: actor.userId,
          resumeFileId: profile?.resumeFileId,
          createdAt: nowIso(),
        }, { ifNotExists: true });
      } catch (err) {
        if (err instanceof AppError && err.code === "CONFLICT") {
          throw conflict("You have already applied to this drive");
        }
        throw err;
      }

      const now = nowIso();
      const applicationId = newId();
      const app: ApplicationItem = {
        ...applicationKey(driveId, applicationId),
        ...applicationByStudentGsi1(actor.userId, now, applicationId),
        ...applicationByStatusGsi2(ApplicationStatus.APPLIED, now, applicationId),
        applicationId,
        driveId,
        studentId: actor.userId,
        studentName: profile?.fullName ?? actor.name ?? actor.email,
        studentEmail: actor.email,
        department: profile?.department,
        graduationYear: profile?.graduationYear ?? undefined,
        cgpa: profile?.cgpa ?? undefined,
        skills: profile?.skills ?? [],
        companyId: drive.companyId,
        companyName: drive.companyName,
        driveTitle: drive.title,
        status: ApplicationStatus.APPLIED,
        resumeFileId: profile?.resumeFileId,
        coverNote,
        appliedAt: now,
        statusUpdatedAt: now,
        statusUpdatedByUserId: actor.userId,
        createdAt: now,
        updatedAt: now,
      };
      await this.persistApplication(app);
      await this.recordTimeline(applicationId, ApplicationStatus.APPLIED, actor.userId, "Application submitted", now);

      const view = this.toApplicationView(app, []);
      await this.putIdempotency(actor.userId, operation, idempotencyKey, "COMPLETED", view);
      await this.deps.audit.record({
        entityType: "Application", entityId: applicationId, action: "APPLICATION_CREATED",
        actor: { userId: actor.userId, role: actor.role }, requestId,
        after: { driveId, status: ApplicationStatus.APPLIED },
      });
      await this.notify(actor.userId, {
        type: "APPLICATION_SUBMITTED",
        title: "Application submitted",
        message: `Your application for ${drive.title} at ${drive.companyName} was submitted.`,
        entityType: "Application", entityId: applicationId,
      }).catch(() => undefined);
      await this.notifyDriveRecruiters(driveId, {
        type: "APPLICATION_SUBMITTED",
        title: "New applicant",
        message: `${app.studentName} applied to ${drive.title}.`,
        entityType: "Application", entityId: applicationId,
      }).catch(() => undefined);
      return view;
    } catch (err) {
      await this.putIdempotency(actor.userId, operation, idempotencyKey, "FAILED");
      throw err;
    }
  }

  async listMyApplications(actor: RequestUser, query: ApplicationListQuery): Promise<PaginatedResponse<ApplicationView>> {
    this.requireRole(actor, UserRole.STUDENT);
    const all = await queryAll<ApplicationItem>((opts) =>
      this.deps.store.queryGsi1<ApplicationItem>(`USER#${actor.userId}`, "APP#", opts));
    return this.filterApplications(all, query);
  }

  async getApplication(actor: RequestUser, applicationId: string): Promise<ApplicationView> {
    const app = await this.getApplicationItem(applicationId);
    await this.authorizeApplicationAccess(actor, app);
    const history = await this.getTimeline(applicationId);
    return this.toApplicationView(app, history);
  }

  async listDriveApplications(actor: RequestUser, driveId: string, query: ApplicationListQuery): Promise<PaginatedResponse<ApplicationView>> {
    this.requireAnyRole(actor);
    if (actor.role === UserRole.STUDENT) throw forbidden();
    if (actor.role === UserRole.RECRUITER) await this.requireAssignedRecruiter(actor, driveId);
    const drive = await this.getDriveItem(driveId);
    const all = await queryAll<ApplicationItem>((opts) =>
      this.deps.store.query<ApplicationItem>(driveProfileKey(driveId).PK, "APP#", opts));
    const result = await this.filterApplications(all, query);
    return { ...result, items: result.items.map((a) => ({ ...a, companyName: a.companyName || drive.companyName })) };
  }

  async updateApplicationStatus(actor: RequestUser, applicationId: string, input: UpdateApplicationStatusRequest, requestId: string): Promise<ApplicationView> {
    const body = asObject(input);
    const status = body.status as ApplicationStatus;
    if (!Object.values(ApplicationStatus).includes(status)) throw badRequest("status is invalid");
    const note = optionalString(body.note, "note", 500);
    const app = await this.getApplicationItem(applicationId);
    const drive = await this.getDriveItem(app.driveId);
    await this.authorizeApplicationManagement(actor, app);
    if (drive.status === "ARCHIVED") throw conflict("Archived drives cannot be modified");
    const updated = await this.applyStatusTransition(actor, app, status, note, requestId);
    const history = await this.getTimeline(applicationId);
    return this.toApplicationView(updated, history);
  }

  private async applyStatusTransition(actor: RequestUser, app: ApplicationItem, to: ApplicationStatus, note: string | undefined, requestId: string): Promise<ApplicationItem> {
    const validation = validateApplicationStatusTransition(app.status, to);
    if (!validation.ok) {
      throw conflict(validation.message, { allowed: validation.allowed, current: app.status });
    }
    const now = nowIso();
    const updated: ApplicationItem = {
      ...app,
      ...applicationByStatusGsi2(to, app.appliedAt, app.applicationId),
      status: to,
      statusUpdatedAt: now,
      statusUpdatedByUserId: actor.userId,
      updatedAt: now,
    };
    await this.persistApplication(updated);
    await this.recordTimeline(app.applicationId, to, actor.userId, note, now);
    await this.deps.audit.record({
      entityType: "Application", entityId: app.applicationId, action: "APPLICATION_STATUS_CHANGED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      before: { status: app.status }, after: { status: to }, metadata: { note },
    });
    const notificationType = to === ApplicationStatus.SHORTLISTED
      ? "APPLICATION_SHORTLISTED"
      : to === ApplicationStatus.REJECTED
        ? "APPLICATION_REJECTED"
        : to === ApplicationStatus.SELECTED
          ? "SELECTION_ANNOUNCED"
          : "APPLICATION_STATUS_CHANGED";
    await this.notify(app.studentId, {
      type: notificationType,
      title: `Application update: ${to.replaceAll("_", " ")}`,
      message: `Your application for ${app.driveTitle} at ${app.companyName} is now ${to.replaceAll("_", " ")}.`,
      entityType: "Application", entityId: app.applicationId,
      metadata: { status: to, driveTitle: app.driveTitle, companyName: app.companyName, note },
    }).catch(() => undefined);
    return updated;
  }

  // -------------------------------------------------------------------------
  // Interviews
  // -------------------------------------------------------------------------

  async scheduleInterview(actor: RequestUser, applicationId: string, input: CreateInterviewRequest, requestId: string): Promise<InterviewView> {
    const app = await this.getApplicationItem(applicationId);
    await this.authorizeApplicationManagement(actor, app);
    if (app.status !== ApplicationStatus.SHORTLISTED && app.status !== ApplicationStatus.INTERVIEW_SCHEDULED) {
      throw conflict("Interviews can only be scheduled for shortlisted applications");
    }
    const body = asObject(input);
    const roundType = requireString(body.roundType, "roundType", 2, 80);
    const scheduledAt = requireIsoDate(body.scheduledAt, "scheduledAt");
    if (Date.parse(scheduledAt) < Date.now() - 5 * 60 * 1000) throw badRequest("scheduledAt cannot be in the past");
    const scheduledEndAt = optionalIsoDate(body.scheduledEndAt, "scheduledEndAt");
    if (scheduledEndAt && scheduledEndAt <= scheduledAt) throw badRequest("scheduledEndAt must be after scheduledAt");
    const meetingLink = optionalUrl(body.meetingLink, "meetingLink");
    const location = optionalString(body.location, "location", 200);
    const instructions = optionalString(body.instructions, "instructions", 2000);
    if (!meetingLink && !location) throw badRequest("Provide a meetingLink or location for the interview");

    if (app.status === ApplicationStatus.SHORTLISTED) {
      await this.applyStatusTransition(actor, app, ApplicationStatus.INTERVIEW_SCHEDULED, `Interview scheduled: ${roundType}`, requestId);
    }

    const existingRounds = await queryAll<InterviewItem>((opts) =>
      this.deps.store.query<InterviewItem>(`APP#${applicationId}`, "ROUND#", opts));
    const now = nowIso();
    const roundId = newId();
    const roundNumber = existingRounds.length + 1;
    const item: InterviewItem = {
      ...interviewRoundKey(applicationId, scheduledAt, roundId),
      ...interviewByStudentGsi1(app.studentId, scheduledAt, roundId),
      GSI2PK: "INTERVIEWS",
      GSI2SK: `SCHEDULED#${scheduledAt}#${roundId}`,
      roundId,
      applicationId,
      driveId: app.driveId,
      studentId: app.studentId,
      studentName: app.studentName,
      driveTitle: app.driveTitle,
      roundNumber,
      roundType,
      status: "SCHEDULED",
      scheduledAt,
      scheduledEndAt,
      location,
      meetingLink,
      instructions,
      createdByUserId: actor.userId,
      createdAt: now,
      updatedAt: now,
    };
    await this.deps.store.put(item as unknown as { PK: string; SK: string });
    await this.deps.store.put({
      PK: `INTERVIEW#${roundId}`,
      SK: "LOOKUP",
      entityType: "INTERVIEW_LOOKUP",
      roundId,
      applicationId,
      driveId: app.driveId,
      studentId: app.studentId,
    });
    const fresh = await this.getApplicationItem(applicationId);
    await this.persistApplication({ ...fresh, latestInterviewRoundId: roundId, updatedAt: now });
    await this.deps.audit.record({
      entityType: "Interview", entityId: roundId, action: "INTERVIEW_SCHEDULED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      after: { applicationId, roundType, scheduledAt },
    });
    await this.notify(app.studentId, {
      type: "INTERVIEW_SCHEDULED",
      title: `Interview scheduled: ${roundType}`,
      message: `${app.driveTitle} at ${app.companyName} on ${new Date(scheduledAt).toLocaleString()}.`,
      entityType: "Interview", entityId: roundId,
      metadata: { roundType, roundNumber, scheduledAt, driveTitle: app.driveTitle, companyName: app.companyName, location, meetingLink },
    }).catch(() => undefined);
    return this.toInterviewView(item);
  }

  async updateInterview(actor: RequestUser, roundId: string, input: UpdateInterviewRequest, requestId: string): Promise<InterviewView> {
    const round = await this.findInterviewById(roundId);
    if (!round) throw new AppError(404, "NOT_FOUND", "Interview not found");
    const app = await this.getApplicationItem(round.applicationId);
    await this.authorizeApplicationManagement(actor, app);
    const body = asObject(input);
    const status = body.status as InterviewRoundStatus | undefined;
    if (status && !["SCHEDULED", "COMPLETED", "CANCELLED", "NO_SHOW"].includes(status)) throw badRequest("status is invalid");
    const rating = optionalNumber(body.rating, "rating", 1, 5);
    const feedbackNotes = optionalString(body.feedbackNotes, "feedbackNotes", 2000);
    const updated: InterviewItem = {
      ...round,
      status: status ?? round.status,
      scheduledAt: body.scheduledAt === undefined ? round.scheduledAt : requireIsoDate(body.scheduledAt, "scheduledAt"),
      scheduledEndAt: body.scheduledEndAt === undefined ? round.scheduledEndAt : optionalIsoDate(body.scheduledEndAt, "scheduledEndAt"),
      location: body.location === undefined ? round.location : optionalString(body.location, "location", 200),
      meetingLink: body.meetingLink === undefined ? round.meetingLink : optionalUrl(body.meetingLink, "meetingLink"),
      instructions: body.instructions === undefined ? round.instructions : optionalString(body.instructions, "instructions", 2000),
      rating: rating ?? round.rating,
      feedbackNotes: feedbackNotes ?? round.feedbackNotes,
      updatedAt: nowIso(),
    };
    await this.deps.store.put(updated as unknown as { PK: string; SK: string });
    await this.deps.audit.record({
      entityType: "Interview", entityId: roundId, action: "INTERVIEW_UPDATED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      before: { status: round.status }, after: { status: updated.status },
    });
    const outcome = optionalString(body.outcome, "outcome", 20);
    if (outcome) {
      if (!["SELECTED", "REJECTED", "NEXT_ROUND"].includes(outcome)) throw badRequest("outcome must be SELECTED, REJECTED, or NEXT_ROUND");
      const fresh = await this.getApplicationItem(app.applicationId);
      const target = outcome === "SELECTED" ? ApplicationStatus.SELECTED : outcome === "REJECTED" ? ApplicationStatus.REJECTED : ApplicationStatus.SHORTLISTED;
      if (fresh.status !== target) {
        await this.applyStatusTransition(actor, fresh, target, `Interview result: ${outcome}`, requestId);
      }
    }
    return this.toInterviewView(updated);
  }

  async listStudentInterviews(actor: RequestUser): Promise<PaginatedResponse<InterviewView>> {
    this.requireRole(actor, UserRole.STUDENT);
    const all = await queryAll<InterviewItem>((opts) =>
      this.deps.store.queryGsi1<InterviewItem>(`USER#${actor.userId}`, "INTERVIEW#", opts));
    all.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    return { items: all.map((i) => this.toInterviewView(i)) };
  }

  async listApplicationInterviews(actor: RequestUser, applicationId: string): Promise<PaginatedResponse<InterviewView>> {
    const app = await this.getApplicationItem(applicationId);
    await this.authorizeApplicationAccess(actor, app);
    const all = await queryAll<InterviewItem>((opts) =>
      this.deps.store.query<InterviewItem>(`APP#${applicationId}`, "ROUND#", opts));
    all.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    return { items: all.map((i) => this.toInterviewView(i)) };
  }

  private async findInterviewById(roundId: string): Promise<InterviewItem | null> {
    const lookup = await this.deps.store.get<{ applicationId: string }>(`INTERVIEW#${roundId}`, "LOOKUP");
    if (lookup) {
      const rounds = await queryAll<InterviewItem>((opts) =>
        this.deps.store.query<InterviewItem>(`APP#${lookup.applicationId}`, "ROUND#", opts));
      return rounds.find((r) => r.roundId === roundId) ?? null;
    }
    // Fallback for data created before lookup records existed.
    const upcoming = await queryAll<InterviewItem>((opts) =>
      this.deps.store.queryGsi2<InterviewItem>("INTERVIEWS", "SCHEDULED#", opts));
    return upcoming.find((i) => i.roundId === roundId) ?? null;
  }

  // -------------------------------------------------------------------------
  // Offers
  // -------------------------------------------------------------------------

  async issueOffer(actor: RequestUser, applicationId: string, input: IssueOfferRequest, requestId: string): Promise<OfferView> {
    const app = await this.getApplicationItem(applicationId);
    await this.authorizeApplicationManagement(actor, app);
    if (app.offerId) throw conflict("An offer has already been issued for this application");
    if (app.status !== ApplicationStatus.SELECTED && app.status !== ApplicationStatus.INTERVIEW_SCHEDULED) {
      throw conflict("Offers can only be issued to selected or interviewed candidates");
    }
    const body = asObject(input);
    let current = app;
    if (current.status === ApplicationStatus.INTERVIEW_SCHEDULED) {
      current = await this.applyStatusTransition(actor, current, ApplicationStatus.SELECTED, "Candidate selected for offer", requestId);
    }
    if (current.status === ApplicationStatus.SELECTED) {
      current = await this.applyStatusTransition(actor, current, ApplicationStatus.OFFERED, "Offer issued", requestId);
    }
    const offerId = newId();
    const now = nowIso();
    const item: OfferItem = {
      ...offerKey(applicationId),
      ...offerByStudentGsi1(app.studentId, now, offerId),
      GSI2PK: "OFFERS",
      GSI2SK: `OFFER#${now}#${offerId}`,
      offerId,
      applicationId,
      driveId: app.driveId,
      studentId: app.studentId,
      studentName: app.studentName,
      companyId: app.companyId,
      companyName: app.companyName,
      driveTitle: app.driveTitle,
      status: "ISSUED",
      title: optionalString(body.title, "title", 160),
      ctc: optionalString(body.ctc, "ctc", 80),
      currency: optionalString(body.currency, "currency", 10) ?? "INR",
      issuedAt: now,
      issuedByUserId: actor.userId,
      notes: optionalString(body.notes, "notes", 2000),
      createdAt: now,
      updatedAt: now,
    };
    await this.deps.store.put(item as unknown as { PK: string; SK: string });
    const latest = await this.getApplicationItem(applicationId);
    await this.persistApplication({ ...latest, offerId, updatedAt: now });
    await this.deps.audit.record({
      entityType: "Offer", entityId: offerId, action: "OFFER_ISSUED",
      actor: { userId: actor.userId, role: actor.role }, requestId,
      after: { applicationId, status: "ISSUED", title: item.title, ctc: item.ctc },
    });
    await this.notify(app.studentId, {
      type: "OFFER_ISSUED",
      title: "Offer issued",
      message: `You received an offer for ${app.driveTitle} at ${app.companyName}.`,
      entityType: "Offer", entityId: offerId,
      metadata: { title: item.title, ctc: item.ctc, driveTitle: app.driveTitle, companyName: app.companyName },
    }).catch(() => undefined);
    return this.toOfferView(item);
  }

  async getOffer(actor: RequestUser, offerId: string): Promise<OfferView> {
    const offer = await this.findOfferById(offerId);
    if (!offer) throw new AppError(404, "NOT_FOUND", "Offer not found");
    await this.authorizeOfferAccess(actor, offer);
    return this.toOfferView(offer);
  }

  async listMyOffers(actor: RequestUser): Promise<PaginatedResponse<OfferView>> {
    this.requireRole(actor, UserRole.STUDENT);
    const all = await queryAll<OfferItem>((opts) =>
      this.deps.store.queryGsi1<OfferItem>(`USER#${actor.userId}`, "OFFER#", opts));
    all.sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
    return { items: all.map((o) => this.toOfferView(o)) };
  }

  async updateOfferStatus(actor: RequestUser, offerId: string, input: UpdateOfferStatusRequest, requestId: string): Promise<OfferView> {
    const offer = await this.findOfferById(offerId);
    if (!offer) throw new AppError(404, "NOT_FOUND", "Offer not found");
    const body = asObject(input);
    const status = body.status as OfferStatus;
    if (!["ACCEPTED", "DECLINED", "WITHDRAWN"].includes(status)) throw badRequest("status is invalid");
    if (status === "WITHDRAWN") {
      await this.authorizeOfferManagement(actor, offer);
      if (offer.status !== "ISSUED") throw conflict("Only issued offers can be withdrawn");
    } else {
      if (actor.userId !== offer.studentId) throw forbidden("Only the offered student can accept or decline");
      if (offer.status !== "ISSUED") throw conflict("Only issued offers can be accepted or declined");
    }
    const updated: OfferItem = { ...offer, status, updatedAt: nowIso() };
    await this.deps.store.put(updated as unknown as { PK: string; SK: string });
    await this.deps.audit.record({
      entityType: "Offer", entityId: offerId, action: `OFFER_${status}`,
      actor: { userId: actor.userId, role: actor.role }, requestId,
      before: { status: offer.status }, after: { status },
    });
    if (status !== "WITHDRAWN") {
      await this.notify(offer.issuedByUserId, {
        type: "OFFER_STATUS_CHANGED",
        title: `Offer ${status.toLowerCase()}`,
        message: `${offer.studentName ?? "The candidate"} ${status.toLowerCase()} the offer for ${offer.driveTitle}.`,
        entityType: "Offer", entityId: offerId,
        metadata: { status, studentName: offer.studentName, driveTitle: offer.driveTitle },
      }).catch(() => undefined);
    }
    return this.toOfferView(updated);
  }

  async createOfferUploadUrl(actor: RequestUser, offerId: string, input: OfferFileUploadUrlRequest, requestId: string): Promise<{
    fileId: string; uploadUrl: string; method: "PUT"; expiresInSeconds: number; requiredHeaders: Record<string, string>;
  }> {
    const offer = await this.findOfferById(offerId);
    if (!offer) throw new AppError(404, "NOT_FOUND", "Offer not found");
    await this.authorizeOfferManagement(actor, offer);
    if (offer.status !== "ISSUED") throw conflict("Only issued offers can receive a letter");
    const body = asObject(input);
    const rawName = String(body.fileName ?? "");
    const fileName = sanitizeFileName(rawName);
    const contentType = String(body.contentType ?? "").trim().toLowerCase();
    const sizeBytes = Number(body.sizeBytes);
    if (!rawName.trim()) throw badRequest("fileName is required");
    if (!isAllowedResumeContentType(contentType) || !isAllowedResumeExtensionForContentType(fileName, contentType)) {
      throw badRequest("Offer letter must be a PDF, JPG, or PNG file");
    }
    if (!Number.isInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > RESUME_MAX_SIZE_BYTES) {
      throw badRequest("sizeBytes must be between 1 and 5 MB");
    }
    const fileId = newId();
    const safeName = fileName.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120);
    const s3Key = `offers/${offer.studentId}/${offer.offerId}/${fileId}/${safeName}`;
    await this.deps.files.createPendingFile({
      fileId,
      ownerId: offer.studentId,
      kind: "OFFER_LETTER",
      bucket: this.deps.config.documentsBucketName,
      s3Key,
      fileName,
      contentType,
      sizeBytes,
      relatedEntityType: "Offer",
      relatedEntityId: offer.offerId,
    });
    const uploadUrl = await this.deps.s3.presignPut({
      bucket: this.deps.config.documentsBucketName,
      key: s3Key,
      contentType,
      contentLength: sizeBytes,
      expiresInSeconds: this.deps.config.resumePresignUploadExpiresSeconds,
    });
    await this.deps.audit.record({
      entityType: "Offer", entityId: offerId, action: "OFFER_UPLOAD_URL_CREATED",
      actor: { userId: actor.userId, role: actor.role }, requestId, metadata: { fileId },
    });
    return {
      fileId,
      uploadUrl,
      method: "PUT",
      expiresInSeconds: this.deps.config.resumePresignUploadExpiresSeconds,
      requiredHeaders: { "Content-Type": contentType },
    };
  }

  async completeOfferUpload(actor: RequestUser, offerId: string, fileId: string, requestId: string): Promise<OfferView> {
    const offer = await this.findOfferById(offerId);
    if (!offer) throw new AppError(404, "NOT_FOUND", "Offer not found");
    await this.authorizeOfferManagement(actor, offer);
    const file = await this.deps.files.getById(fileId);
    if (!file || file.kind !== "OFFER_LETTER" || file.relatedEntityId !== offerId) throw new AppError(404, "NOT_FOUND", "Offer file not found");
    const head = await this.deps.s3.headObject(file.bucket, file.s3Key);
    if (!head.exists) throw badRequest("Upload the offer letter to the presigned URL before completing");
    if (head.contentLength !== undefined && head.contentLength !== file.sizeBytes) throw badRequest("Uploaded file size does not match");
    if (head.contentType) {
      const normalized = head.contentType.split(";")[0].trim().toLowerCase();
      if (normalized !== file.contentType) throw badRequest("Uploaded file content type does not match");
    }
    await this.deps.files.markFileUploaded(file.fileId, file.ownerId, nowIso(), head.contentLength ?? file.sizeBytes, "OFFER_LETTER");
    const updated: OfferItem = { ...offer, offerFileId: file.fileId, offerFileName: file.fileName, updatedAt: nowIso() };
    await this.deps.store.put(updated as unknown as { PK: string; SK: string });
    await this.deps.audit.record({
      entityType: "Offer", entityId: offerId, action: "OFFER_FILE_ATTACHED",
      actor: { userId: actor.userId, role: actor.role }, requestId, metadata: { fileId, sizeBytes: file.sizeBytes },
    });
    return this.toOfferView(updated);
  }

  async createOfferDownloadUrl(actor: RequestUser, offerId: string): Promise<{ downloadUrl: string; fileName: string; expiresInSeconds: number }> {
    const offer = await this.findOfferById(offerId);
    if (!offer) throw new AppError(404, "NOT_FOUND", "Offer not found");
    await this.authorizeOfferAccess(actor, offer);
    if (!offer.offerFileId) throw new AppError(404, "NOT_FOUND", "No offer letter has been uploaded");
    const file = await this.deps.files.getById(offer.offerFileId);
    if (!file || file.uploadStatus !== "UPLOADED") throw new AppError(404, "NOT_FOUND", "Offer letter is not available");
    const url = await this.deps.s3.presignGet({
      bucket: file.bucket,
      key: file.s3Key,
      expiresInSeconds: this.deps.config.resumePresignDownloadExpiresSeconds,
      responseContentDisposition: `inline; filename="${file.fileName.replace(/"/g, "")}"`,
      responseContentType: file.contentType,
    });
    return { downloadUrl: url, fileName: file.fileName, expiresInSeconds: this.deps.config.resumePresignDownloadExpiresSeconds };
  }

  private async findOfferById(offerId: string): Promise<OfferItem | null> {
    const all = await queryAll<OfferItem>((opts) => this.deps.store.queryGsi2<OfferItem>("OFFERS", "OFFER#", opts));
    return all.find((o) => o.offerId === offerId) ?? null;
  }

  // -------------------------------------------------------------------------
  // Analytics
  // -------------------------------------------------------------------------

  async analyticsOverview(actor: RequestUser): Promise<TpoAnalytics> {
    this.requireRole(actor, UserRole.TPO);
    const [students, recruiters, companies, drives, offers] = await Promise.all([
      this.deps.users.listUsers(UserRole.STUDENT),
      this.deps.users.listUsers(UserRole.RECRUITER),
      queryAll<CompanyItem>((opts) => this.deps.store.queryGsi1<CompanyItem>("COMPANY", "COMPANY#", opts)),
      queryAll<DriveItem>((opts) => this.deps.store.queryGsi2<DriveItem>("DRIVES", "CREATED#", opts)),
      queryAll<OfferItem>((opts) => this.deps.store.queryGsi2<OfferItem>("OFFERS", "OFFER#", opts)),
    ]);
    const applications: ApplicationItem[] = [];
    for (const status of Object.values(ApplicationStatus)) {
      const items = await queryAll<ApplicationItem>((opts) =>
        this.deps.store.queryGsi2<ApplicationItem>(`APP_STATUS#${status}`, undefined, opts));
      applications.push(...items);
    }
    const uniqueApps = Array.from(new Map(applications.map((a) => [a.applicationId, a])).values());

    const byStatus = Object.values(ApplicationStatus).map((status) => ({
      label: status,
      count: uniqueApps.filter((a) => a.status === status).length,
    }));
    const deptMap = new Map<string, number>();
    for (const app of uniqueApps) {
      const dept = app.department || "Unspecified";
      deptMap.set(dept, (deptMap.get(dept) ?? 0) + 1);
    }
    const applicantCounts = new Map<string, number>();
    for (const app of uniqueApps) applicantCounts.set(app.companyId, (applicantCounts.get(app.companyId) ?? 0) + 1);

    const topCompanies = Array.from(applicantCounts.entries())
      .map(([companyId, count]) => ({
        companyId,
        companyName: uniqueApps.find((a) => a.companyId === companyId)?.companyName ?? companies.find((c) => c.companyId === companyId)?.name ?? "Unknown",
        applications: count,
        offers: offers.filter((o) => o.companyId === companyId).length,
      }))
      .sort((a, b) => b.applications - a.applications)
      .slice(0, 5);

    const months = new Map<string, { applications: number; offers: number }>();
    for (const app of uniqueApps) {
      const key = monthKey(app.appliedAt);
      const entry = months.get(key) ?? { applications: 0, offers: 0 };
      entry.applications += 1;
      months.set(key, entry);
    }
    for (const offer of offers) {
      const key = monthKey(offer.issuedAt);
      const entry = months.get(key) ?? { applications: 0, offers: 0 };
      entry.offers += 1;
      months.set(key, entry);
    }

    const placedStudentIds = new Set(offers.filter((o) => o.status === "ACCEPTED" || o.status === "ISSUED").map((o) => o.studentId));
    const now = Date.now();
    const upcoming = await queryAll<InterviewItem>((opts) =>
      this.deps.store.queryGsi2<InterviewItem>("INTERVIEWS", "SCHEDULED#", opts));
    const upcomingInterviews = upcoming
      .filter((i) => i.status === "SCHEDULED" && Date.parse(i.scheduledAt) >= now - 86400000)
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
      .slice(0, 5)
      .map((i) => this.toInterviewView(i));

    return {
      totals: {
        students: students.length,
        recruiters: recruiters.length,
        companies: companies.length,
        drives: drives.length,
        publishedDrives: drives.filter((d) => d.status === "PUBLISHED").length,
        applications: uniqueApps.length,
        offers: offers.length,
        selectedStudents: new Set(uniqueApps.filter((a) => a.status === ApplicationStatus.SELECTED || a.status === ApplicationStatus.OFFERED).map((a) => a.studentId)).size,
        placedStudents: placedStudentIds.size,
        placementRate: students.length === 0 ? 0 : Math.round((placedStudentIds.size / students.length) * 100),
      },
      applicationsByStatus: byStatus,
      applicationsByDepartment: Array.from(deptMap.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      topCompanies,
      monthlyApplications: Array.from(months.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-12)
        .map(([month, value]) => ({ month, ...value })),
      dailyApplications: buildDailyApplications(uniqueApps.map((a) => a.appliedAt)),
      upcomingInterviews,
    };
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private async enrichDrive(
    drive: DriveItem,
    actor: RequestUser,
    profile: Awaited<ReturnType<StudentProfileRepository["get"]>>,
  ): Promise<DriveView> {
    const assignments = await queryAll<AssignmentItem>((opts) =>
      this.deps.store.query<AssignmentItem>(driveProfileKey(drive.driveId).PK, "ASSIGNMENT#RECRUITER#", opts));
    const view = this.toDriveView(drive);
    view.assignedRecruiterIds = assignments.map((a) => a.recruiterId);
    const apps = await queryAll<ApplicationItem>((opts) =>
      this.deps.store.query<ApplicationItem>(driveProfileKey(drive.driveId).PK, "APP#", opts));
    view.applicationCount = apps.length;
    if (actor.role === UserRole.STUDENT) {
      const reasons = this.evaluateEligibility(drive, profile);
      view.isEligible = reasons.length === 0;
      view.eligibilityReasons = reasons;
      const lock = await this.deps.store.get<{ applicationId?: string }>(
        applicationUniquenessLockKey(drive.driveId, actor.userId).PK,
        applicationUniquenessLockKey(drive.driveId, actor.userId).SK,
      );
      view.hasApplied = Boolean(lock);
      if (lock?.applicationId) view.applicationId = lock.applicationId;
    }
    return view;
  }

  private async getDriveItem(driveId: string): Promise<DriveItem> {
    const item = await this.deps.store.get<DriveItem>(driveProfileKey(driveId).PK, "PROFILE");
    if (!item) throw new AppError(404, "NOT_FOUND", "Drive not found");
    return item;
  }

  private async getApplicationItem(applicationId: string): Promise<ApplicationItem> {
    const lookup = await this.deps.store.get<ApplicationItem>(applicationLookupKey(applicationId).PK, "LOOKUP");
    if (!lookup) throw new AppError(404, "NOT_FOUND", "Application not found");
    // The lookup record only indexes applicationId -> drive. Always return the
    // canonical application item so status changes update the real record (and
    // its GSI keys) instead of the lookup copy.
    const key = applicationKey(lookup.driveId, applicationId);
    const main = await this.deps.store.get<ApplicationItem>(key.PK, key.SK);
    return main ?? lookup;
  }

  private async persistApplication(app: ApplicationItem): Promise<void> {
    await this.deps.store.put(app as unknown as { PK: string; SK: string });
    const lookup: Record<string, unknown> = {
      ...app,
      PK: applicationLookupKey(app.applicationId).PK,
      SK: "LOOKUP",
    };
    delete lookup.GSI1PK;
    delete lookup.GSI1SK;
    delete lookup.GSI2PK;
    delete lookup.GSI2SK;
    await this.deps.store.put(lookup as unknown as { PK: string; SK: string });
    const lock = applicationUniquenessLockKey(app.driveId, app.studentId);
    await this.deps.store.put({
      ...lock,
      entityType: "APPLICATION_LOCK",
      driveId: app.driveId,
      studentId: app.studentId,
      applicationId: app.applicationId,
      resumeFileId: app.resumeFileId,
      createdAt: app.appliedAt,
    });
  }

  private async recordTimeline(applicationId: string, status: ApplicationStatus, byUserId: string, note: string | undefined, at: string): Promise<void> {
    const item: TimelineItem = {
      PK: `APP#${applicationId}`,
      SK: `HISTORY#${at}#${newId()}`,
      entityType: "APPLICATION_STATUS",
      applicationId,
      status,
      at,
      byUserId,
      note,
    };
    await this.deps.store.put(item as unknown as { PK: string; SK: string });
  }

  private async getTimeline(applicationId: string): Promise<StatusHistoryEntry[]> {
    const items = await queryAll<TimelineItem>((opts) =>
      this.deps.store.query<TimelineItem>(`APP#${applicationId}`, "HISTORY#", opts));
    return items
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((i) => ({ status: i.status, at: i.at, byUserId: i.byUserId, note: i.note }));
  }

  private async filterApplications(all: ApplicationItem[], query: ApplicationListQuery): Promise<PaginatedResponse<ApplicationView>> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const q = query.q?.trim().toLowerCase();
    const filtered = all.filter((app) => {
      if (query.status && app.status !== query.status) return false;
      if (query.department && (app.department ?? "").toLowerCase() !== query.department.toLowerCase()) return false;
      if (query.minCgpa !== undefined && (app.cgpa ?? -1) < query.minCgpa) return false;
      if (query.maxCgpa !== undefined && (app.cgpa ?? 999) > query.maxCgpa) return false;
      if (q && !`${app.studentName} ${app.studentEmail} ${app.driveTitle} ${app.companyName}`.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
    const page = paginate(filtered, limit, query.cursor);
    return { ...page, items: page.items.map((a) => this.toApplicationView(a)) };
  }

  private async authorizeApplicationAccess(actor: RequestUser, app: ApplicationItem): Promise<void> {
    if (actor.role === UserRole.TPO) return;
    if (actor.role === UserRole.STUDENT) {
      if (app.studentId !== actor.userId) throw forbidden();
      return;
    }
    if (actor.role === UserRole.RECRUITER) {
      await this.requireAssignedRecruiter(actor, app.driveId);
      return;
    }
    throw forbidden();
  }

  private async authorizeApplicationManagement(actor: RequestUser, app: ApplicationItem): Promise<void> {
    if (actor.role !== UserRole.TPO && actor.role !== UserRole.RECRUITER) throw forbidden();
    if (actor.role === UserRole.RECRUITER) await this.requireAssignedRecruiter(actor, app.driveId);
  }

  private async authorizeOfferAccess(actor: RequestUser, offer: OfferItem): Promise<void> {
    if (actor.role === UserRole.TPO) return;
    if (actor.role === UserRole.STUDENT) {
      if (offer.studentId !== actor.userId) throw forbidden();
      return;
    }
    if (actor.role === UserRole.RECRUITER) {
      await this.requireAssignedRecruiter(actor, offer.driveId);
      return;
    }
    throw forbidden();
  }

  private async authorizeOfferManagement(actor: RequestUser, offer: OfferItem): Promise<void> {
    if (actor.role !== UserRole.TPO && actor.role !== UserRole.RECRUITER) throw forbidden();
    if (actor.role === UserRole.RECRUITER) await this.requireAssignedRecruiter(actor, offer.driveId);
  }

  private async requireAssignedRecruiter(actor: RequestUser, driveId: string): Promise<void> {
    const recruiter = await this.findRecruiterByEmail(actor.email);
    if (!recruiter) throw forbidden("Recruiter is not assigned to this drive");
    const assignment = await this.deps.store.get<AssignmentItem>(
      recruiterAssignmentKey(driveId, recruiter.recruiterId).PK,
      recruiterAssignmentKey(driveId, recruiter.recruiterId).SK,
    );
    if (!assignment || !assignment.active) throw forbidden("Recruiter is not assigned to this drive");
  }

  private requireRole(actor: RequestUser, role: UserRole): void {
    if (actor.role !== role) throw forbidden();
  }

  private requireAnyRole(actor: RequestUser): void {
    if (!actor.userId) throw forbidden();
  }

  private validateEligibility(input: unknown): EligibilityCriteria {
    if (input === undefined || input === null) return {};
    const body = asObject(input);
    const minCgpa = optionalNumber(body.minCgpa, "eligibility.minCgpa", 0, 10);
    const allowedDepartments = optionalStringArray(body.allowedDepartments, "eligibility.allowedDepartments", 50, 100);
    const allowedGraduationYearsRaw = body.allowedGraduationYears;
    let allowedGraduationYears: number[] | undefined;
    if (allowedGraduationYearsRaw !== undefined) {
      if (!Array.isArray(allowedGraduationYearsRaw) || allowedGraduationYearsRaw.length > 20) {
        throw badRequest("eligibility.allowedGraduationYears must be an array of up to 20 years");
      }
      allowedGraduationYears = allowedGraduationYearsRaw.map((y) => {
        const n = Number(y);
        if (!Number.isInteger(n) || n < 1990 || n > 2100) throw badRequest("eligibility.allowedGraduationYears contains an invalid year");
        return n;
      });
    }
    return {
      minCgpa,
      allowedDepartments,
      allowedGraduationYears,
      requiredSkills: optionalStringArray(body.requiredSkills, "eligibility.requiredSkills", 30, 50),
      requireResume: optionalBoolean(body.requireResume, "eligibility.requireResume") ?? false,
      notes: optionalString(body.notes, "eligibility.notes", 1000),
    };
  }

  private toCompanyView(item: CompanyItem): CompanyView {
    return {
      companyId: item.companyId,
      name: item.name,
      website: item.website,
      industry: item.industry,
      location: item.location,
      active: item.active,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  private toRecruiterSummary(item: RecruiterItem, companyName?: string): RecruiterSummary {
    return {
      recruiterId: item.recruiterId,
      email: item.email,
      fullName: item.fullName,
      companyId: item.companyId,
      companyName,
      designation: item.designation,
      active: item.active,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  private toDriveView(item: DriveItem): DriveView {
    return {
      driveId: item.driveId,
      companyId: item.companyId,
      companyName: item.companyName,
      title: item.title,
      description: item.description,
      jobLocation: item.jobLocation,
      employmentType: item.employmentType,
      status: item.status,
      applicationDeadline: item.applicationDeadline,
      driveDate: item.driveDate,
      eligibility: item.eligibility,
      createdByUserId: item.createdByUserId,
      publishedAt: item.publishedAt,
      closedAt: item.closedAt,
      assignedRecruiterIds: [],
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  private toApplicationView(item: ApplicationItem, timeline?: StatusHistoryEntry[]): ApplicationView {
    return {
      applicationId: item.applicationId,
      driveId: item.driveId,
      studentId: item.studentId,
      studentName: item.studentName,
      studentEmail: item.studentEmail,
      department: item.department,
      graduationYear: item.graduationYear,
      cgpa: item.cgpa,
      skills: item.skills,
      companyId: item.companyId,
      companyName: item.companyName,
      driveTitle: item.driveTitle,
      status: item.status,
      resumeFileId: item.resumeFileId,
      coverNote: item.coverNote,
      appliedAt: item.appliedAt,
      statusUpdatedAt: item.statusUpdatedAt,
      statusUpdatedByUserId: item.statusUpdatedByUserId,
      allowedNextStatuses: [...getAllowedApplicationTransitions(item.status)],
      timeline,
    };
  }

  private toInterviewView(item: InterviewItem): InterviewView {
    return {
      roundId: item.roundId,
      applicationId: item.applicationId,
      driveId: item.driveId,
      studentId: item.studentId,
      studentName: item.studentName,
      driveTitle: item.driveTitle,
      roundNumber: item.roundNumber,
      roundType: item.roundType,
      status: item.status,
      scheduledAt: item.scheduledAt,
      scheduledEndAt: item.scheduledEndAt,
      location: item.location,
      meetingLink: item.meetingLink,
      instructions: item.instructions,
      rating: item.rating,
      feedbackNotes: item.feedbackNotes,
      createdByUserId: item.createdByUserId,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  private toOfferView(item: OfferItem): OfferView {
    return {
      offerId: item.offerId,
      applicationId: item.applicationId,
      driveId: item.driveId,
      studentId: item.studentId,
      studentName: item.studentName,
      companyId: item.companyId,
      companyName: item.companyName,
      driveTitle: item.driveTitle,
      status: item.status,
      title: item.title,
      ctc: item.ctc,
      currency: item.currency,
      issuedAt: item.issuedAt,
      issuedByUserId: item.issuedByUserId,
      offerFileId: item.offerFileId,
      offerFileName: item.offerFileName,
      notes: item.notes,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  private async notify(userId: string, input: {
    type: string; title: string; message: string; entityType?: string; entityId?: string; metadata?: Record<string, unknown>;
  }): Promise<NotificationView> {
    const user = await this.deps.users.getById(userId);
    const recipient: NotificationRecipient = {
      userId,
      email: user?.email,
      name: user?.name,
    };
    return this.deps.notifications.notify(recipient, input);
  }

  private async notifyDriveRecruiters(driveId: string, input: {
    type: string; title: string; message: string; entityType?: string; entityId?: string;
  }): Promise<void> {
    const assignments = await queryAll<AssignmentItem>((opts) =>
      this.deps.store.query<AssignmentItem>(driveProfileKey(driveId).PK, "ASSIGNMENT#RECRUITER#", opts));
    const userIds = new Set(assignments.map((a) => a.linkedUserId).filter((id): id is string => Boolean(id)));
    await Promise.all(Array.from(userIds).map((userId) => this.notify(userId, input).catch(() => undefined)));
  }

  private async getIdempotency(actorId: string, operation: string, key: string): Promise<IdempotencyItem | null> {
    const k = idempotencyRecordKey(actorId, operation, key);
    return this.deps.store.get<IdempotencyItem>(k.PK, k.SK);
  }

  private async putIdempotency(
    actorId: string,
    operation: string,
    key: string,
    status: IdempotencyItem["status"],
    responseBody?: unknown,
  ): Promise<void> {
    const k = idempotencyRecordKey(actorId, operation, key);
    const now = nowIso();
    await this.deps.store.put({
      ...k,
      entityType: "IDEMPOTENCY",
      actorId,
      operation,
      idempotencyKey: key,
      status,
      responseBody,
      createdAt: now,
      updatedAt: now,
      ttl: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60,
    });
  }

  /** Exposed for tests/other services that need the same eligibility rules. */
  evaluateDriveEligibility(
    drive: { status: string; applicationDeadline: string; eligibility: EligibilityCriteria },
    profile: { fullName?: string; department?: string; graduationYear?: number | null; cgpa?: number | null; skills?: string[]; resumeFileId?: string } | null,
  ): EligibilityReason[] {
    return this.evaluateEligibility(drive as DriveItem, profile as Awaited<ReturnType<StudentProfileRepository["get"]>>);
  }
}
