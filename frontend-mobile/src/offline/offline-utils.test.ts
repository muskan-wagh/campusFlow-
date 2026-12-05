import test from "node:test";
import assert from "node:assert/strict";
import type { DriveView, StudentProfile } from "../api.ts";
import {
  classifyApplyError,
  classifyApplyResponse,
  createIdempotencyKey,
  deadlineLabel,
  deriveApplicationTimeline,
  evaluateCachedApplyEligibility,
  filterCachedDrives,
  formatLastSynced,
  isIdempotencyKey,
  pendingApplicationViews,
  pendingOperationToApplicationView,
  summarizePendingOperations,
  type PendingApplicationRecord,
} from "./offline-utils.ts";

const NOW = Date.parse("2026-04-10T12:00:00.000Z");

function drive(overrides: Partial<DriveView> = {}): DriveView {
  return {
    driveId: "drive-1",
    companyId: "company-1",
    companyName: "Acme Corp",
    title: "Software Engineer",
    description: "Build products",
    jobLocation: "Bengaluru",
    employmentType: "FULL_TIME",
    status: "PUBLISHED",
    applicationDeadline: "2026-05-01T12:00:00.000Z",
    eligibility: { minCgpa: 7, requireResume: true, allowedDepartments: ["CSE", "IT"], requiredSkills: ["React"] },
    createdByUserId: "tpo-1",
    assignedRecruiterIds: [],
    createdAt: "2026-04-01T12:00:00.000Z",
    updatedAt: "2026-04-01T12:00:00.000Z",
    ...overrides,
  };
}

function profile(overrides: Partial<StudentProfile> = {}): StudentProfile {
  return {
    userId: "student-1",
    fullName: "Asha Rao",
    phone: "9999999999",
    email: "asha@college.edu",
    department: "CSE",
    graduationYear: 2026,
    cgpa: 8.2,
    skills: ["React", "TypeScript"],
    resumeFileId: "file-1",
    completionPercentage: 100,
    updatedAt: "2026-04-01T12:00:00.000Z",
    ...overrides,
  };
}

function pending(overrides: Partial<PendingApplicationRecord> = {}): PendingApplicationRecord {
  return {
    id: "op-1",
    userId: "student-1",
    type: "APPLY_TO_DRIVE",
    driveId: "drive-1",
    payload: { driveTitle: "Software Engineer", companyName: "Acme Corp", coverNote: "Hi" },
    idempotencyKey: "9f1f7a6e-4a7d-4d7b-9a7c-1f2e3d4c5b6a",
    status: "PENDING",
    attempts: 0,
    retryable: true,
    createdAt: "2026-04-10T11:00:00.000Z",
    updatedAt: "2026-04-10T11:00:00.000Z",
    ...overrides,
  };
}

