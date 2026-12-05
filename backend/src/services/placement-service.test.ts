import { describe, expect, it } from "vitest";
import {
  ApplicationStatus,
  UserRole,
  applicationByStatusGsi2,
  applicationByStudentGsi1,
  applicationKey,
} from "@campusflow/contracts";
import type { RequestUser } from "../auth/context";
import { AppError } from "../lib/errors";
import { createTestCore, type TestCore } from "../test-support/core";
import type { FakeS3PresignService } from "./s3-presign";
import { UserService } from "./user-service";

const DAY = 86_400_000;
function future(days: number): string {
  return new Date(Date.now() + days * DAY).toISOString();
}

async function expectAppError(promise: Promise<unknown>, code: string): Promise<AppError> {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(AppError);
    const appError = err as AppError;
    expect(appError.code).toBe(code);
    return appError;
  }
  throw new Error(`Expected AppError ${code} but the promise resolved`);
}

async function provision(core: TestCore, role: UserRole, email: string): Promise<RequestUser> {
  const identity = await core.verifier.verifyAuthorizationHeader(`Bearer local:${role}:${email}`);
  return (await new UserService(core.services.users).authenticateAndProvision(identity)).user;
}

interface Harness {
  core: TestCore;
  tpo: RequestUser;
  student: RequestUser;
  otherStudent: RequestUser;
  recruiter: RequestUser;
  companyId: string;
  recruiterId: string;
  driveId: string;
  applicationId: string;
}

async function setup(): Promise<Harness> {
  const core = await createTestCore({ configuredPayments: true });
  const placement = core.services.placement;
  const tpo = await core.user(UserRole.TPO);
  const student = await core.user(UserRole.STUDENT);
  const otherStudent = await provision(core, UserRole.STUDENT, "student2@campusflow.local");
  const recruiter = await core.user(UserRole.RECRUITER);

  await core.services.profiles.put(student.userId, student.email, student.cognitoSub, {
    fullName: "Sam Student",
    phone: "+919999999999",
    department: "CSE",
    graduationYear: 2027,
    cgpa: 8.2,
    skills: ["TypeScript", "Node"],
  });
  await core.services.profiles.put(otherStudent.userId, otherStudent.email, otherStudent.cognitoSub, {
    fullName: "Ola Other",
    phone: "+918888888888",
    department: "ECE",
    graduationYear: 2027,
    cgpa: 7.1,
    skills: ["Java"],
  });

  const company = await placement.createCompany(tpo, { name: "Acme Corp", industry: "Software", location: "Bengaluru" }, "req-1");
  const recruiterSummary = await placement.createRecruiter(
    tpo,
    { email: recruiter.email, fullName: "Rita Recruiter", companyId: company.companyId },
    "req-2",
  );
  await placement.linkRecruiterUser(recruiter);
  const drive = await placement.createDrive(
    tpo,
    {
      companyId: company.companyId,
      title: "SDE Intern",
      jobLocation: "Bengaluru",
      employmentType: "Internship",
      applicationDeadline: future(30),
      eligibility: { minCgpa: 7, allowedDepartments: ["CSE"] },
    },
    "req-3",
  );
  await placement.assignRecruiter(tpo, drive.driveId, { recruiterId: recruiterSummary.recruiterId }, "req-4");
  await placement.publishDrive(tpo, drive.driveId, "req-5");
  const application = await placement.applyToDrive(student, drive.driveId, { coverNote: "Hire me" }, "idem-key-0001", "req-6");

  return {
    core,
    tpo,
    student,
    otherStudent,
    recruiter,
    companyId: company.companyId,
    recruiterId: recruiterSummary.recruiterId,
    driveId: drive.driveId,
    applicationId: application.applicationId,
  };
}

