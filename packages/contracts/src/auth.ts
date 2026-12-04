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

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    requestId?: string;
    details?: unknown;
  };
}
