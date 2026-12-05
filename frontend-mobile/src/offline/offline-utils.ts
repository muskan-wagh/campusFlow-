import type {
  ApplicationStatus,
  DriveStatus,
  DriveView,
  EligibilityReason,
  StatusHistoryEntry,
  StudentProfile,
} from "../api";

// ---------------------------------------------------------------------------
// Pending application queue types
// ---------------------------------------------------------------------------

export type PendingOperationType = "APPLY_TO_DRIVE";
export type PendingOperationStatus = "PENDING" | "IN_SYNC" | "SYNCED" | "FAILED";
export type PendingOperationResolution = "CREATED" | "DUPLICATE" | "ALREADY_APPLIED";

export type PendingApplicationPayload = {
  coverNote?: string;
  driveTitle: string;
  companyName: string;
};

export type PendingApplicationRecord = {
  id: string;
  userId: string;
  type: PendingOperationType;
  driveId: string;
  payload: PendingApplicationPayload;
  idempotencyKey: string;
  status: PendingOperationStatus;
  attempts: number;
  lastError?: string;
  retryable: boolean;
  resolution?: PendingOperationResolution;
  createdAt: string;
  updatedAt: string;
};

export type PendingApplicationView = {
  key: string;
  operationId: string;
  applicationId: string;
  driveId: string;
  companyName: string;
  driveTitle: string;
  status: "PENDING_SYNC";
  queueStatus: PendingOperationStatus;
  appliedAt: string;
  idempotencyKey: string;
  attempts: number;
  lastError?: string;
  retryable: boolean;
  coverNote?: string;
};

export type QueueSummary = {
  pending: number;
  syncing: number;
  failed: number;
  retryableFailed: number;
  synced: number;
  active: number;
};

// ---------------------------------------------------------------------------
// Idempotency keys
// ---------------------------------------------------------------------------

export const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Generates a UUID v4 idempotency key. React Native does not always expose
 * crypto.randomUUID, so a Math.random fallback keeps this usable in Expo Go.
 */
