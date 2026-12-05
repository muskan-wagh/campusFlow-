import type { UserRole } from "./api";

export type MobileTabKey = "drives" | "applications" | "interviews" | "offers" | "review" | "inbox" | "profile";

export type MobileTab = { key: MobileTabKey; label: string };

/**
 * Role-aware mobile navigation. Only screens that actually exist for a role
 * are exposed; admin management stays on the web portal rather than showing
 * fake mobile actions.
 */
const STUDENT_TABS: MobileTab[] = [
  { key: "drives", label: "Drives" },
  { key: "applications", label: "Applications" },
  { key: "interviews", label: "Interviews" },
  { key: "offers", label: "Offers" },
  { key: "inbox", label: "Inbox" },
  { key: "profile", label: "Profile" },
];

const RECRUITER_TABS: MobileTab[] = [
  { key: "review", label: "Review" },
  { key: "inbox", label: "Inbox" },
  { key: "profile", label: "Account" },
];

const TPO_TABS: MobileTab[] = [
  { key: "inbox", label: "Inbox" },
  { key: "profile", label: "Account" },
];

export function tabsForRole(role: UserRole): MobileTab[] {
  if (role === "STUDENT") return STUDENT_TABS;
  if (role === "RECRUITER") return RECRUITER_TABS;
  return TPO_TABS;
}

export function canAccessTab(role: UserRole, key: MobileTabKey): boolean {
  return tabsForRole(role).some((tab) => tab.key === key);
}

export function defaultTabForRole(role: UserRole): MobileTabKey {
  return tabsForRole(role)[0].key;
}
