import { describe, expect, it } from "vitest";
import {
  ALLOWED_APPLICATION_TRANSITIONS,
  APPLICATION_STATUSES,
  ApplicationStatus,
  canTransitionApplicationStatus,
  getAllowedApplicationTransitions,
  validateApplicationStatusTransition,
} from "./status";

describe("ApplicationStatus", () => {
  it("defines the full PRD status set", () => {
    expect(APPLICATION_STATUSES).toEqual([
      "APPLIED",
      "UNDER_REVIEW",
      "SHORTLISTED",
      "REJECTED",
      "INTERVIEW_SCHEDULED",
      "SELECTED",
      "OFFERED",
      "DECLINED",
    ]);
  });

  it("defines an allowed-transition entry for every status", () => {
    expect(Object.keys(ALLOWED_APPLICATION_TRANSITIONS).sort()).toEqual(
      [...APPLICATION_STATUSES].sort(),
    );
  });
});

describe("validateApplicationStatusTransition", () => {
  it("allows every configured transition", () => {
    for (const from of APPLICATION_STATUSES) {
      for (const to of ALLOWED_APPLICATION_TRANSITIONS[from]) {
        expect(validateApplicationStatusTransition(from, to)).toEqual({ ok: true, from, to });
        expect(canTransitionApplicationStatus(from, to)).toBe(true);
      }
    }
  });

  it("denies every non-allowed transition (complete matrix)", () => {
    for (const from of APPLICATION_STATUSES) {
      const allowed = new Set(ALLOWED_APPLICATION_TRANSITIONS[from]);
      for (const to of APPLICATION_STATUSES) {
        if (allowed.has(to)) continue;
        const result = validateApplicationStatusTransition(from, to);
        expect(result.ok).toBe(false);
        if (result.ok) continue;
        expect(result.from).toBe(from);
        expect(result.to).toBe(to);
        if (from === to) {
          expect(result.reason).toBe("SAME_STATUS");
        } else if (ALLOWED_APPLICATION_TRANSITIONS[from].length === 0) {
          expect(result.reason).toBe("TERMINAL_STATUS");
        } else {
          expect(result.reason).toBe("INVALID_TRANSITION");
        }
        expect(result.allowed).toEqual(ALLOWED_APPLICATION_TRANSITIONS[from]);
      }
    }
  });

  it("returns UNKNOWN_STATUS for invalid status values", () => {
    const result = validateApplicationStatusTransition("APPLIED", "NOT_A_STATUS");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("UNKNOWN_STATUS");
      expect(result.from).toBe(ApplicationStatus.APPLIED);
      expect(result.to).toBeNull();
    }
  });

  it("exposes allowed transitions helper", () => {
    expect(getAllowedApplicationTransitions(ApplicationStatus.SHORTLISTED)).toEqual([
      ApplicationStatus.INTERVIEW_SCHEDULED,
      ApplicationStatus.REJECTED,
    ]);
    expect(getAllowedApplicationTransitions(ApplicationStatus.REJECTED)).toEqual([]);
  });

  it("matches the finalized allowed transitions", () => {
    expect(ALLOWED_APPLICATION_TRANSITIONS).toEqual({
      APPLIED: ["UNDER_REVIEW"],
      UNDER_REVIEW: ["SHORTLISTED", "REJECTED"],
      SHORTLISTED: ["INTERVIEW_SCHEDULED", "REJECTED"],
      INTERVIEW_SCHEDULED: ["SHORTLISTED", "SELECTED", "REJECTED"],
      SELECTED: ["OFFERED", "DECLINED"],
      OFFERED: ["DECLINED"],
      REJECTED: [],
      DECLINED: [],
    });
  });
});