export function createIdempotencyKey(): string {
  const cryptoApi = (globalThis as typeof globalThis & { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof cryptoApi?.randomUUID === "function") {
    try {
      return cryptoApi.randomUUID();
    } catch {
      // Fall through to the Math.random implementation.
    }
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function isIdempotencyKey(value: string): boolean {
  return UUID_V4_PATTERN.test(value);
}

// ---------------------------------------------------------------------------
// Best-effort offline eligibility
// ---------------------------------------------------------------------------

export type CachedApplyValidation = {
  ok: boolean;
  reasons: EligibilityReason[];
};

function pushReason(reasons: EligibilityReason[], code: string, message: string): void {
  if (!reasons.some((reason) => reason.code === code && reason.message === message)) {
    reasons.push({ code, message });
  }
}

/**
 * Validates an application using only cached data. This is deliberately
 * best-effort: the backend remains authoritative when the queued operation
 * syncs, and may still reject the application.
 */
export function evaluateCachedApplyEligibility(input: {
  drive: DriveView;
  profile: StudentProfile | null;
  now?: number;
}): CachedApplyValidation {
  const now = input.now ?? Date.now();
  const { drive, profile } = input;
  const reasons: EligibilityReason[] = [];

  // Keep any server-provided reasons from the last online eligibility check.
  for (const reason of drive.eligibilityReasons ?? []) {
    pushReason(reasons, reason.code, reason.message);
  }

  if (drive.status !== "PUBLISHED") {
    pushReason(reasons, "DRIVE_NOT_PUBLISHED", "This drive is not currently accepting applications.");
  }
  if (Number.isFinite(Date.parse(drive.applicationDeadline)) && Date.parse(drive.applicationDeadline) <= now) {
    pushReason(reasons, "DEADLINE_PASSED", "The application deadline has passed.");
  }
  if (drive.hasApplied) {
    pushReason(reasons, "ALREADY_APPLIED", "You have already applied to this drive.");
  }

  if (!profile) {
    pushReason(reasons, "PROFILE_CACHE_MISSING", "Profile is not cached. Connect once to refresh your profile before applying offline.");
    return { ok: false, reasons };
  }

  if (!profile.fullName?.trim()) pushReason(reasons, "PROFILE_INCOMPLETE", "Add your full name to your profile.");
  if (!profile.department?.trim()) pushReason(reasons, "PROFILE_INCOMPLETE", "Add your department to your profile.");
  if (profile.graduationYear == null) pushReason(reasons, "PROFILE_INCOMPLETE", "Add your graduation year to your profile.");
  if (profile.cgpa == null) pushReason(reasons, "PROFILE_INCOMPLETE", "Add your CGPA to your profile.");

  const criteria = drive.eligibility ?? {};
  if (criteria.requireResume && !profile.resumeFileId) {
    pushReason(reasons, "RESUME_REQUIRED", "Upload a resume before applying to this drive.");
  }
  if (criteria.minCgpa !== undefined && profile.cgpa != null && profile.cgpa < criteria.minCgpa) {
    pushReason(reasons, "CGPA_BELOW_MIN", `Minimum CGPA is ${criteria.minCgpa}; your CGPA is ${profile.cgpa}.`);
  }
  if (criteria.allowedDepartments?.length && profile.department) {
    const allowed = criteria.allowedDepartments.map((department) => department.toLowerCase());
    if (!allowed.includes(profile.department.toLowerCase())) {
      pushReason(reasons, "DEPARTMENT_NOT_ALLOWED", `This drive is open to: ${criteria.allowedDepartments.join(", ")}.`);
    }
  }
  if (criteria.allowedGraduationYears?.length && profile.graduationYear != null) {
    if (!criteria.allowedGraduationYears.includes(profile.graduationYear)) {
      pushReason(reasons, "GRADUATION_YEAR_NOT_ALLOWED", `Graduation year must be one of: ${criteria.allowedGraduationYears.join(", ")}.`);
    }
  }
  if (criteria.requiredSkills?.length) {
    const studentSkills = new Set((profile.skills ?? []).map((skill) => skill.toLowerCase()));
    const missing = criteria.requiredSkills.filter((skill) => !studentSkills.has(skill.toLowerCase()));
    if (missing.length > 0) {
      pushReason(reasons, "REQUIRED_SKILLS_MISSING", `Missing required skills: ${missing.join(", ")}.`);
    }
  }

  return { ok: reasons.length === 0, reasons };
}

// ---------------------------------------------------------------------------
// Cached drive filtering (offline search/filter)
// ---------------------------------------------------------------------------

export type CachedDriveFilters = {
  q?: string;
  eligibleOnly?: boolean;
  appliedOnly?: boolean;
  status?: DriveStatus;
};

export function filterCachedDrives(drives: DriveView[], filters: CachedDriveFilters): DriveView[] {
  const q = filters.q?.trim().toLowerCase();
  return drives.filter((drive) => {
    if (filters.status && drive.status !== filters.status) return false;
    if (filters.eligibleOnly && drive.isEligible !== true) return false;
    if (filters.appliedOnly && !drive.hasApplied) return false;
    if (!q) return true;
    const haystack = [drive.title, drive.companyName, drive.description, drive.jobLocation, drive.employmentType]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

// ---------------------------------------------------------------------------
// Sync outcome classification
// ---------------------------------------------------------------------------

export type ApplySyncOutcome =
  | { kind: "synced"; resolution: "CREATED" | "DUPLICATE"; message: string }
  | { kind: "already-applied"; message: string }
  | { kind: "retry"; message: string; retryable: true }
  | { kind: "failed"; message: string; retryable: false };

export function classifyApplyResponse(status: number): ApplySyncOutcome {
  if (status === 200) return { kind: "synced", resolution: "DUPLICATE", message: "Application already submitted (idempotent replay)." };
  return { kind: "synced", resolution: "CREATED", message: "Application submitted." };
}

export function classifyApplyError(error: { status?: number; code?: string; message?: string }): ApplySyncOutcome {
  const status = error.status;
  const code = error.code ?? "";
  const message = error.message?.trim() || "Application sync failed.";

  if (status === 409) {
    if (/already applied|already exists/i.test(message)) {
      return { kind: "already-applied", message: "You had already applied to this drive." };
    }
    if (/in progress/i.test(message) || code === "IDEMPOTENCY_IN_PROGRESS") {
      return { kind: "retry", message: "An identical request is already in progress. It will retry shortly.", retryable: true };
    }
    return { kind: "failed", message, retryable: false };
  }

  if (status === 422 || code === "NOT_ELIGIBLE") {
    return { kind: "failed", message, retryable: false };
  }
  if (status === 400 || status === 403 || status === 404) {
    return { kind: "failed", message, retryable: false };
  }
  if (status === 401) {
    return { kind: "failed", message: "Your session expired. Sign in again to sync this application.", retryable: false };
  }
  // Network failures, timeouts, rate limits and server errors are retryable.
  return { kind: "retry", message, retryable: true };
}

// ---------------------------------------------------------------------------
// Queue -> view mapping
// ---------------------------------------------------------------------------

export function pendingOperationToApplicationView(operation: PendingApplicationRecord): PendingApplicationView {
  return {
    key: `pending-${operation.id}`,
    operationId: operation.id,
    applicationId: `pending:${operation.id}`,
    driveId: operation.driveId,
    companyName: operation.payload.companyName,
    driveTitle: operation.payload.driveTitle,
    status: "PENDING_SYNC",
    queueStatus: operation.status,
    appliedAt: operation.createdAt,
    idempotencyKey: operation.idempotencyKey,
    attempts: operation.attempts,
    lastError: operation.lastError,
    retryable: operation.retryable,
    coverNote: operation.payload.coverNote,
  };
}

export function pendingApplicationViews(operations: PendingApplicationRecord[]): PendingApplicationView[] {
  return operations
    .filter((operation) => operation.status !== "SYNCED")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(pendingOperationToApplicationView);
}

export function summarizePendingOperations(operations: PendingApplicationRecord[]): QueueSummary {
  const summary: QueueSummary = { pending: 0, syncing: 0, failed: 0, retryableFailed: 0, synced: 0, active: 0 };
  for (const operation of operations) {
    if (operation.status === "PENDING") summary.pending += 1;
    else if (operation.status === "IN_SYNC") summary.syncing += 1;
    else if (operation.status === "FAILED") {
      summary.failed += 1;
      if (operation.retryable) summary.retryableFailed += 1;
    } else if (operation.status === "SYNCED") summary.synced += 1;
  }
  summary.active = summary.pending + summary.syncing + summary.failed;
  return summary;
}

export function queueStatusLabel(status: PendingOperationStatus): string {
  switch (status) {
    case "PENDING": return "Pending sync";
    case "IN_SYNC": return "Syncing...";
    case "SYNCED": return "Synced";
    case "FAILED": return "Sync failed";
    default: return status;
  }
}

// ---------------------------------------------------------------------------
// Application timeline
// ---------------------------------------------------------------------------

export function deriveApplicationTimeline(input: {
  status: ApplicationStatus;
  appliedAt: string;
  statusUpdatedAt: string;
  timeline?: StatusHistoryEntry[];
}): StatusHistoryEntry[] {
  if (input.timeline && input.timeline.length > 0) {
    const seen = new Set<string>();
    return [...input.timeline]
      .sort((a, b) => a.at.localeCompare(b.at))
      .filter((entry) => {
        const key = `${entry.status}@${entry.at}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }

  const entries: StatusHistoryEntry[] = [
    { status: "APPLIED", at: input.appliedAt, byUserId: "" },
  ];
  if (input.status !== "APPLIED" || input.statusUpdatedAt !== input.appliedAt) {
    entries.push({ status: input.status, at: input.statusUpdatedAt, byUserId: "" });
  }
  return entries;
}

export function humanizeStatus(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .map((part) => (part.length > 0 ? part[0].toUpperCase() + part.slice(1) : part))
    .join(" ");
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

export function formatLastSynced(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return "Never synced";
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return "Never synced";
  const diffSeconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSeconds < 45) return "Synced just now";
  if (diffSeconds < 90) return "Synced 1 min ago";
  if (diffSeconds < 3600) return `Synced ${Math.floor(diffSeconds / 60)} min ago`;
  if (diffSeconds < 7200) return "Synced 1 hour ago";
  if (diffSeconds < 86_400) return `Synced ${Math.floor(diffSeconds / 3600)} hours ago`;
  return `Synced ${new Date(timestamp).toLocaleDateString()}`;
}

export function deadlineLabel(iso: string, now: number = Date.now()): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return "Deadline unavailable";
  const diffMs = timestamp - now;
  if (diffMs <= 0) return "Deadline passed";
  const days = Math.ceil(diffMs / 86_400_000);
  if (days <= 1) return "Closes within 24 hours";
  return `Closes in ${days} days`;
}
