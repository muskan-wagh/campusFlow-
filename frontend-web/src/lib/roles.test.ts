import { describe, expect, it } from "vitest";
import {
  isNavItemActive,
  isPathAllowedForRole,
  navItemsForRole,
  pageTitleForPath,
  requiredRoleForPath,
  roleHomePath,
} from "./roles";

describe("role navigation", () => {
  it("maps each role to its home path", () => {
    expect(roleHomePath("STUDENT")).toBe("/dashboard/student");
    expect(roleHomePath("TPO")).toBe("/dashboard/tpo");
    expect(roleHomePath("RECRUITER")).toBe("/dashboard/recruiter");
  });

  it("derives the required role from the path", () => {
    expect(requiredRoleForPath("/dashboard/student/drives")).toBe("STUDENT");
    expect(requiredRoleForPath("/dashboard/tpo/drives/new")).toBe("TPO");
    expect(requiredRoleForPath("/dashboard/recruiter/activity")).toBe("RECRUITER");
    expect(requiredRoleForPath("/dashboard/notifications")).toBeNull();
    expect(requiredRoleForPath("/student/profile")).toBe("STUDENT");
  });

  it("blocks cross-role paths but allows shared ones", () => {
    expect(isPathAllowedForRole("/dashboard/tpo/drives", "STUDENT")).toBe(false);
    expect(isPathAllowedForRole("/dashboard/tpo/drives", "TPO")).toBe(true);
    expect(isPathAllowedForRole("/dashboard/notifications", "RECRUITER")).toBe(true);
    expect(isPathAllowedForRole("/student/profile", "TPO")).toBe(false);
  });

  it("builds role-specific nav items", () => {
    const studentHrefs = navItemsForRole("STUDENT").map((item) => item.href);
    expect(studentHrefs).toContain("/dashboard/student/drives");
    expect(studentHrefs).not.toContain("/dashboard/tpo/drives");
    const tpoHrefs = navItemsForRole("TPO").map((item) => item.href);
    expect(tpoHrefs).toContain("/dashboard/tpo/audit");
    const recruiterHrefs = navItemsForRole("RECRUITER").map((item) => item.href);
    expect(recruiterHrefs).toContain("/dashboard/recruiter/drives");
  });

  it("matches nav items exactly or by prefix", () => {
    const drives = { href: "/dashboard/student/drives", label: "Drives", icon: "briefcase" as const };
    expect(isNavItemActive("/dashboard/student/drives", drives)).toBe(true);
    expect(isNavItemActive("/dashboard/student/drives/abc", drives)).toBe(true);
    expect(isNavItemActive("/dashboard/student/drives-archive", drives)).toBe(false);
    const overview = { href: "/dashboard/student", label: "Overview", icon: "home" as const, exact: true };
    expect(isNavItemActive("/dashboard/student", overview)).toBe(true);
    expect(isNavItemActive("/dashboard/student/drives", overview)).toBe(false);
  });

  it("produces human page titles for nested routes", () => {
    expect(pageTitleForPath("/dashboard/student/drives/drive-1")).toBe("Drive details");
    expect(pageTitleForPath("/dashboard/tpo/drives/new")).toBe("Create drive");
    expect(pageTitleForPath("/dashboard/tpo/applications/app-1")).toBe("Candidate profile");
    expect(pageTitleForPath("/dashboard/notifications")).toBe("Notifications");
    expect(pageTitleForPath("/dashboard/unknown")).toBe("Dashboard");
  });
});