describe("placement service", () => {
  describe("companies", () => {
    it("creates, lists, searches and updates companies with TPO-only writes", async () => {
      const { core, tpo, student } = await setup();
      const placement = core.services.placement;
      const created = await placement.createCompany(tpo, { name: "Globex", industry: "Finance", location: "Mumbai" }, "req-c1");
      expect(created.name).toBe("Globex");
      expect(created.active).toBe(true);

      const list = await placement.listCompanies(tpo, { q: "glob" });
      expect(list.items.map((c) => c.companyId)).toEqual([created.companyId]);

      const updated = await placement.updateCompany(tpo, created.companyId, { location: "Pune", active: false }, "req-c2");
      expect(updated.location).toBe("Pune");
      expect(updated.active).toBe(false);

      await expectAppError(placement.createCompany(student, { name: "Nope" }, "req-c3"), "FORBIDDEN");
      await expectAppError(placement.updateCompany(student, created.companyId, { name: "Hijack" }, "req-c4"), "FORBIDDEN");
      await expectAppError(placement.createCompany(tpo, { name: "   " }, "req-c5"), "VALIDATION_ERROR");
    });

    it("rejects duplicate company names case-insensitively", async () => {
      const { core, tpo } = await setup();
      const placement = core.services.placement;
      await placement.createCompany(tpo, { name: "Initech" }, "req-d1");
      const conflict = await expectAppError(placement.createCompany(tpo, { name: "  initech " }, "req-d2"), "CONFLICT");
      expect(conflict.statusCode).toBe(409);
    });
  });

  describe("recruiters", () => {
    it("manages recruiter profiles, enforces company references and exposes my-profile", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      await expectAppError(
        placement.createRecruiter(h.tpo, { email: "new@corp.test", fullName: "New Recruiter", companyId: "missing" }, "req-r1"),
        "VALIDATION_ERROR",
      );
      await expectAppError(
        placement.createRecruiter(h.tpo, { email: h.recruiter.email, fullName: "Dup", companyId: h.companyId }, "req-r2"),
        "CONFLICT",
      );
      await expectAppError(
        placement.createRecruiter(h.student, { email: "x@corp.test", fullName: "X", companyId: h.companyId }, "req-r3"),
        "FORBIDDEN",
      );

      const profile = await placement.getMyRecruiterProfile(h.recruiter);
      expect(profile?.recruiterId).toBe(h.recruiterId);
      expect(profile?.companyName).toBe("Acme Corp");

      const list = await placement.listRecruiters(h.tpo, { q: "rita" });
      expect(list.items).toHaveLength(1);

      const updated = await placement.updateRecruiter(h.tpo, h.recruiterId, { designation: "Tech Lead" }, "req-r4");
      expect(updated.designation).toBe("Tech Lead");
    });
  });

  describe("drives", () => {
    it("validates drive creation input", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      await expectAppError(
        placement.createDrive(h.tpo, { companyId: "missing", title: "X", applicationDeadline: future(5) }, "req-v1"),
        "VALIDATION_ERROR",
      );
      await expectAppError(
        placement.createDrive(h.tpo, { companyId: h.companyId, title: "X", applicationDeadline: new Date(Date.now() - DAY).toISOString() }, "req-v2"),
        "VALIDATION_ERROR",
      );
      await expectAppError(
        placement.createDrive(
          h.tpo,
          { companyId: h.companyId, title: "X", applicationDeadline: future(5), eligibility: { minCgpa: 12 } },
          "req-v3",
        ),
        "VALIDATION_ERROR",
      );
    });

    it("enforces the drive lifecycle state machine", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      const draft = await placement.createDrive(
        h.tpo,
        { companyId: h.companyId, title: "Lifecycle", applicationDeadline: future(10) },
        "req-l1",
      );
      await expectAppError(placement.closeDrive(h.tpo, draft.driveId, "req-l2"), "CONFLICT");
      await placement.publishDrive(h.tpo, draft.driveId, "req-l3");
      await expectAppError(placement.publishDrive(h.tpo, draft.driveId, "req-l4"), "CONFLICT");
      const closed = await placement.closeDrive(h.tpo, draft.driveId, "req-l5");
      expect(closed.status).toBe("CLOSED");
      const republished = await placement.publishDrive(h.tpo, draft.driveId, "req-l6");
      expect(republished.status).toBe("PUBLISHED");
      const archived = await placement.archiveDrive(h.tpo, draft.driveId, "req-l7");
      expect(archived.status).toBe("ARCHIVED");
      await expectAppError(placement.updateDrive(h.tpo, draft.driveId, { title: "Changed" }, "req-l8"), "CONFLICT");
      await expectAppError(placement.publishDrive(h.student, draft.driveId, "req-l9"), "FORBIDDEN");
    });

    it("scopes drive visibility by role and supports search/filter/sort", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      const draft = await placement.createDrive(
        h.tpo,
        { companyId: h.companyId, title: "Data Analyst", jobLocation: "Remote", employmentType: "Full time", applicationDeadline: future(8), eligibility: { allowedDepartments: ["ECE"] } },
        "req-s1",
      );

      const studentDrives = await placement.listDrives(h.student, {}, {});
      expect(studentDrives.items.map((d) => d.driveId)).toEqual([h.driveId]);

      const tpoDrives = await placement.listDrives(h.tpo, {}, {});
      expect(tpoDrives.items.map((d) => d.driveId)).toContain(draft.driveId);

      const recruiterDrives = await placement.listDrives(h.recruiter, {}, {});
      expect(recruiterDrives.items.map((d) => d.driveId)).toEqual([h.driveId]);

      const bySearch = await placement.listDrives(h.student, { q: "acme" }, {});
      expect(bySearch.items).toHaveLength(1);
      const byLocation = await placement.listDrives(h.student, { location: "bengaluru" }, {});
      expect(byLocation.items).toHaveLength(1);
      const byBranch = await placement.listDrives(h.student, { branch: "ECE" }, {});
      expect(byBranch.items).toHaveLength(0);
      const eligibleOnly = await placement.listDrives(h.student, { eligibleOnly: true }, {});
      expect(eligibleOnly.items.map((d) => d.driveId)).toEqual([h.driveId]);

      await expectAppError(placement.getDrive(h.student, draft.driveId), "NOT_FOUND");
      await expectAppError(placement.getDrive(h.recruiter, draft.driveId), "FORBIDDEN");
      const asTpo = await placement.getDrive(h.tpo, draft.driveId);
      expect(asTpo.status).toBe("DRAFT");
    });

    it("paginates drive listings with a stable cursor", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      for (let i = 0; i < 24; i += 1) {
        await placement.createDrive(
          h.tpo,
          { companyId: h.companyId, title: `Bulk Drive ${String(i).padStart(2, "0")}`, applicationDeadline: future(12) },
          `req-p${i}`,
        );
      }
      const first = await placement.listDrives(h.tpo, {}, { limit: "10" });
      expect(first.items).toHaveLength(10);
      expect(first.nextCursor).toBeTruthy();
      const second = await placement.listDrives(h.tpo, {}, { limit: "10", cursor: first.nextCursor });
      expect(second.items).toHaveLength(10);
      const third = await placement.listDrives(h.tpo, {}, { limit: "10", cursor: second.nextCursor });
      expect(third.items).toHaveLength(5);
      expect(third.nextCursor).toBeUndefined();
      const ids = new Set([...first.items, ...second.items, ...third.items].map((d) => d.driveId));
      expect(ids.size).toBe(25);
    });
  });

  describe("eligibility and applications", () => {
    it("explains every eligibility failure reason", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      const strict = await placement.createDrive(
        h.tpo,
        {
          companyId: h.companyId,
          title: "Strict Role",
          applicationDeadline: future(10),
          eligibility: { minCgpa: 9, allowedDepartments: ["ECE"], allowedGraduationYears: [2028], requiredSkills: ["Rust"], requireResume: true },
        },
        "req-e1",
      );
      await placement.publishDrive(h.tpo, strict.driveId, "req-e2");
      const check = await placement.checkEligibility(h.student, strict.driveId);
      expect(check.eligible).toBe(false);
      const codes = check.reasons.map((r) => r.code);
      expect(codes).toEqual(expect.arrayContaining([
        "CGPA_BELOW_MIN",
        "DEPARTMENT_NOT_ALLOWED",
        "GRADUATION_YEAR_NOT_ALLOWED",
        "REQUIRED_SKILLS_MISSING",
        "RESUME_REQUIRED",
      ]));

      const noProfile = await placement.checkEligibility(h.otherStudent, h.driveId);
      expect(noProfile.eligible).toBe(false);
      expect(noProfile.reasons.map((r) => r.code)).toContain("DEPARTMENT_NOT_ALLOWED");
      await expectAppError(placement.checkEligibility(h.tpo, h.driveId), "FORBIDDEN");
    });

    it("applies idempotently, blocks duplicates and requires an idempotency key", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      const retry = await placement.applyToDrive(h.student, h.driveId, { coverNote: "Hire me" }, "idem-key-0001", "req-a1");
      expect(retry.applicationId).toBe(h.applicationId);
      await expectAppError(
        placement.applyToDrive(h.student, h.driveId, { coverNote: "again" }, "different-key-0002", "req-a2"),
        "CONFLICT",
      );
      await expectAppError(placement.applyToDrive(h.student, h.driveId, {}, "short", "req-a3"), "VALIDATION_ERROR");
      await expectAppError(placement.applyToDrive(h.otherStudent, h.driveId, {}, "idem-key-0003", "req-a4"), "NOT_ELIGIBLE");
      await expectAppError(placement.applyToDrive(h.tpo, h.driveId, {}, "idem-key-0004", "req-a5"), "FORBIDDEN");

      const drive = await placement.getDrive(h.student, h.driveId);
      expect(drive.hasApplied).toBe(true);
      expect(drive.applicationId).toBe(h.applicationId);
      expect(drive.applicationCount).toBe(1);
    });

    it("protects application reads by ownership and drive assignment", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      await expectAppError(placement.getApplication(h.otherStudent, h.applicationId), "FORBIDDEN");
      const own = await placement.getApplication(h.student, h.applicationId);
      expect(own.timeline?.[0].status).toBe(ApplicationStatus.APPLIED);
      const asTpo = await placement.getApplication(h.tpo, h.applicationId);
      expect(asTpo.applicationId).toBe(h.applicationId);

      const unassigned = await placement.createDrive(
        h.tpo,
        { companyId: h.companyId, title: "Unassigned", applicationDeadline: future(9) },
        "req-o1",
      );
      await placement.publishDrive(h.tpo, unassigned.driveId, "req-o2");
      const otherRecruiter = await provision(h.core, UserRole.RECRUITER, "recruiter2@campusflow.local");
      await expectAppError(placement.listDriveApplications(otherRecruiter, unassigned.driveId, {}), "FORBIDDEN");
      await expectAppError(placement.listDriveApplications(h.student, h.driveId, {}), "FORBIDDEN");

      const assigned = await placement.listDriveApplications(h.recruiter, h.driveId, { minCgpa: 8 });
      expect(assigned.items).toHaveLength(1);
      const filteredOut = await placement.listDriveApplications(h.recruiter, h.driveId, { department: "ECE" });
      expect(filteredOut.items).toHaveLength(0);
    });

    it("filters and paginates a student's applications", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      const second = await placement.createDrive(
        h.tpo,
        { companyId: h.companyId, title: "Second Drive", applicationDeadline: future(20) },
        "req-m1",
      );
      await placement.publishDrive(h.tpo, second.driveId, "req-m2");
      await placement.applyToDrive(h.student, second.driveId, {}, "idem-key-0009", "req-m3");

      const all = await placement.listMyApplications(h.student, { limit: 1 });
      expect(all.items).toHaveLength(1);
      expect(all.nextCursor).toBeTruthy();
      const next = await placement.listMyApplications(h.student, { limit: 1, cursor: all.nextCursor });
      expect(next.items).toHaveLength(1);
      expect(next.items[0].driveId).not.toBe(all.items[0].driveId);

      const filtered = await placement.listMyApplications(h.student, { q: "second" });
      expect(filtered.items).toHaveLength(1);
      await expectAppError(placement.listMyApplications(h.recruiter, {}), "FORBIDDEN");
    });
  });

  describe("status transitions", () => {
    it("walks the happy path and records a full timeline with notifications", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      const reviewed = await placement.updateApplicationStatus(h.recruiter, h.applicationId, { status: ApplicationStatus.UNDER_REVIEW, note: "Screening" }, "req-t1");
      expect(reviewed.status).toBe(ApplicationStatus.UNDER_REVIEW);
      const shortlisted = await placement.updateApplicationStatus(h.recruiter, h.applicationId, { status: ApplicationStatus.SHORTLISTED }, "req-t2");
      expect(shortlisted.status).toBe(ApplicationStatus.SHORTLISTED);

      const invalid = await expectAppError(
        placement.updateApplicationStatus(h.recruiter, h.applicationId, { status: ApplicationStatus.APPLIED }, "req-t3"),
        "CONFLICT",
      );
      expect(invalid.details).toMatchObject({ current: ApplicationStatus.SHORTLISTED });

      const detail = await placement.getApplication(h.student, h.applicationId);
      expect(detail.allowedNextStatuses).toContain(ApplicationStatus.INTERVIEW_SCHEDULED);
      expect(detail.timeline?.map((t) => t.status)).toEqual([
        ApplicationStatus.APPLIED,
        ApplicationStatus.UNDER_REVIEW,
        ApplicationStatus.SHORTLISTED,
      ]);
      expect(detail.timeline?.[1].note).toBe("Screening");

      // Regression: the canonical application item and status GSI must reflect
      // the transition (not only the lookup record).
      const driveApps = await placement.listDriveApplications(h.recruiter, h.driveId, {});
      expect(driveApps.items[0].status).toBe(ApplicationStatus.SHORTLISTED);
      const analytics = await placement.analyticsOverview(h.tpo);
      expect(analytics.applicationsByStatus.find((s) => s.label === ApplicationStatus.SHORTLISTED)?.count).toBe(1);

      const notifications = await h.core.services.notifications.list(h.student.userId, { limit: 50 });
      expect(notifications.items.some((n) => n.type === "APPLICATION_SHORTLISTED")).toBe(true);

      await expectAppError(
        placement.updateApplicationStatus(h.student, h.applicationId, { status: ApplicationStatus.SELECTED }, "req-t4"),
        "FORBIDDEN",
      );
      await expectAppError(
        placement.updateApplicationStatus(h.recruiter, h.applicationId, { status: "NOT_A_STATUS" as ApplicationStatus }, "req-t5"),
        "VALIDATION_ERROR",
      );
    });
  });

  describe("interviews", () => {
    async function shortlist(h: Harness): Promise<void> {
      await h.core.services.placement.updateApplicationStatus(h.recruiter, h.applicationId, { status: ApplicationStatus.UNDER_REVIEW }, "req-i0a");
      await h.core.services.placement.updateApplicationStatus(h.recruiter, h.applicationId, { status: ApplicationStatus.SHORTLISTED }, "req-i0b");
    }

    it("validates interview scheduling input", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      await expectAppError(
        placement.scheduleInterview(h.recruiter, h.applicationId, { roundType: "Technical", scheduledAt: future(2), location: "Room 1" }, "req-i1"),
        "CONFLICT",
      );
      await shortlist(h);
      await expectAppError(
        placement.scheduleInterview(h.recruiter, h.applicationId, { roundType: "Technical", scheduledAt: new Date(Date.now() - DAY).toISOString(), location: "Room 1" }, "req-i2"),
        "VALIDATION_ERROR",
      );
      await expectAppError(
        placement.scheduleInterview(h.recruiter, h.applicationId, { roundType: "Technical", scheduledAt: future(2) }, "req-i3"),
        "VALIDATION_ERROR",
      );
      await expectAppError(
        placement.scheduleInterview(
          h.recruiter,
          h.applicationId,
          { roundType: "Technical", scheduledAt: future(2), scheduledEndAt: future(1), location: "Room 1" },
          "req-i4",
        ),
        "VALIDATION_ERROR",
      );
    });

    it("schedules rounds, transitions the application and lists interviews for students", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      await shortlist(h);
      const first = await placement.scheduleInterview(
        h.recruiter,
        h.applicationId,
        { roundType: "Technical", scheduledAt: future(2), meetingLink: "https://meet.example.com/one" },
        "req-i5",
      );
      expect(first.roundNumber).toBe(1);
      const app = await placement.getApplication(h.student, h.applicationId);
      expect(app.status).toBe(ApplicationStatus.INTERVIEW_SCHEDULED);

      const second = await placement.scheduleInterview(
        h.recruiter,
        h.applicationId,
        { roundType: "HR", scheduledAt: future(4), location: "Placement Cell" },
        "req-i6",
      );
      expect(second.roundNumber).toBe(2);
      const studentRounds = await placement.listStudentInterviews(h.student);
      expect(studentRounds.items.map((i) => i.roundId)).toEqual([first.roundId, second.roundId]);

      const updated = await placement.updateInterview(
        h.recruiter,
        first.roundId,
        { status: "COMPLETED", rating: 4, feedbackNotes: "Strong", outcome: "NEXT_ROUND" },
        "req-i7",
      );
      expect(updated.status).toBe("COMPLETED");
      expect(updated.rating).toBe(4);

      await expectAppError(
        placement.updateInterview(h.student, first.roundId, { rating: 1 }, "req-i8"),
        "FORBIDDEN",
      );
      const applicationRounds = await placement.listApplicationInterviews(h.recruiter, h.applicationId);
      expect(applicationRounds.items).toHaveLength(2);
    });
  });

  describe("offers", () => {
    async function interview(h: Harness): Promise<void> {
      const placement = h.core.services.placement;
      await placement.updateApplicationStatus(h.recruiter, h.applicationId, { status: ApplicationStatus.UNDER_REVIEW }, "req-f0a");
      await placement.updateApplicationStatus(h.recruiter, h.applicationId, { status: ApplicationStatus.SHORTLISTED }, "req-f0b");
      await placement.scheduleInterview(
        h.recruiter,
        h.applicationId,
        { roundType: "Technical", scheduledAt: future(2), location: "Room 1" },
        "req-f0c",
      );
    }

    it("issues offers only after selection and prevents duplicates", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      await expectAppError(placement.issueOffer(h.recruiter, h.applicationId, {}, "req-f1"), "CONFLICT");
      await interview(h);
      const offer = await placement.issueOffer(h.recruiter, h.applicationId, { title: "SDE", ctc: "12 LPA" }, "req-f2");
      expect(offer.status).toBe("ISSUED");
      const app = await placement.getApplication(h.student, h.applicationId);
      expect(app.status).toBe(ApplicationStatus.OFFERED);
      await expectAppError(placement.issueOffer(h.recruiter, h.applicationId, {}, "req-f3"), "CONFLICT");

      const offers = await placement.listMyOffers(h.student);
      expect(offers.items).toHaveLength(1);
      expect(offers.items[0].offerId).toBe(offer.offerId);
      await expectAppError(placement.listMyOffers(h.recruiter), "FORBIDDEN");
    });

    it("lets only the offered student accept or decline", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      await interview(h);
      const offer = await placement.issueOffer(h.recruiter, h.applicationId, { title: "SDE" }, "req-g1");
      await expectAppError(
        placement.updateOfferStatus(h.otherStudent, offer.offerId, { status: "ACCEPTED" }, "req-g2"),
        "FORBIDDEN",
      );
      const accepted = await placement.updateOfferStatus(h.student, offer.offerId, { status: "ACCEPTED" }, "req-g3");
      expect(accepted.status).toBe("ACCEPTED");
      await expectAppError(
        placement.updateOfferStatus(h.student, offer.offerId, { status: "DECLINED" }, "req-g4"),
        "CONFLICT",
      );
    });

    it("supports withdrawing offers and the offer letter upload/download flow", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      const s3 = h.core.services.s3 as FakeS3PresignService;
      await interview(h);
      const offer = await placement.issueOffer(h.recruiter, h.applicationId, { title: "SDE" }, "req-h1");

      const upload = await placement.createOfferUploadUrl(
        h.recruiter,
        offer.offerId,
        { fileName: "offer.pdf", contentType: "application/pdf", sizeBytes: 1024 },
        "req-h2",
      );
      expect(upload.uploadUrl).toContain("s3.example.test");
      await expectAppError(
        placement.createOfferUploadUrl(h.recruiter, offer.offerId, { fileName: "offer.exe", contentType: "application/x-msdownload", sizeBytes: 1024 }, "req-h3"),
        "VALIDATION_ERROR",
      );

      s3.headResult = { exists: true, contentLength: 1024, contentType: "application/pdf" };
      const completed = await placement.completeOfferUpload(h.recruiter, offer.offerId, upload.fileId, "req-h4");
      expect(completed.offerFileId).toBe(upload.fileId);

      const download = await placement.createOfferDownloadUrl(h.student, offer.offerId);
      expect(download.downloadUrl).toContain("s3.example.test");
      await expectAppError(placement.createOfferDownloadUrl(h.otherStudent, offer.offerId), "FORBIDDEN");

      const withdrawn = await placement.updateOfferStatus(h.recruiter, offer.offerId, { status: "WITHDRAWN" }, "req-h5");
      expect(withdrawn.status).toBe("WITHDRAWN");
      await expectAppError(
        placement.updateOfferStatus(h.student, offer.offerId, { status: "ACCEPTED" }, "req-h6"),
        "CONFLICT",
      );
    });
  });

  describe("analytics", () => {
    it("aggregates placement metrics and restricts access to TPO", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      await placement.updateApplicationStatus(h.recruiter, h.applicationId, { status: ApplicationStatus.UNDER_REVIEW }, "req-an1");
      const analytics = await placement.analyticsOverview(h.tpo);
      expect(analytics.totals.students).toBe(2);
      expect(analytics.totals.companies).toBe(1);
      expect(analytics.totals.applications).toBe(1);
      expect(analytics.applicationsByStatus.find((s) => s.label === ApplicationStatus.UNDER_REVIEW)?.count).toBe(1);
      expect(analytics.applicationsByDepartment[0]).toMatchObject({ label: "CSE", count: 1 });
      expect(analytics.topCompanies[0].companyName).toBe("Acme Corp");
      await expectAppError(placement.analyticsOverview(h.student), "FORBIDDEN");
      await expectAppError(placement.analyticsOverview(h.recruiter), "FORBIDDEN");
    });

    it("handles a 1,000-record application dataset for list/filter/pagination", async () => {
      const h = await setup();
      const placement = h.core.services.placement;
      const store = h.core.services.store;
      const base = Date.now();
      for (let i = 0; i < 1000; i += 1) {
        const applicationId = `seed-app-${String(i).padStart(4, "0")}`;
        const appliedAt = new Date(base - i * 60_000).toISOString();
        const item = {
          ...applicationKey(h.driveId, applicationId),
          ...applicationByStudentGsi1(h.student.userId, appliedAt, applicationId),
          ...applicationByStatusGsi2(ApplicationStatus.APPLIED, appliedAt, applicationId),
          applicationId,
          driveId: h.driveId,
          studentId: h.student.userId,
          studentName: "Sam Student",
          studentEmail: h.student.email,
          department: i % 2 === 0 ? "CSE" : "ECE",
          cgpa: 6 + (i % 40) / 10,
          companyId: h.companyId,
          companyName: "Acme Corp",
          driveTitle: "SDE Intern",
          status: ApplicationStatus.APPLIED,
          appliedAt,
          statusUpdatedAt: appliedAt,
          statusUpdatedByUserId: h.student.userId,
          createdAt: appliedAt,
          updatedAt: appliedAt,
        };
        await store.put(item as never);
      }

      const page = await placement.listMyApplications(h.student, { limit: 20 });
      expect(page.items).toHaveLength(20);
      expect(page.nextCursor).toBeTruthy();
      const second = await placement.listMyApplications(h.student, { limit: 20, cursor: page.nextCursor });
      expect(second.items).toHaveLength(20);
      expect(second.items[0].applicationId).not.toBe(page.items[0].applicationId);

      const filtered = await placement.listMyApplications(h.student, { department: "ECE", minCgpa: 8, limit: 100 });
      expect(filtered.items.length).toBeGreaterThan(0);
      expect(filtered.items.length).toBeLessThanOrEqual(100);
      expect(filtered.items.every((a) => a.department === "ECE" && (a.cgpa ?? 0) >= 8)).toBe(true);
    });
  });
});
