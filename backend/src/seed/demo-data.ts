import { createHash } from "node:crypto";
import {
  ApplicationStatus,
  UserRole,
  applicationUniquenessLockKey,
  applicationByStudentGsi1,
  applicationByStatusGsi2,
  applicationLookupKey,
} from "@campusflow/contracts";
import type { RequestUser } from "../auth/context";
import type { CoreServices } from "../services/core-services";

/**
 * Idempotent demo dataset for local development and company presentations.
 *
 * All entities are created through the same services the real API uses, so
 * DynamoDB keys/GSIs, audit records and notifications are produced by the
 * production code paths rather than by hand-written fixture items. Existing
 * records are detected and reused, so running the seed twice is safe.
 *
 * Demo accounts use deterministic ids and `*@campusflow.local` emails as data
 * only. There are no demo tokens: sign-in always goes through Cognito, so
 * matching Cognito users must exist in the configured User Pool for these
 * accounts to be usable. This seed writes to DynamoDB when AWS is configured.
 */

export const DEMO_EMAILS = {
  tpo: "tpo@campusflow.local",
  student: "student@campusflow.local",
  recruiter: "recruiter@campusflow.local",
} as const;

export interface SeedSummary {
  alreadySeeded: boolean;
  students: number;
  companies: number;
  recruiters: number;
  drives: number;
  publishedDrives: number;
  applications: number;
  interviews: number;
  offers: number;
  notifications: number;
  auditEvents: number;
  statusDistribution: Record<string, number>;
  demoAccounts: { role: string; email: string; cognitoSub: string }[];
}

interface SeedState {
  applications: number;
  interviews: number;
  offers: number;
  statusDistribution: Record<string, number>;
}

const COMPANIES = [
  { name: "Atlas Labs", industry: "Product Engineering", location: "Bengaluru" },
  { name: "Northstar Technologies", industry: "Fintech", location: "Hyderabad" },
  { name: "Helix Systems", industry: "Cloud Infrastructure", location: "Pune" },
  { name: "Brightwave Analytics", industry: "Data & AI", location: "Bengaluru" },
  { name: "Cobalt Mobility", industry: "Mobility", location: "Chennai" },
  { name: "Veridian Health", industry: "HealthTech", location: "Mumbai" },
  { name: "Quanta Retail", industry: "E-commerce", location: "Delhi" },
  { name: "Sable Security", industry: "Cybersecurity", location: "Hyderabad" },
];

const DEPARTMENTS = ["CSE", "IT", "ECE", "Mechanical", "Mathematics"];
const SKILLS = ["TypeScript", "React", "Node.js", "Python", "SQL", "AWS", "Java", "Data Structures"];
const TARGET_APPLICATIONS = 1020;
const EXTRA_STUDENTS = 200;

/** Deterministic demo identity; ids stay stable across seed runs. */
function demoUser(email: string, role: UserRole, name: string): RequestUser {
  const sub = `demo-${role.toLowerCase()}-${email}`;
  return {
    userId: createHash("sha256").update(sub).digest("hex").slice(0, 32),
    cognitoSub: sub,
    email,
    role,
    status: "ACTIVE",
    name,
  };
}

function isoAt(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * 86_400_000).toISOString();
}

/** Walk the shortest legal path from APPLIED to the requested target status. */
const STATUS_PATHS: Record<ApplicationStatus, ApplicationStatus[]> = {
  [ApplicationStatus.APPLIED]: [],
  [ApplicationStatus.UNDER_REVIEW]: [ApplicationStatus.UNDER_REVIEW],
  [ApplicationStatus.SHORTLISTED]: [ApplicationStatus.UNDER_REVIEW, ApplicationStatus.SHORTLISTED],
  [ApplicationStatus.REJECTED]: [ApplicationStatus.UNDER_REVIEW, ApplicationStatus.REJECTED],
  [ApplicationStatus.INTERVIEW_SCHEDULED]: [
    ApplicationStatus.UNDER_REVIEW,
    ApplicationStatus.SHORTLISTED,
  ],
  [ApplicationStatus.SELECTED]: [
    ApplicationStatus.UNDER_REVIEW,
    ApplicationStatus.SHORTLISTED,
    ApplicationStatus.INTERVIEW_SCHEDULED,
    ApplicationStatus.SELECTED,
  ],
  [ApplicationStatus.OFFERED]: [
    ApplicationStatus.UNDER_REVIEW,
    ApplicationStatus.SHORTLISTED,
    ApplicationStatus.INTERVIEW_SCHEDULED,
    ApplicationStatus.SELECTED,
  ],
  [ApplicationStatus.DECLINED]: [
    ApplicationStatus.UNDER_REVIEW,
    ApplicationStatus.SHORTLISTED,
    ApplicationStatus.INTERVIEW_SCHEDULED,
    ApplicationStatus.SELECTED,
  ],
};

