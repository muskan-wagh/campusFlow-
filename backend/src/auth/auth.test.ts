import { describe, expect, it } from "vitest";
import { extractBearerToken } from "./jwt";
import { mapGroupsToRole, requireDriveAssignment, requireOwnership, requireRole } from "./rbac";
import { UserRole } from "@campusflow/contracts";
import type { RequestUser } from "./context";

describe("extractBearerToken", () => {
  it("extracts bearer token", () => {
    expect(extractBearerToken("Bearer abc.def.ghi")).toBe("abc.def.ghi");
  });

  it("rejects missing header", () => {
    expect(() => extractBearerToken(undefined)).toThrow(/Missing Authorization header/);
  });

  it("rejects bad scheme", () => {
    expect(() => extractBearerToken("Basic abc")).toThrow(/Bearer token/);
  });
});

describe("mapGroupsToRole", () => {
  it("defaults to STUDENT when no groups", () => {
    expect(mapGroupsToRole([])).toBe(UserRole.STUDENT);
  });

  it("maps TPO group", () => {
    expect(mapGroupsToRole(["TPO"])).toBe(UserRole.TPO);
  });

  it("maps RECRUITER group", () => {
    expect(mapGroupsToRole(["RECRUITER"])).toBe(UserRole.RECRUITER);
  });

  it("prefers TPO when multiple groups present", () => {
    expect(mapGroupsToRole(["RECRUITER", "TPO"])).toBe(UserRole.TPO);
  });

  it("ignores unknown groups", () => {
    expect(mapGroupsToRole(["ADMIN", "foo"])).toBe(UserRole.STUDENT);
  });
});

describe("RBAC helpers", () => {
  const student: RequestUser = {
    userId: "u1",
    cognitoSub: "sub1",
    email: "s@example.com",
    role: UserRole.STUDENT,
    status: "ACTIVE",
  };

  it("requireRole allows matching role", () => {
    expect(requireRole(student, [UserRole.STUDENT]).userId).toBe("u1");
  });

  it("requireRole denies wrong role", () => {
    expect(() => requireRole(student, [UserRole.TPO])).toThrow(/permission/);
  });

  it("requireOwnership denies other user", () => {
    expect(() => requireOwnership(student, "u2")).toThrow(/permission/);
  });

  it("requireDriveAssignment denies unassigned recruiter", () => {
    const recruiter: RequestUser = { ...student, role: UserRole.RECRUITER, userId: "r1" };
    expect(() => requireDriveAssignment(recruiter, false)).toThrow(/not assigned/);
  });
});
