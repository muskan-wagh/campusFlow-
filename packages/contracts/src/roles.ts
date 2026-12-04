/** Application roles. Source of truth is backend authorization (Cognito group/claim + DB user record). */
export enum UserRole {
  STUDENT = "STUDENT",
  TPO = "TPO",
  RECRUITER = "RECRUITER",
}

/** Roles that can appear as audit actors (includes system-initiated actions). */
export enum ActorRole {
  STUDENT = "STUDENT",
  TPO = "TPO",
  RECRUITER = "RECRUITER",
  SYSTEM = "SYSTEM",
}

export const USER_ROLES = Object.values(UserRole) as readonly UserRole[];

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}
