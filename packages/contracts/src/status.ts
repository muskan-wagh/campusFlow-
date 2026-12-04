export enum ApplicationStatus {
  APPLIED = "APPLIED",
  UNDER_REVIEW = "UNDER_REVIEW",
  SHORTLISTED = "SHORTLISTED",
  REJECTED = "REJECTED",
  INTERVIEW_SCHEDULED = "INTERVIEW_SCHEDULED",
  SELECTED = "SELECTED",
  OFFERED = "OFFERED",
  DECLINED = "DECLINED",
}

export const APPLICATION_STATUSES = Object.values(
  ApplicationStatus,
) as readonly ApplicationStatus[];

/**
 * Allowed application status transitions (source of truth).
 * Any transition not listed here is denied.
 */
export const ALLOWED_APPLICATION_TRANSITIONS: Readonly<
  Record<ApplicationStatus, readonly ApplicationStatus[]>
> = {
  [ApplicationStatus.APPLIED]: [ApplicationStatus.UNDER_REVIEW],
  [ApplicationStatus.UNDER_REVIEW]: [
    ApplicationStatus.SHORTLISTED,
    ApplicationStatus.REJECTED,
  ],
  [ApplicationStatus.SHORTLISTED]: [
    ApplicationStatus.INTERVIEW_SCHEDULED,
    ApplicationStatus.REJECTED,
  ],
  [ApplicationStatus.INTERVIEW_SCHEDULED]: [
    ApplicationStatus.SHORTLISTED,
    ApplicationStatus.SELECTED,
    ApplicationStatus.REJECTED,
  ],
  [ApplicationStatus.SELECTED]: [ApplicationStatus.OFFERED, ApplicationStatus.DECLINED],
  [ApplicationStatus.OFFERED]: [ApplicationStatus.DECLINED],
  [ApplicationStatus.REJECTED]: [],
  [ApplicationStatus.DECLINED]: [],
};

export type ApplicationStatusTransitionReason =
  | "SAME_STATUS"
  | "TERMINAL_STATUS"
  | "INVALID_TRANSITION"
  | "UNKNOWN_STATUS";

export type ApplicationStatusTransitionResult =
  | { ok: true; from: ApplicationStatus; to: ApplicationStatus }
  | {
      ok: false;
      from: ApplicationStatus | null;
      to: ApplicationStatus | null;
      reason: ApplicationStatusTransitionReason;
      message: string;
      allowed: readonly ApplicationStatus[];
    };

export function isApplicationStatus(value: unknown): value is ApplicationStatus {
  return (
    typeof value === "string" &&
    (APPLICATION_STATUSES as readonly string[]).includes(value)
  );
}

export function getAllowedApplicationTransitions(
  from: ApplicationStatus,
): readonly ApplicationStatus[] {
  return ALLOWED_APPLICATION_TRANSITIONS[from];
}

export function validateApplicationStatusTransition(
  from: unknown,
  to: unknown,
): ApplicationStatusTransitionResult {
  if (!isApplicationStatus(from) || !isApplicationStatus(to)) {
    return {
      ok: false,
      from: isApplicationStatus(from) ? from : null,
      to: isApplicationStatus(to) ? to : null,
      reason: "UNKNOWN_STATUS",
      message: `Unknown application status transition: ${String(from)} -> ${String(to)}.`,
      allowed: [],
    };
  }

  if (from === to) {
    return {
      ok: false,
      from,
      to,
      reason: "SAME_STATUS",
      message: `Application status transition denied: ${from} -> ${to} (status is unchanged).`,
      allowed: ALLOWED_APPLICATION_TRANSITIONS[from],
    };
  }

  const allowed = ALLOWED_APPLICATION_TRANSITIONS[from];
  if (allowed.length === 0) {
    return {
      ok: false,
      from,
      to,
      reason: "TERMINAL_STATUS",
      message: `Application status transition denied: ${from} is terminal and cannot transition to ${to}.`,
      allowed,
    };
  }

  if (!allowed.includes(to)) {
    return {
      ok: false,
      from,
      to,
      reason: "INVALID_TRANSITION",
      message: `Application status transition denied: ${from} -> ${to} is not allowed.`,
      allowed,
    };
  }

  return { ok: true, from, to };
}

export function canTransitionApplicationStatus(from: unknown, to: unknown): boolean {
  return validateApplicationStatusTransition(from, to).ok;
}