export async function seedDemoData(services: CoreServices): Promise<SeedSummary> {
  const { users, profiles, store, placement, audit, notifications } = services;
  const tpo = demoUser(DEMO_EMAILS.tpo, UserRole.TPO, "Dr. Anita Placement Officer");
  const demoStudent = demoUser(DEMO_EMAILS.student, UserRole.STUDENT, "Sam Student");
  const demoRecruiter = demoUser(DEMO_EMAILS.recruiter, UserRole.RECRUITER, "Rita Recruiter");

  const probe = await users.getByCognitoSub(tpo.cognitoSub);
  const alreadySeeded = Boolean(probe);
  const state: SeedState = {
    applications: 0,
    interviews: 0,
    offers: 0,
    statusDistribution: {},
  };

  // -------------------------------------------------------------------------
  // 1. Users and student profiles
  // -------------------------------------------------------------------------
  const students: RequestUser[] = [demoStudent];
  for (let i = 1; i <= EXTRA_STUDENTS; i += 1) {
    const email = `student${String(i).padStart(3, "0")}@campusflow.local`;
    students.push(demoUser(email, UserRole.STUDENT, `Student ${String(i).padStart(3, "0")}`));
  }

  const adminUsers = [tpo, demoRecruiter];
  for (const user of [...adminUsers, ...students]) {
    await users.createUserIfMissing({
      cognitoSub: user.cognitoSub,
      email: user.email,
      role: user.role,
      name: user.name,
    });
  }

  for (let i = 0; i < students.length; i += 1) {
    const student = students[i];
    const existing = await profiles.get(student.userId);
    if (existing?.fullName) continue;
    const department = DEPARTMENTS[i % DEPARTMENTS.length];
    await profiles.put(student.userId, student.email, student.cognitoSub, {
      fullName: student.name,
      phone: `+9198${String(10000000 + i).slice(0, 8)}`,
      department,
      graduationYear: 2026 + (i % 2),
      cgpa: Number((6.8 + (i % 30) / 10).toFixed(1)),
      skills: [SKILLS[i % SKILLS.length], SKILLS[(i + 3) % SKILLS.length], SKILLS[(i + 5) % SKILLS.length]],
    });
  }
  // A couple of intentionally incomplete profiles demonstrate completion UI.
  const incomplete = await profiles.get(students[students.length - 1].userId);
  if (incomplete?.fullName) {
    await profiles.put(students[students.length - 1].userId, students[students.length - 1].email, students[students.length - 1].cognitoSub, {
      fullName: incomplete.fullName,
      phone: incomplete.phone,
      department: incomplete.department,
      graduationYear: incomplete.graduationYear ?? undefined,
      skills: [],
    });
  }

  // -------------------------------------------------------------------------
  // 2. Companies and recruiters
  // -------------------------------------------------------------------------
  const companyPage = await placement.listCompanies(tpo, { limit: "100" });
  const companiesByTitle = new Map(companyPage.items.map((c) => [c.name, c]));
  const companies: { companyId: string; name: string }[] = [];
  for (const seed of COMPANIES) {
    let company = companiesByTitle.get(seed.name);
    if (!company) {
      company = await placement.createCompany(tpo, seed, "seed-company");
    }
    companies.push({ companyId: company.companyId, name: company.name });
  }

  const recruiterPage = await placement.listRecruiters(tpo, { limit: "100" });
  const recruitersByEmail = new Map(recruiterPage.items.map((r) => [r.email, r]));
  let demoRecruiterRecord = recruitersByEmail.get(DEMO_EMAILS.recruiter);
  if (!demoRecruiterRecord) {
    demoRecruiterRecord = await placement.createRecruiter(tpo, {
      email: DEMO_EMAILS.recruiter,
      fullName: demoRecruiter.name!,
      companyId: companies[0].companyId,
      designation: "Senior Talent Partner",
    }, "seed-recruiter");
  }
  await placement.linkRecruiterUser(demoRecruiter);

  const extraRecruiters = [demoRecruiterRecord];
  for (let i = 0; i < 3; i += 1) {
    const email = `recruiter${i + 1}@campusflow.local`;
    // Provision a recruiter user account too, so these accounts can sign in.
    const recruiterUser = demoUser(email, UserRole.RECRUITER, `Recruiter ${i + 1}`);
    await users.createUserIfMissing({
      cognitoSub: recruiterUser.cognitoSub,
      email,
      role: UserRole.RECRUITER,
      name: recruiterUser.name,
    });
    let record = recruitersByEmail.get(email);
    if (!record) {
      record = await placement.createRecruiter(tpo, {
        email,
        fullName: `Recruiter ${i + 1}`,
        companyId: companies[i + 1].companyId,
        designation: "Hiring Manager",
      }, "seed-recruiter");
    }
    await placement.linkRecruiterUser(recruiterUser);
    extraRecruiters.push(record);
  }

  // -------------------------------------------------------------------------
  // 3. Drives with varied lifecycle states and assigned recruiters
  // -------------------------------------------------------------------------
  const drivePage = await placement.listDrives(tpo, { limit: 100 }, { limit: "100" });
  const drivesByTitle = new Map(drivePage.items.map((d) => [d.title, d]));
  const drives: { driveId: string; status: string }[] = [];
  for (let i = 0; i < COMPANIES.length; i += 1) {
    const company = companies[i];
    const title = `${["Graduate Engineer", "Software Intern", "Data Analyst", "Associate Developer"][i % 4]} — ${company.name}`;
    let drive = drivesByTitle.get(title);
    if (!drive) {
      drive = await placement.createDrive(tpo, {
        companyId: company.companyId,
        title,
        description: `${company.name} is hiring for a ${title} role through campus placement.`,
        jobLocation: COMPANIES[i].location,
        employmentType: i % 2 === 0 ? "Full-time" : "Internship",
        applicationDeadline: isoAt(30 + i * 3),
        eligibility: {
          minCgpa: i < 6 ? 6.0 : 7.0,
          // Most drives are open to all departments; two are department-scoped
          // to demonstrate eligibility filtering.
          ...(i < 6
            ? {}
            : { allowedDepartments: [DEPARTMENTS[i % DEPARTMENTS.length], DEPARTMENTS[(i + 1) % DEPARTMENTS.length]] }),
          allowedGraduationYears: [2026, 2027],
          requireResume: false,
        },
      }, "seed-drive");
    }
    const recruiter = extraRecruiters[i % extraRecruiters.length];
    // Assign the demo recruiter to every drive so recruiter actions in the
    // seed (and live) always pass authorization; assign an extra recruiter
    // alongside for team-style review.
    try {
      await placement.assignRecruiter(tpo, drive.driveId, { recruiterId: demoRecruiterRecord.recruiterId }, "seed-assignment");
    } catch { /* already assigned */ }
    if (recruiter.recruiterId !== demoRecruiterRecord.recruiterId) {
      try {
        await placement.assignRecruiter(tpo, drive.driveId, { recruiterId: recruiter.recruiterId }, "seed-assignment");
      } catch { /* already assigned */ }
    }
    const desired = i < 7 ? "PUBLISHED" : i < 9 ? "CLOSED" : i === 9 ? "ARCHIVED" : "DRAFT";
    try {
      if (desired !== "DRAFT" && drive.status === "DRAFT") {
        drive = await placement.publishDrive(tpo, drive.driveId, "seed-publish");
      }
      if (desired === "CLOSED" && drive.status === "PUBLISHED") {
        drive = await placement.closeDrive(tpo, drive.driveId, "seed-close");
      }
      if (desired === "ARCHIVED" && drive.status !== "ARCHIVED") {
        if (drive.status === "DRAFT") drive = await placement.publishDrive(tpo, drive.driveId, "seed-publish");
        drive = await placement.archiveDrive(tpo, drive.driveId, "seed-archive");
      }
    } catch {
      // Lifecycle already at the desired state or conflicting transition.
    }
    drives.push({ driveId: drive.driveId, status: drive.status });
  }

  // -------------------------------------------------------------------------
  // 4. Applications, interviews, offers and notifications
  // -------------------------------------------------------------------------
  const openDrives = drives.filter((d) => d.status === "PUBLISHED" || d.status === "CLOSED");
  let appIndex = 0;
  outer: for (const drive of openDrives) {
    for (const student of students) {
      if (appIndex >= TARGET_APPLICATIONS) break outer;
      const lockKey = applicationUniquenessLockKey(drive.driveId, student.userId);
      const existingLock = await store.get<{ applicationId?: string }>(lockKey.PK, lockKey.SK);
      let applicationId: string | undefined = existingLock?.applicationId;
      if (!applicationId) {
        const applied = await placement.applyToDrive(
          student,
          drive.driveId,
          { coverNote: `I am excited about the ${drive.driveId} opportunity and believe my skills are a strong match.` },
          `seed-apply-${drive.driveId}-${student.userId}`,
          "seed-application",
        ).catch(() => null);
        if (!applied) continue;
        applicationId = applied.applicationId;
        state.applications += 1;
      }
      const bucket = appIndex % 5;
      let target: ApplicationStatus;
      if (bucket === 0) target = ApplicationStatus.APPLIED;
      else if (bucket === 1) target = ApplicationStatus.UNDER_REVIEW;
      else if (bucket === 2) target = ApplicationStatus.REJECTED;
      else if (bucket === 3) target = ApplicationStatus.SHORTLISTED;
      else target = ([
        ApplicationStatus.INTERVIEW_SCHEDULED,
        ApplicationStatus.SELECTED,
        ApplicationStatus.OFFERED,
        ApplicationStatus.DECLINED,
      ] as const)[Math.floor(appIndex / 5) % 4];

      // Rotate the actor so both TPO and recruiter activity is visible.
      const actor = appIndex % 2 === 0 ? tpo : demoRecruiter;
      await advanceApplication(services, actor, student, applicationId, target, state, appIndex);
      appIndex += 1;
    }
  }

  // Spread appliedAt across the last 30 days for realistic time-series charts,
  // rewriting the ordered GSI keys accordingly. (Seed-only, real records.)
  await spreadAppliedAt(services);

  // -------------------------------------------------------------------------
  // 5. Counts for the summary (all read from persisted records)
  // -------------------------------------------------------------------------
  const notificationPage = await notifications.list(demoStudent.userId, { limit: 500 });
  const auditPage = await audit.list({ limit: 500 });
  const finalDrives = await placement.listDrives(tpo, { limit: 100 }, { limit: "100" });
  const analytics = await placement.analyticsOverview(tpo);
  const statusDistribution = Object.fromEntries(
    analytics.applicationsByStatus.filter((s) => s.count > 0).map((s) => [s.label, s.count]),
  );
  const totalApplications = analytics.totals.applications;
  const totalOffers = analytics.totals.offers;

  return {
    alreadySeeded,
    students: students.length,
    companies: companies.length,
    recruiters: extraRecruiters.length,
    drives: finalDrives.items.length,
    publishedDrives: finalDrives.items.filter((d) => d.status === "PUBLISHED").length,
    applications: totalApplications,
    interviews: state.interviews,
    offers: totalOffers,
    notifications: notificationPage.items.length,
    auditEvents: auditPage.items.length,
    statusDistribution,
    // No bearer tokens: Cognito users must exist for these accounts to sign in.
    demoAccounts: [
      { role: "TPO", email: DEMO_EMAILS.tpo, cognitoSub: tpo.cognitoSub },
      { role: "STUDENT", email: DEMO_EMAILS.student, cognitoSub: demoStudent.cognitoSub },
      { role: "RECRUITER", email: DEMO_EMAILS.recruiter, cognitoSub: demoRecruiter.cognitoSub },
    ],
  };
}