test("createIdempotencyKey returns unique UUID v4 keys", () => {
  const first = createIdempotencyKey();
  const second = createIdempotencyKey();
  assert.match(first, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.notEqual(first, second);
  assert.equal(isIdempotencyKey(first), true);
  assert.equal(isIdempotencyKey("not-a-uuid"), false);
});

test("cached eligibility accepts a complete eligible profile", () => {
  const result = evaluateCachedApplyEligibility({ drive: drive(), profile: profile(), now: NOW });
  assert.equal(result.ok, true);
  assert.deepEqual(result.reasons, []);
});

test("cached eligibility explains profile, deadline, resume, cgpa, department and skill failures", () => {
  const result = evaluateCachedApplyEligibility({
    drive: drive({
      applicationDeadline: "2026-04-01T12:00:00.000Z",
      eligibility: { minCgpa: 9, requireResume: true, allowedDepartments: ["ECE"], requiredSkills: ["Go", "React"] },
    }),
    profile: profile({ cgpa: 7.5, resumeFileId: undefined, department: "CSE" }),
    now: NOW,
  });
  const codes = result.reasons.map((reason) => reason.code);
  assert.equal(result.ok, false);
  assert.ok(codes.includes("DEADLINE_PASSED"));
  assert.ok(codes.includes("RESUME_REQUIRED"));
  assert.ok(codes.includes("CGPA_BELOW_MIN"));
  assert.ok(codes.includes("DEPARTMENT_NOT_ALLOWED"));
  assert.ok(codes.includes("REQUIRED_SKILLS_MISSING"));
});

test("cached eligibility blocks when profile is not cached or already applied", () => {
  const noProfile = evaluateCachedApplyEligibility({ drive: drive(), profile: null, now: NOW });
  assert.equal(noProfile.ok, false);
  assert.equal(noProfile.reasons[0]?.code, "PROFILE_CACHE_MISSING");

  const applied = evaluateCachedApplyEligibility({ drive: drive({ hasApplied: true }), profile: profile(), now: NOW });
  assert.equal(applied.ok, false);
  assert.ok(applied.reasons.some((reason) => reason.code === "ALREADY_APPLIED"));
});

test("filterCachedDrives searches text and respects eligible/applied filters", () => {
  const drives = [
    drive({ driveId: "a", title: "Frontend Engineer", isEligible: true, hasApplied: false }),
    drive({ driveId: "b", companyName: "Beta Ltd", title: "Data Analyst", isEligible: false, hasApplied: true }),
    drive({ driveId: "c", companyName: "Gamma", title: "Backend Engineer", isEligible: true, hasApplied: true }),
  ];
  assert.deepEqual(filterCachedDrives(drives, { q: "  engineer " }).map((item) => item.driveId), ["a", "c"]);
  assert.deepEqual(filterCachedDrives(drives, { q: "beta" }).map((item) => item.driveId), ["b"]);
  assert.deepEqual(filterCachedDrives(drives, { eligibleOnly: true }).map((item) => item.driveId), ["a", "c"]);
  assert.deepEqual(filterCachedDrives(drives, { appliedOnly: true }).map((item) => item.driveId), ["b", "c"]);
});

test("apply responses and errors classify success, duplicates, already-applied and retries", () => {
  assert.deepEqual(classifyApplyResponse(201), { kind: "synced", resolution: "CREATED", message: "Application submitted." });
  assert.equal(classifyApplyResponse(200).kind, "synced");
  assert.equal(classifyApplyResponse(200).kind === "synced" ? classifyApplyResponse(200).resolution : "", "DUPLICATE");

  assert.equal(classifyApplyError({ status: 409, message: "You have already applied to this drive" }).kind, "already-applied");
  assert.equal(classifyApplyError({ status: 409, message: "An identical request is already in progress" }).kind, "retry");
  assert.deepEqual(classifyApplyError({ status: 422, code: "NOT_ELIGIBLE", message: "Not eligible" }), {
    kind: "failed",
    message: "Not eligible",
    retryable: false,
  });
  assert.equal(classifyApplyError({ status: 503, message: "Service unavailable" }).kind, "retry");
  assert.equal(classifyApplyError({ message: "Network request failed" }).kind, "retry");
  assert.equal(classifyApplyError({ status: 403, message: "Forbidden" }).kind, "failed");
});

test("pending operations map to PENDING_SYNC views without hiding failure details", () => {
  const view = pendingOperationToApplicationView(pending({ status: "FAILED", attempts: 2, lastError: "Network request failed" }));
  assert.equal(view.status, "PENDING_SYNC");
  assert.equal(view.queueStatus, "FAILED");
  assert.equal(view.attempts, 2);
  assert.match(view.lastError ?? "", /Network/);
  assert.match(view.applicationId, /^pending:/);

  const views = pendingApplicationViews([
    pending({ id: "op-1" }),
    pending({ id: "op-2", status: "SYNCED" }),
    pending({ id: "op-3", status: "IN_SYNC" }),
  ]);
  assert.deepEqual(views.map((item) => item.queueStatus), ["PENDING", "IN_SYNC"]);
});

test("queue summary counts active, failed and retryable operations", () => {
  const summary = summarizePendingOperations([
    pending({ id: "1", status: "PENDING" }),
    pending({ id: "2", status: "IN_SYNC" }),
    pending({ id: "3", status: "FAILED", retryable: true }),
    pending({ id: "4", status: "FAILED", retryable: false }),
    pending({ id: "5", status: "SYNCED" }),
  ]);
  assert.deepEqual(summary, { pending: 1, syncing: 1, failed: 2, retryableFailed: 1, synced: 1, active: 4 });
});

test("deriveApplicationTimeline prefers server history and de-duplicates it", () => {
  const timeline = deriveApplicationTimeline({
    status: "SHORTLISTED",
    appliedAt: "2026-04-01T10:00:00.000Z",
    statusUpdatedAt: "2026-04-02T10:00:00.000Z",
    timeline: [
      { status: "SHORTLISTED", at: "2026-04-02T10:00:00.000Z", byUserId: "r1" },
      { status: "APPLIED", at: "2026-04-01T10:00:00.000Z", byUserId: "s1" },
      { status: "APPLIED", at: "2026-04-01T10:00:00.000Z", byUserId: "s1" },
    ],
  });
  assert.deepEqual(timeline.map((entry) => entry.status), ["APPLIED", "SHORTLISTED"]);
});

test("deriveApplicationTimeline synthesizes a timeline for list-only data", () => {
  assert.deepEqual(
    deriveApplicationTimeline({
      status: "APPLIED",
      appliedAt: "2026-04-01T10:00:00.000Z",
      statusUpdatedAt: "2026-04-01T10:00:00.000Z",
    }).map((entry) => entry.status),
    ["APPLIED"],
  );
  assert.deepEqual(
    deriveApplicationTimeline({
      status: "SELECTED",
      appliedAt: "2026-04-01T10:00:00.000Z",
      statusUpdatedAt: "2026-04-03T10:00:00.000Z",
    }).map((entry) => entry.status),
    ["APPLIED", "SELECTED"],
  );
});

test("formatLastSynced and deadlineLabel produce stable human labels", () => {
  assert.equal(formatLastSynced(null, NOW), "Never synced");
  assert.equal(formatLastSynced("2026-04-10T11:59:40.000Z", NOW), "Synced just now");
  assert.equal(formatLastSynced("2026-04-10T11:55:00.000Z", NOW), "Synced 5 min ago");
  assert.equal(deadlineLabel("2026-04-09T12:00:00.000Z", NOW), "Deadline passed");
  assert.equal(deadlineLabel("2026-04-11T06:00:00.000Z", NOW), "Closes within 24 hours");
  assert.equal(deadlineLabel("2026-04-11T13:00:00.000Z", NOW), "Closes in 2 days");
  assert.equal(deadlineLabel("2026-04-20T12:00:00.000Z", NOW), "Closes in 10 days");
});
