import { UserRole } from "@campusflow/contracts";
import { unauthorized } from "../lib/errors";
import type { AuthenticatedIdentity } from "./context";
import type { JwtVerifier } from "./jwt";

const LOCAL_TOKEN_PREFIX = "local-";
const LOCAL_ROLES = new Set<string>(Object.values(UserRole));

/**
 * Local development/testing only. This verifier is wired exclusively when the
 * backend is running without DynamoDB (local dev server or tests). It never
 * accepts these tokens in deployed environments because `CognitoJwtVerifier`
 * is used whenever DynamoDB/AWS mode is enabled.
 *
 * Supported tokens:
 *   Bearer local-student
 *   Bearer local-tpo
 *   Bearer local-recruiter
 *   Bearer local:STUDENT:student@campusflow.local
 */
export class LocalDevJwtVerifier implements JwtVerifier {
  async verifyAuthorizationHeader(authorizationHeader: string | undefined): Promise<AuthenticatedIdentity> {
    if (!authorizationHeader) throw unauthorized("Missing Authorization header");
    const [scheme, token, ...rest] = authorizationHeader.trim().split(/\s+/);
    if (!scheme || scheme.toLowerCase() !== "bearer" || !token || rest.length > 0) {
      throw unauthorized("Authorization header must use Bearer token");
    }

    let role = UserRole.STUDENT;
    let email = "student@campusflow.local";

    if (token.startsWith("local:")) {
      const [, rolePart, emailPart] = token.split(":");
      const normalizedRole = (rolePart ?? "").toUpperCase();
      if (!LOCAL_ROLES.has(normalizedRole)) throw unauthorized("Unknown local role");
      role = normalizedRole as UserRole;
      if (emailPart && emailPart.includes("@")) email = emailPart.toLowerCase();
    } else if (token.startsWith(LOCAL_TOKEN_PREFIX)) {
      const suffix = token.slice(LOCAL_TOKEN_PREFIX.length).toLowerCase();
      const normalizedRole = suffix.toUpperCase();
      if (!LOCAL_ROLES.has(normalizedRole)) throw unauthorized("Unknown local role");
      role = normalizedRole as UserRole;
      email = `${suffix}@campusflow.local`;
    } else {
      throw unauthorized("Invalid local development token");
    }

    const sub = `local-${role.toLowerCase()}-${email}`;
    return {
      sub,
      email,
      emailVerified: true,
      tokenUse: "access",
      issuer: "local-dev",
      clientId: "local-dev",
      groups: [role],
      rawClaims: { name: role === UserRole.STUDENT ? "Local Student" : role === UserRole.TPO ? "Local TPO" : "Local Recruiter" },
    };
  }
}

export function createDevAwareVerifier(input: {
  dynamoMode: boolean;
  createCognitoVerifier: () => JwtVerifier;
}): JwtVerifier {
  if (!input.dynamoMode) return new LocalDevJwtVerifier();
  return input.createCognitoVerifier();
}
