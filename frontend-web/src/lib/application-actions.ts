import type { ApplicationStatus } from "./api";

export type StatusAction = {
  status: ApplicationStatus;
  label: string;
  endpoint: "review" | "shortlist" | "reject" | "select" | "status";
  tone: "primary" | "secondary" | "danger" | "success";
  description: string;
};

const ACTION_MAP: Partial<Record<ApplicationStatus, Omit<StatusAction, "status">>> = {
  UNDER_REVIEW: {
    label: "Start review",
    endpoint: "review",
    tone: "primary",
    description: "Move this candidate into active review.",
  },
  SHORTLISTED: {
    label: "Shortlist",
    endpoint: "shortlist",
    tone: "success",
    description: "Shortlist the candidate for the next stage.",
  },
  REJECTED: {
    label: "Reject",
    endpoint: "reject",
    tone: "danger",
    description: "Reject the application. This is a terminal status.",
  },
  SELECTED: {
    label: "Mark selected",
    endpoint: "select",
    tone: "success",
    description: "Mark the candidate as selected for this drive.",
  },
  DECLINED: {
    label: "Mark declined",
    endpoint: "status",
    tone: "secondary",
    description: "Record that the candidate declined the process.",
  },
};

/**
 * Only expose transitions the server says are allowed. The backend remains the
 * source of truth, but the UI never offers an invalid action.
 */
export function statusActionsFor(allowedNextStatuses: ApplicationStatus[]): StatusAction[] {
  return allowedNextStatuses.flatMap((status) => {
    const action = ACTION_MAP[status];
    if (!action) return [];
    return [{ ...action, status }];
  });
}

export function canScheduleInterview(status: ApplicationStatus): boolean {
  return status === "SHORTLISTED" || status === "INTERVIEW_SCHEDULED";
}

export function canIssueOffer(status: ApplicationStatus): boolean {
  return status === "SELECTED" || status === "INTERVIEW_SCHEDULED";
}

export function canStudentRespondToOffer(status: string): boolean {
  return status === "ISSUED";
}
