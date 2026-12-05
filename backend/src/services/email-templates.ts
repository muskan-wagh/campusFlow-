export interface EmailTemplate {
  subject: string;
  text: string;
}

export interface TemplateContext {
  recipientName?: string;
  appUrl: string;
}

function greeting(name: string | undefined): string {
  return name ? `Hi ${name.split(" ")[0]},` : "Hello,";
}

function footer(appUrl: string): string {
  return `\n\nOpen CampusFlow: ${appUrl}\n\nYou are receiving this because you have a CampusFlow account. In-app notifications mirror every email.`;
}

function humanize(value: string): string {
  return value.replaceAll("_", " ").toLowerCase();
}

export function applicationStatusEmail(
  input: { status: string; driveTitle: string; companyName: string; note?: string },
  context: TemplateContext,
): EmailTemplate {
  const status = humanize(input.status);
  return {
    subject: `CampusFlow: your ${input.driveTitle} application is ${status}`,
    text: [
      greeting(context.recipientName),
      "",
      `Your application for ${input.driveTitle} at ${input.companyName} is now ${status}.`,
      input.note ? `\nNote from the placement team: ${input.note}` : "",
      "\nYou can see the full timeline in your applications page.",
      footer(context.appUrl),
    ].join("\n"),
  };
}

export function interviewEmail(
  input: { roundType: string; roundNumber?: number; driveTitle?: string; companyName?: string; scheduledAt: string; location?: string; meetingLink?: string },
  context: TemplateContext,
): EmailTemplate {
  const when = new Date(input.scheduledAt);
  const whenLabel = Number.isNaN(when.getTime()) ? input.scheduledAt : when.toUTCString();
  const place = input.meetingLink ?? input.location;
  return {
    subject: `CampusFlow: interview scheduled${input.driveTitle ? ` for ${input.driveTitle}` : ""}`,
    text: [
      greeting(context.recipientName),
      "",
      `An interview has been scheduled${input.driveTitle ? ` for ${input.driveTitle}` : ""}${input.companyName ? ` at ${input.companyName}` : ""}.`,
      "",
      `Round: ${input.roundType}${input.roundNumber ? ` (#${input.roundNumber})` : ""}`,
      `When: ${whenLabel}`,
      place ? `Where: ${place}` : "",
      "\nPrepare your resume and join a few minutes early.",
      footer(context.appUrl),
    ].filter((line) => line !== "").join("\n").replaceAll("\n\n\n", "\n\n"),
  };
}

export function offerIssuedEmail(
  input: { title?: string; ctc?: string; driveTitle?: string; companyName?: string },
  context: TemplateContext,
): EmailTemplate {
  return {
    subject: `CampusFlow: you received an offer${input.companyName ? ` from ${input.companyName}` : ""}`,
    text: [
      greeting(context.recipientName),
      "",
      `You received an offer${input.title ? ` for ${input.title}` : ""}${input.companyName ? ` from ${input.companyName}` : ""}.`,
      input.ctc ? `Compensation: ${input.ctc}` : "",
      "\nReview and accept or decline the offer in CampusFlow. An offer letter, when attached, can be downloaded there.",
      footer(context.appUrl),
    ].filter(Boolean).join("\n"),
  };
}

export function offerStatusEmail(
  input: { status: string; studentName?: string; driveTitle?: string },
  context: TemplateContext,
): EmailTemplate {
  return {
    subject: `CampusFlow: an offer was ${humanize(input.status)}`,
    text: [
      greeting(context.recipientName),
      "",
      `${input.studentName ?? "The candidate"} ${humanize(input.status)} the offer${input.driveTitle ? ` for ${input.driveTitle}` : ""}.`,
      footer(context.appUrl),
    ].join("\n"),
  };
}

export function paymentEmail(
  input: { status: string; amountLabel: string; reason?: string },
  context: TemplateContext,
): EmailTemplate {
  return {
    subject: `CampusFlow: payment ${humanize(input.status)}`,
    text: [
      greeting(context.recipientName),
      "",
      `Your workshop payment of ${input.amountLabel} is now ${humanize(input.status)}.`,
      input.reason ? `Details: ${input.reason}` : "",
      "\nPayments are always verified by the CampusFlow backend before access is granted.",
      footer(context.appUrl),
    ].filter(Boolean).join("\n"),
  };
}

/**
 * Resolves a notification type to its email template. Unknown types fall back
 * to a generic template so every notification still produces a usable email.
 */
export function emailTemplateFor(
  input: {
    type: string;
    title: string;
    message: string;
    metadata?: Record<string, unknown>;
  },
  context: TemplateContext,
): EmailTemplate {
  const meta = input.metadata ?? {};
  const str = (key: string): string | undefined => (typeof meta[key] === "string" ? (meta[key] as string) : undefined);

  if (input.type.startsWith("APPLICATION_") || input.type === "SELECTION_ANNOUNCED") {
    return applicationStatusEmail(
      {
        status: str("status") ?? input.type.replace("APPLICATION_", ""),
        driveTitle: str("driveTitle") ?? "your application",
        companyName: str("companyName") ?? "the company",
        note: str("note"),
      },
      context,
    );
  }
  if (input.type === "INTERVIEW_SCHEDULED") {
    return interviewEmail(
      {
        roundType: str("roundType") ?? "Interview",
        roundNumber: typeof meta.roundNumber === "number" ? meta.roundNumber : undefined,
        driveTitle: str("driveTitle"),
        companyName: str("companyName"),
        scheduledAt: str("scheduledAt") ?? "",
        location: str("location"),
        meetingLink: str("meetingLink"),
      },
      context,
    );
  }
  if (input.type === "OFFER_ISSUED") {
    return offerIssuedEmail(
      { title: str("title"), ctc: str("ctc"), driveTitle: str("driveTitle"), companyName: str("companyName") },
      context,
    );
  }
  if (input.type === "OFFER_STATUS_CHANGED") {
    return offerStatusEmail(
      { status: str("status") ?? "updated", studentName: str("studentName"), driveTitle: str("driveTitle") },
      context,
    );
  }
  if (input.type.startsWith("PAYMENT_")) {
    return paymentEmail(
      { status: str("status") ?? "updated", amountLabel: str("amountLabel") ?? "", reason: str("reason") },
      context,
    );
  }
  return {
    subject: `CampusFlow: ${input.title}`,
    text: `${greeting(context.recipientName)}\n\n${input.message}${footer(context.appUrl)}`,
  };
}
