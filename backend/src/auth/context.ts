import type { UserRole } from "@campusflow/contracts";

export interface AuthenticatedIdentity {
  sub: string;
  email?: string;
  emailVerified?: boolean;
  tokenUse: "id" | "access";
  issuer: string;
  clientId?: string;
  groups: string[];
  rawClaims: Record<string, unknown>;
  /**
   * The already-verified access token, kept only so the backend can call
   * Cognito GetUser for attributes the access token does not carry (email).
   * Never log or persist this value.
   */
  accessToken?: string;
}

export interface RequestUser {
  userId: string;
  cognitoSub: string;
  email: string;
  role: UserRole;
  status: "ACTIVE" | "INACTIVE";
  name?: string;
  phone?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RequestAuthContext {
  identity: AuthenticatedIdentity;
  user: RequestUser;
}
