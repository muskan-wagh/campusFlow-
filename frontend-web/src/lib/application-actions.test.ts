import { describe, expect, it } from "vitest";
import { canIssueOffer, canScheduleInterview, canStudentRespondToOffer, statusActionsFor } from "./application-actions";

describe("application actions", () => {
  it("only exposes actions the backend allows", () => {
    expect(statusActionsFor([])).toEqual([]);
    expect(statusActionsFor(["APPLIED"])).toEqual([]);
    const actions = statusActionsFor(["UNDER_REVIEW", "SHORTLISTED", "REJECTED"]);
    expect(actions.map((action) => action.endpoint)).toEqual(["review", "shortlist", "reject"]);
    expect(actions.map((action) => action.tone)).toEqual(["primary", "success", "danger"]);
  });

  it("maps declined to the generic status endpoint", () => {
    const [action] = statusActionsFor(["DECLINED"]);
    expect(action.endpoint).toBe("status");
    expect(action.status).toBe("DECLINED");
  });

  it("gates interview scheduling and offer issuance by status", () => {
    expect(canScheduleInterview("SHORTLISTED")).toBe(true);
    expect(canScheduleInterview("INTERVIEW_SCHEDULED")).toBe(true);
    expect(canScheduleInterview("APPLIED")).toBe(false);
    expect(canIssueOffer("SELECTED")).toBe(true);
    expect(canIssueOffer("INTERVIEW_SCHEDULED")).toBe(true);
    expect(canIssueOffer("SHORTLISTED")).toBe(false);
  });

  it("lets students respond only to issued offers", () => {
    expect(canStudentRespondToOffer("ISSUED")).toBe(true);
    expect(canStudentRespondToOffer("ACCEPTED")).toBe(false);
    expect(canStudentRespondToOffer("WITHDRAWN")).toBe(false);
  });
});
