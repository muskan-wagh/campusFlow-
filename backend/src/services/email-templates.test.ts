import { describe, expect, it } from "vitest";
import { UserRole } from "@campusflow/contracts";
import { loadConfig } from "../lib/config";
import { InMemoryEntityStore } from "../db/entity-store";
import { createTestCore } from "../test-support/core";
import {
  applicationStatusEmail,
  emailTemplateFor,
  interviewEmail,
  offerIssuedEmail,
  paymentEmail,
} from "./email-templates";
import { InMemoryRealtimePublisher, NotificationService, type EmailMessage, type EmailService } from "./notifications";

const CONTEXT = { recipientName: "Sam Student", appUrl: "https://app.campusflow.test" };

class CapturingEmailService implements EmailService {
  public sent: EmailMessage[] = [];
  async send(message: EmailMessage): Promise<void> {
    this.sent.push(message);
  }
}

describe("email templates", () => {
  it("builds an application status email with note and link", () => {
    const template = applicationStatusEmail(
      { status: "SHORTLISTED", driveTitle: "SDE Intern", companyName: "Acme Corp", note: "Great profile" },
      CONTEXT,
    );
    expect(template.subject).toContain("SDE Intern");
    expect(template.subject).toContain("shortlisted");
    expect(template.text).toContain("Hi Sam,");
    expect(template.text).toContain("Acme Corp");
    expect(template.text).toContain("Great profile");
    expect(template.text).toContain(CONTEXT.appUrl);
  });

  it("builds interview emails with round, time and location", () => {
    const template = interviewEmail(
      {
        roundType: "Technical",
        roundNumber: 2,
        driveTitle: "SDE Intern",
        companyName: "Acme Corp",
        scheduledAt: "2027-02-10T10:00:00.000Z",
        location: "Placement Cell",
      },
      CONTEXT,
    );
    expect(template.subject).toContain("interview scheduled");
    expect(template.text).toContain("Technical (#2)");
    expect(template.text).toContain("Placement Cell");
    expect(template.text).toContain("2027");
  });

  it("builds offer and payment emails", () => {
    const offer = offerIssuedEmail({ title: "SDE", ctc: "12 LPA", companyName: "Acme Corp" }, CONTEXT);
    expect(offer.subject).toContain("Acme Corp");
    expect(offer.text).toContain("12 LPA");
    const payment = paymentEmail({ status: "CAPTURED", amountLabel: "₹499.00" }, CONTEXT);
    expect(payment.subject).toContain("captured");
    expect(payment.text).toContain("₹499.00");
  });

  it("resolves templates by notification type with metadata", () => {
    const resolved = emailTemplateFor(
      {
        type: "OFFER_ISSUED",
        title: "Offer issued",
        message: "You received an offer.",
        metadata: { title: "SDE Intern", ctc: "12 LPA", companyName: "Acme Corp" },
      },
      CONTEXT,
    );
    expect(resolved.text).toContain("SDE Intern");
    expect(resolved.text).toContain("12 LPA");

    const fallback = emailTemplateFor({ type: "SOMETHING_ELSE", title: "Heads up", message: "Hello there" }, CONTEXT);
    expect(fallback.subject).toBe("CampusFlow: Heads up");
    expect(fallback.text).toContain("Hello there");
    expect(fallback.text).toContain(CONTEXT.appUrl);
  });

  it("sends the templated email through NotificationService when email is enabled", async () => {
    const email = new CapturingEmailService();
    const config = loadConfig({
      STAGE: "test",
      AUTH_STORE: "memory",
      TABLE_NAME: "test-table",
      DOCUMENTS_BUCKET_NAME: "test-documents",
      EMAIL_ENABLED: "true",
      SES_FROM_EMAIL: "noreply@campusflow.test",
      APP_BASE_URL: "https://app.campusflow.test",
    } as NodeJS.ProcessEnv);
    const service = new NotificationService(new InMemoryEntityStore(), email, new InMemoryRealtimePublisher(), config);

    await service.notify(
      { userId: "user-1", email: "sam@campusflow.test", name: "Sam Student" },
      {
        type: "INTERVIEW_SCHEDULED",
        title: "Interview scheduled",
        message: "Your interview is on Friday.",
        metadata: { roundType: "HR", scheduledAt: "2027-03-01T09:00:00.000Z", location: "Room 4" },
      },
    );

    expect(email.sent).toHaveLength(1);
    expect(email.sent[0].to).toBe("sam@campusflow.test");
    expect(email.sent[0].subject).toContain("interview scheduled");
    expect(email.sent[0].text).toContain("HR");
    expect(email.sent[0].text).toContain("Room 4");
  });

  it("does not attempt email when the feature is disabled", async () => {
    const email = new CapturingEmailService();
    const core = await createTestCore();
    const service = new NotificationService(core.services.store, email, new InMemoryRealtimePublisher(), core.services.config);
    const user = await core.user(UserRole.STUDENT);
    await service.notify({ userId: user.userId, email: user.email, name: user.name }, {
      type: "GENERIC",
      title: "Hello",
      message: "World",
    });
    expect(email.sent).toHaveLength(0);
  });
});
