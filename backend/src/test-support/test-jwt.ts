import { UserRole } from "@campusflow/contracts";
import type { AuthenticatedIdentity } from "../auth/context";
import type { JwtVerifier } from "../auth/jwt";
import { unauthorized } from "../lib/errors";

/**
 * TEST ONLY — never import this from production handler/service code and never
 * bundle it into a deployed Lambda. This fixture lets the test suite inject
 * identities without a live Cognito User Pool.
 *
 * Accepted forms:
 *   Bearer test:<ROLE>:<email>   (primary, e.g. Bearer test:STUDENT:student@campusflow.local)
 *   Bearer test-<role>           (short convenience form for RBAC tests)
 *
 * The derived `sub` is deterministic so tests can look users up by cognitoSub.
 */
const TEST_ROLES = new Set<string>(Object.values(UserRole));

export function testUserSub(role: UserRole, email: string): string {
  return `test-${role.toLowerCase()}-${email.trim().toLowerCase()}`;
}

export function testToken(role: UserRole, email: string): string {
  return `test:${role}:${email}`;
}

export class TestJwtVerifier implements JwtVerifier {
  async verifyAuthorizationHeader(authorizationHeader: string | undefined): Promise<AuthenticatedIdentity> {
    if (!authorizationHeader) throw unauthorized("Missing Authorization header");
    const [scheme, token, ...rest] = authorizationHeader.trim().split(/\s+/);
    if (!scheme || scheme.toLowerCase() !== "bearer" || !token || rest.length > 0) {
      throw unauthorized("Authorization header must use Bearer token");
    }

    let role: UserRole;
    let email: string;

    if (token.startsWith("test:")) {
      const [, rolePart, emailPart] = token.split(":");
      const normalizedRole = (rolePart ?? "").toUpperCase();
      if (!TEST_ROLES.has(normalizedRole)) throw unauthorized("Unknown test role");
      role = normalizedRole as UserRole;
      email = (emailPart ?? "").trim().toLowerCase();
      if (!email.includes("@")) throw unauthorized("Invalid test email");
    } else if (token.startsWith("test-")) {
      const normalizedRole = token.slice("test-".length).toUpperCase();
      if (!TEST_ROLES.has(normalizedRole)) throw unauthorized("Unknown test role");
      role = normalizedRole as UserRole;
      email = `${role.toLowerCase()}@campusflow.local`;
    } else {
      throw unauthorized("Invalid test token");
    }

    return {
      sub: testUserSub(role, email),
      email,
      emailVerified: true,
      tokenUse: "access",
      issuer: "test-only",
      clientId: "test-only",
      groups: [role],
      rawClaims: {
        name: role === UserRole.STUDENT ? "Test Student" : role === UserRole.TPO ? "Test TPO" : "Test Recruiter",
      },
    };
  }
}