async function advanceApplication(
  services: CoreServices,
  actor: RequestUser,
  student: RequestUser,
  applicationId: string,
  target: ApplicationStatus,
  state: SeedState,
  index: number,
): Promise<void> {
  const { placement } = services;
  const roundTypes = ["Technical", "HR", "Managerial", "Coding", "System Design"];

  // Walk the shortest legal path toward the target. Re-read between steps.
  for (const status of STATUS_PATHS[target]) {
    const app = await placement.getApplication(actor, applicationId).catch(() => null);
    if (!app) return;
    if (app.status === status) continue;
    await placement.updateApplicationStatus(actor, applicationId, { status }, "seed-status").catch(() => undefined);
  }

  // Schedule an interview for interviewed+ targets (and interview-only).
  const needsInterview =
    target === ApplicationStatus.INTERVIEW_SCHEDULED ||
    target === ApplicationStatus.SELECTED ||
    target === ApplicationStatus.OFFERED ||
    target === ApplicationStatus.DECLINED;
  if (needsInterview) {
    const before = await placement.getApplication(actor, applicationId).catch(() => null);
    const rounds = await placement.listApplicationInterviews(actor, applicationId).catch(() => ({ items: [] }));
    if (rounds.items.length === 0 && before &&
        (before.status === ApplicationStatus.SHORTLISTED || before.status === ApplicationStatus.INTERVIEW_SCHEDULED)) {
      const round = await placement.scheduleInterview(actor, applicationId, {
        roundType: roundTypes[index % roundTypes.length],
        scheduledAt: isoAt(1 + (index % 12)),
        meetingLink: `https://meet.campusflow.local/seed-${applicationId}`,
      }, "seed-interview").catch(() => null);
      if (round) {
        state.interviews += 1;
        // Mark a sample of interviews completed with feedback.
        if (index % 3 === 0) {
          await placement.updateInterview(actor, round.roundId, {
            status: "COMPLETED",
            rating: 3 + (index % 3),
            feedbackNotes: "Solid technical depth; clear communication.",
          }, "seed-interview-outcome").catch(() => undefined);
        }
      }
    }
  }

  // Ensure SELECTED before offering.
  if (target === ApplicationStatus.SELECTED || target === ApplicationStatus.OFFERED || target === ApplicationStatus.DECLINED) {
    const app = await placement.getApplication(actor, applicationId).catch(() => null);
    if (app && app.status !== ApplicationStatus.SELECTED && app.status !== ApplicationStatus.OFFERED && app.status !== ApplicationStatus.DECLINED) {
      await placement.updateApplicationStatus(actor, applicationId, { status: ApplicationStatus.SELECTED }, "seed-select").catch(() => undefined);
    }
  }

  if (target === ApplicationStatus.OFFERED || target === ApplicationStatus.DECLINED) {
    const app = await placement.getApplication(actor, applicationId).catch(() => null);
    const offers = await placement.listMyOffers(student).catch(() => ({ items: [] }));
    const existingOffer = offers.items.find((offer) => offer.applicationId === applicationId);
    if (!existingOffer && app) {
      const offer = await placement.issueOffer(actor, applicationId, {
        title: app.driveTitle,
        ctc: `${4 + (index % 9)} LPA`,
        currency: "INR",
        notes: "Demo offer issued during seeding.",
      }, "seed-offer").catch(() => null);
      if (offer) state.offers += 1;
    }
    if (target === ApplicationStatus.DECLINED) {
      const afterOffers = await placement.listMyOffers(student).catch(() => ({ items: [] }));
      const offerToDecline = afterOffers.items.find((offer) => offer.applicationId === applicationId);
      if (offerToDecline) {
        await placement.updateOfferStatus(student, offerToDecline.offerId, { status: "DECLINED" }, "seed-offer-decline").catch(() => undefined);
        await placement.updateApplicationStatus(actor, applicationId, { status: ApplicationStatus.DECLINED }, "seed-application-decline").catch(() => undefined);
      }
    }
  }

  // Accept a share of issued offers to show real placement conversion.
  if (target === ApplicationStatus.OFFERED && index % 4 === 0) {
    const offers = await placement.listMyOffers(student).catch(() => ({ items: [] }));
    const offerToAccept = offers.items.find((offer) => offer.applicationId === applicationId);
    if (offerToAccept) {
      await placement.updateOfferStatus(student, offerToAccept.offerId, { status: "ACCEPTED" }, "seed-offer-accept").catch(() => undefined);
    }
  }
}

