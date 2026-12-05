import { describe, expect, it } from "vitest";
import { SendEmailCommand } from "@aws-sdk/client-sesv2";
import { ApplicationStatus, UserRole } from "@campusflow/contracts";
import { loadConfig } from "../lib/config";
import { createTestCore } from "../test-support/core";
import {
  createEmailService,
  LogEmailService,
  SesEmailService,
  type EmailMessage,
  type EmailService,
  type SesEmailSender,
} from "./notifications";

class CapturingEmailService implements EmailService {
  public sent: EmailMessage[] = [];
  constructor(private readonly fail = false) {}
  async send(message: EmailMessage): Promise<void> {
    if (this.fail) throw new Error("SES unavailable");
    this.sent.push(message);
  }
}

class FakeSesSender implements SesEmailSender {
  public commands: SendEmailCommand[] = [];
  public fail = false;
  async send(command: SendEmailCommand): Promise<unknown> {
    if (this.fail) throw new Error("SES throttled");
    this.commands.push(command);
    return {};
  }
}

const DAY = 86_400_000;
function future(days: number): string {
  return new Date(Date.now() + days * DAY).toISOString();
}

describe("SES email preparation", () => {
  it("stays log-only while SES is disabled or the sender identity is missing", () => {
    const disabled = loadConfig({ EMAIL_ENABLED: "false", SES_FROM_EMAIL: "noreply@campusflow.test" } as NodeJS.ProcessEnv);
    expect(createEmailService(disabled)).toBeInstanceOf(LogEmailService);

    const noSender = loadConfig({ EMAIL_ENABLED: "true", SES_FROM_EMAIL: "" } as NodeJS.ProcessEnv);
    expect(createEmailService(noSender)).toBeInstanceOf(LogEmailService);

    const enabled = loadConfig({
      EMAIL_ENABLED: "true",
      SES_FROM_EMAIL: "noreply@campusflow.test",
      SES_REGION: "ap-southeast-2",
    } as NodeJS.ProcessEnv);
    expect(createEmailService(enabled)).toBeInstanceOf(SesEmailService);
  });

  it("sends a plain-text SESv2 message with the configured sender", async () => {
    const sender = new FakeSesSender();
    const email = new SesEmailService("ap-southeast-2", "noreply@campusflow.test", sender);
    await email.send({ to: "student@campusflow.test", subject: "Hello", text: "Body" });

    expect(sender.commands).toHaveLength(1);
    const input = sender.commands[0].input;
    expect(input.FromEmailAddress).toBe("noreply@campusflow.test");
    expect(input.Destination?.ToAddresses).toEqual(["student@campusflow.test"]);
    expect(input.Content?.Simple?.Subject?.Data).toBe("Hello");
    expect(input.Content?.Simple?.Body?.Text?.Data).toBe("Body");
  });

  it("surfaces SES provider failures and rejects a missing sender", async () => {
    expect(() => new SesEmailService("ap-southeast-2", "")).toThrow(/SES_FROM_EMAIL/);
    const sender = new FakeSesSender();
    sender.fail = true;
    const email = new SesEmailService("ap-southeast-2", "noreply@campusflow.test", sender);
    await expect(email.send({ to: "student@campusflow.test", subject: "Hello", text: "Body" }))
      .rejects.toThrow("SES throttled");
  });

  it("does not call the email provider when SES is disabled, but keeps in-app notifications", async () => {
    const email = new CapturingEmailService();
    const core = await createTestCore({ email });
    const user = await core.user(UserRole.STUDENT);

    await core.services.notifications.notify(
      { userId: user.userId, email: user.email, name: user.name },
      { type: "GENERIC", title: "Hello", message: "World" },
    );

    expect(email.sent).toHaveLength(0);
    const list = await core.services.notifications.list(user.userId, {});
    expect(list.items).toHaveLength(1);
  });

  it("keeps the notification when the SES send fails (errors are logged, not thrown)", async () => {
    const email = new CapturingEmailService(true);
    const core = await createTestCore({ emailEnabled: true, email });
    const user = await core.user(UserRole.STUDENT);

    const view = await core.services.notifications.notify(
      { userId: user.userId, email: user.email, name: user.name },
      { type: "GENERIC", title: "Hello", message: "World" },
    );

    expect(view.title).toBe("Hello");
    const list = await core.services.notifications.list(user.userId, {});
    expect(list.items).toHaveLength(1);
  });

  it("emails placement drive publication and application status updates", async () => {
    const email = new CapturingEmailService();
    const core = await createTestCore({ emailEnabled: true, email });
    const placement = core.services.placement;
    const tpo = await core.user(UserRole.TPO);
    const student = await core.user(UserRole.STUDENT);
    await core.services.profiles.put(student.userId, student.email, student.cognitoSub, {
      fullName: "Sam Student",
      department: "CSE",
      graduationYear: 2027,
      cgpa: 8.2,
    });

    const company = await placement.createCompany(tpo, { name: "Acme Corp" }, "req-ses-1");
    const drive = await placement.createDrive(
      tpo,
      { companyId: company.companyId, title: "SDE Intern", applicationDeadline: future(10) },
      "req-ses-2",
    );
    await placement.publishDrive(tpo, drive.driveId, "req-ses-3");
    expect(email.sent.some((m) => m.subject.includes("New placement drive published"))).toBe(true);

    const application = await placement.applyToDrive(student, drive.driveId, {}, "idem-ses-0001", "req-ses-4");
    await placement.updateApplicationStatus(tpo, application.applicationId, { status: ApplicationStatus.UNDER_REVIEW }, "req-ses-5");
    await placement.updateApplicationStatus(tpo, application.applicationId, { status: ApplicationStatus.SHORTLISTED }, "req-ses-6");
    expect(email.sent.some((m) => m.subject === "CampusFlow: your SDE Intern application is shortlisted")).toBe(true);
  });

  it("emails interview scheduling and interview outcome updates", async () => {
    const email = new CapturingEmailService();
    const core = await createTestCore({ emailEnabled: true, email });
    const placement = core.services.placement;
    const tpo = await core.user(UserRole.TPO);
    const student = await core.user(UserRole.STUDENT);
    await core.services.profiles.put(student.userId, student.email, student.cognitoSub, {
      fullName: "Sam Student",
      department: "CSE",
      graduationYear: 2027,
      cgpa: 8.2,
    });
    const company = await placement.createCompany(tpo, { name: "Acme Corp" }, "req-i-1");
    const drive = await placement.createDrive(
      tpo,
      { companyId: company.companyId, title: "SDE Intern", applicationDeadline: future(10) },
      "req-i-2",
    );
    await placement.publishDrive(tpo, drive.driveId, "req-i-3");
    const application = await placement.applyToDrive(student, drive.driveId, {}, "idem-int-0001", "req-i-4");
    await placement.updateApplicationStatus(tpo, application.applicationId, { status: ApplicationStatus.UNDER_REVIEW }, "req-i-5");
    await placement.updateApplicationStatus(tpo, application.applicationId, { status: ApplicationStatus.SHORTLISTED }, "req-i-6");

    const round = await placement.scheduleInterview(
      tpo,
      application.applicationId,
      { roundType: "Technical", scheduledAt: future(2), location: "Placement Cell" },
      "req-i-7",
    );
    expect(email.sent.some((m) => m.subject.includes("interview scheduled"))).toBe(true);

    await placement.updateInterview(tpo, round.roundId, { status: "COMPLETED", rating: 5, outcome: "SELECTED" }, "req-i-8");
    expect(email.sent.some((m) => m.subject === "CampusFlow: your SDE Intern application is selected")).toBe(true);
  });
});
