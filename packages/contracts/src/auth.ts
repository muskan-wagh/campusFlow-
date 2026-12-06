import type { UserRole } from "./roles";

export interface AuthUser {
  userId: string;
  cognitoSub: string;
  email: string;
  role: UserRole;
  name?: string;
  phone?: string;
  status: "ACTIVE" | "INACTIVE";
  createdAt: string;
  updatedAt: string;
}

export interface StudentProfileSummary {
  userId: string;
  profileExists: boolean;
  completionPercentage: number;
  resumeUploaded: boolean;
}

export interface MeResponse {
  user: AuthUser;
  studentProfile?: StudentProfileSummary;
}

export interface UpdateMeRequest {
  name?: string;
  phone?: string;
}

/**
 * Sign-in role assertion. The `role` a client selects at sign-in is only a
 * claim: the backend validates it against the server-resolved, authoritative
 * user record and rejects anything that does not match (never self-assign).
 */
export interface ValidateRoleRequest {
  role: UserRole;
}

export interface ValidateRoleResponse {
  ok: true;
  /** Server-resolved role (source of truth); equals the validated selection. */
  role: UserRole;
  userId: string;
  email: string;
  status: "ACTIVE" | "INACTIVE";
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    requestId?: string;
    details?: unknown;
  };
}