async function spreadAppliedAt(services: CoreServices): Promise<void> {
  const { store, placement } = services;
  const tpo = demoUser(DEMO_EMAILS.tpo, UserRole.TPO, "Dr. Anita Placement Officer");
  const drives = (await placement.listDrives(tpo, { limit: 100 }, { limit: "100" })).items;
  let counter = 0;
  for (const drive of drives) {
    let cursor: string | undefined;
    do {
      const page = await store.query<{ PK: string; SK: string; applicationId: string; studentId: string; status: string; appliedAt: string; GSI1SK?: string; GSI2SK?: string }>(
        `DRIVE#${drive.driveId}`, "APP#", { limit: 100, cursor },
      );
      for (const app of page.items) {
        // Deterministic spread across the last 30 days based on a stable counter.
        const dayOffset = counter % 30;
        const base = Date.now() - dayOffset * 86_400_000;
        const time = base - (counter % 8) * 3_600_000;
        const appliedAt = new Date(time).toISOString();
        counter += 1;
        const updated = {
          ...app,
          appliedAt,
          ...applicationByStudentGsi1(app.studentId, appliedAt, app.applicationId),
          ...applicationByStatusGsi2(app.status, appliedAt, app.applicationId),
        };
        await store.put(updated as unknown as { PK: string; SK: string });
        // Update the lookup copy's appliedAt too.
        const lookupKey = applicationLookupKey(app.applicationId);
        const lookup = await store.get<Record<string, unknown>>(lookupKey.PK, lookupKey.SK);
        if (lookup) await store.put({ ...lookup, appliedAt } as unknown as { PK: string; SK: string });
      }
      cursor = page.nextCursor;
    } while (cursor);
  }
}
