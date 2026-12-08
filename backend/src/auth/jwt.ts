import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { AppConfig } from "../lib/config";
import { unauthorized } from "../lib/errors";
import type { AuthenticatedIdentity } from "./context";

export interface JwtVerifier {
  verifyAuthorizationHeader(authorizationHeader: string | undefined): Promise<AuthenticatedIdentity>;
}

interface CognitoJwtPayload extends JWTPayload {
  token_use?: string;
  client_id?: string;
  email?: string;
  email_verified?: boolean;
  "cognito:groups"?: string[] | string;
  username?: string;
}

export class CognitoJwtVerifier implements JwtVerifier {
  private readonly jwks;
  private readonly issuer: string;
  private readonly clientIds: Set<string>;

  constructor(config: Pick<AppConfig, "cognitoIssuer" | "cognitoClientIds">) {
    if (!config.cognitoIssuer) {
      throw new Error("COGNITO_JWT_ISSUER or COGNITO_USER_POOL_ID is required");
    }
    this.issuer = config.cognitoIssuer;
    this.clientIds = new Set(config.cognitoClientIds.filter(Boolean));
    this.jwks = createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`));
  }

  async verifyAuthorizationHeader(authorizationHeader: string | undefined): Promise<AuthenticatedIdentity> {
    const token = extractBearerToken(authorizationHeader);
    let payload: CognitoJwtPayload;
    try {
      const verified = await jwtVerify(token, this.jwks, { issuer: this.issuer });
      payload = verified.payload as CognitoJwtPayload;
    } catch {
      throw unauthorized("Invalid or expired token");
    }

    const tokenUse = payload.token_use;
    if (tokenUse !== "id" && tokenUse !== "access") {
      throw unauthorized("Invalid token type");
    }

    const clientId = typeof payload.client_id === "string" ? payload.client_id : typeof payload.aud === "string" ? payload.aud : undefined;
    if (this.clientIds.size > 0) {
      if (!clientId || !this.clientIds.has(clientId)) {
        throw unauthorized("Token client is not allowed");
      }
    }

    const sub = payload.sub;
    if (!sub) {
      throw unauthorized("Token subject is missing");
    }

    const groups = normalizeGroups(payload["cognito:groups"]);

    return {
      sub,
      email: typeof payload.email === "string" ? payload.email.toLowerCase() : undefined,
      emailVerified: typeof payload.email_verified === "boolean" ? payload.email_verified : undefined,
      tokenUse,
      issuer: this.issuer,
      clientId,
      groups,
      rawClaims: payload as Record<string, unknown>,
      // GetUser only accepts access tokens; ID tokens already carry email.
      accessToken: tokenUse === "access" ? token : undefined,
    };
  }
}

export function extractBearerToken(authorizationHeader: string | undefined): string {
  if (!authorizationHeader) {
    throw unauthorized("Missing Authorization header");
  }
  const [scheme, token, ...rest] = authorizationHeader.trim().split(/\s+/);
  if (!scheme || !token || rest.length > 0 || scheme.toLowerCase() !== "bearer") {
    throw unauthorized("Authorization header must use Bearer token");
  }
  return token;
}

function normalizeGroups(value: string[] | string | undefined): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string");
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}
