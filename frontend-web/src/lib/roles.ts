export type UserRole = "STUDENT" | "TPO" | "RECRUITER";

export const ROLE_LABELS: Record<UserRole, string> = {
  STUDENT: "Student",
  TPO: "Training & Placement Officer",
  RECRUITER: "Recruiter",
};

export const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  STUDENT: "Student",
  TPO: "TPO",
  RECRUITER: "Recruiter",
};

/** Sign-in role picker options (label text exactly as shown to users). */
export const ROLE_SELECT_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: "STUDENT", label: "Student" },
  { value: "RECRUITER", label: "Recruiter" },
  { value: "TPO", label: "TPO" },
];

export const ROLE_HOME_PATHS: Record<UserRole, string> = {
  STUDENT: "/dashboard/student",
  TPO: "/dashboard/tpo",
  RECRUITER: "/dashboard/recruiter",
};

export function roleHomePath(role: UserRole): string {
  return ROLE_HOME_PATHS[role];
}

export function requiredRoleForPath(pathname: string): UserRole | null {
  if (pathname === "/dashboard/student" || pathname.startsWith("/dashboard/student/")) return "STUDENT";
  if (pathname === "/dashboard/tpo" || pathname.startsWith("/dashboard/tpo/")) return "TPO";
  if (pathname === "/dashboard/recruiter" || pathname.startsWith("/dashboard/recruiter/")) return "RECRUITER";
  if (pathname === "/student" || pathname.startsWith("/student/")) return "STUDENT";
  return null;
}

export function isPathAllowedForRole(pathname: string, role: UserRole): boolean {
  const required = requiredRoleForPath(pathname);
  return required === null || required === role;
}

export type NavIcon =
  | "home"
  | "briefcase"
  | "building"
  | "users"
  | "calendar"
  | "award"
  | "card"
  | "bell"
  | "chart"
  | "history"
  | "shield"
  | "user";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  exact?: boolean;
};

const STUDENT_NAV: NavItem[] = [
  { href: "/dashboard/student", label: "Overview", icon: "home", exact: true },
  { href: "/dashboard/student/drives", label: "Placement drives", icon: "briefcase" },
  { href: "/dashboard/student/applications", label: "My applications", icon: "user" },
  { href: "/dashboard/student/interviews", label: "Interviews", icon: "calendar" },
  { href: "/dashboard/student/offers", label: "Offers", icon: "award" },
  { href: "/dashboard/student/payments", label: "Workshop & payments", icon: "card" },
  { href: "/student/profile", label: "My profile", icon: "user" },
  { href: "/dashboard/notifications", label: "Notifications", icon: "bell" },
];

const TPO_NAV: NavItem[] = [
  { href: "/dashboard/tpo", label: "Overview", icon: "home", exact: true },
  { href: "/dashboard/tpo/drives", label: "Drives", icon: "briefcase" },
  { href: "/dashboard/tpo/companies", label: "Companies", icon: "building" },
  { href: "/dashboard/tpo/recruiters", label: "Recruiters", icon: "users" },
  { href: "/dashboard/tpo/analytics", label: "Analytics", icon: "chart" },
  { href: "/dashboard/tpo/audit", label: "Audit log", icon: "history" },
  { href: "/dashboard/tpo/payments", label: "Payments", icon: "card" },
  { href: "/dashboard/tpo/users", label: "Users", icon: "shield" },
  { href: "/dashboard/notifications", label: "Notifications", icon: "bell" },
];

const RECRUITER_NAV: NavItem[] = [
  { href: "/dashboard/recruiter", label: "Overview", icon: "home", exact: true },
  { href: "/dashboard/recruiter/drives", label: "Assigned drives", icon: "briefcase" },
  { href: "/dashboard/recruiter/activity", label: "Interviews & offers", icon: "calendar" },
  { href: "/dashboard/notifications", label: "Notifications", icon: "bell" },
];

const ALL_NAV_ITEMS = [...STUDENT_NAV, ...TPO_NAV, ...RECRUITER_NAV];

export function navItemsForRole(role: UserRole): NavItem[] {
  if (role === "TPO") return TPO_NAV;
  if (role === "RECRUITER") return RECRUITER_NAV;
  return STUDENT_NAV;
}

export function isNavItemActive(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function pageTitleForPath(pathname: string): string {
  if (pathname === "/dashboard") return "Dashboard";
  if (pathname === "/student/profile") return "My profile";
  if (pathname === "/dashboard/notifications") return "Notifications";
  if (/^\/dashboard\/(student|tpo|recruiter)\/drives\/new$/.test(pathname)) return "Create drive";
  if (/^\/dashboard\/student\/drives\/[^/]+$/.test(pathname)) return "Drive details";
  if (/^\/dashboard\/student\/applications\/[^/]+$/.test(pathname)) return "Application timeline";
  if (/^\/dashboard\/(tpo|recruiter)\/drives\/[^/]+$/.test(pathname)) return "Drive overview";
  if (/^\/dashboard\/(tpo|recruiter)\/applications\/[^/]+$/.test(pathname)) return "Candidate profile";

  let best: NavItem | undefined;
  for (const item of ALL_NAV_ITEMS) {
    if (!isNavItemActive(pathname, item)) continue;
    if (!best || item.href.length > best.href.length) best = item;
  }
  return best?.label ?? "Dashboard";
}
