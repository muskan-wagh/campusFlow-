import { UserRole, type UserRole as UserRoleType } from "@campusflow/contracts";
import { forbidden, unauthorized } from "../lib/errors";
import type { RequestAuthContext, RequestUser } from "./context";

const KNOWN_ROLE_GROUPS = new Set<string>(Object.values(UserRole));

export function mapGroupsToRole(groups: string[]): UserRoleType {
  const roles = groups.filter((g): g is UserRoleType => KNOWN_ROLE_GROUPS.has(g));
  if (roles.includes(UserRole.TPO)) return UserRole.TPO;
  if (roles.includes(UserRole.RECRUITER)) return UserRole.RECRUITER;
  // Default for public self-signup is STUDENT.
  return UserRole.STUDENT;
}

export function requireAuth(context: RequestAuthContext | null | undefined): RequestAuthContext {
  if (!context) throw unauthorized();
  return context;
}

export function requireActiveUser(user: RequestUser): RequestUser {
  if (user.status !== "ACTIVE") {
    throw forbidden("User account is inactive");
  }
  return user;
}

export function requireRole(user: RequestUser, allowedRoles: readonly UserRoleType[]): RequestUser {
  if (!allowedRoles.includes(user.role)) {
    throw forbidden();
  }
  return user;
}

export function requireOwnership(user: RequestUser, ownerUserId: string): RequestUser {
  if (user.userId !== ownerUserId) {
    throw forbidden();
  }
  return user;
}

export function requireDriveAssignment(
  user: RequestUser,
  isAssigned: boolean,
  opts?: { allowTpo?: boolean },
): RequestUser {
  if (opts?.allowTpo && user.role === UserRole.TPO) return user;
  if (user.role !== UserRole.RECRUITER || !isAssigned) {
    throw forbidden("Recruiter is not assigned to this drive");
  }
  return user;
}
