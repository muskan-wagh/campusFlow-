import { beforeEach, describe, expect, it } from "vitest";
import { UserRole } from "@campusflow/contracts";
import type { ApiGatewayHttpEvent } from "../lib/http";
import type { CoreServices } from "../services/core-services";
import { createTestCore } from "../test-support/core";
import { _resetCoreApiState, _setCoreApiState, handler as coreLambda } from "../handlers/core-api";
import { TestJwtVerifier, testToken, testUserSub } from "../test-support/test-jwt";
import { UserService } from "../services/user-service";

const ROLES = [UserRole.STUDENT, UserRole.TPO, UserRole.RECRUITER] as const;

function tokenFor(role: UserRole, email: string): string {
  return testToken(role, email);
}

async function call(
  token: string | undefined,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: any }> {
  const event: ApiGatewayHttpEvent = {
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      "content-type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    requestContext: { requestId: "req-test", stage: "test", http: { method, path } },
  };
  const result = await coreLambda(event);
  return { status: result.statusCode, body: JSON.parse(result.body) };
}

async function makeCore(): Promise<CoreServices> {
  const core = await createTestCore();
  _setCoreApiState({ services: core.services, verifier: core.verifier });
  return core.services;
}

describe("POST /v1/auth/validate-role", () => {
  beforeEach(() => {
    _resetCoreApiState();
  });

  it("requires authentication", async () => {
    await makeCore();
    const res = await call(undefined, "POST", "/v1/auth/validate-role", { role: "STUDENT" });
    expect(res.status).toBe(401);
  });

  for (const role of ROLES) {
    it(`accepts the correct server-side role for ${role}`, async () => {
      await makeCore();
      const email = `${role.toLowerCase()}@campusflow.local`;
      const res = await call(tokenFor(role, email), "POST", "/v1/auth/validate-role", { role });
      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.role).toBe(role);
    });
  }

  // Cross-role attempts: a user cannot sign in / claim a role they do not hold.
  for (const actual of ROLES) {
    for (const requested of ROLES) {
      if (actual === requested) continue;
      it(`rejects ${actual} claiming ${requested}`, async () => {
        await makeCore();
        const email = `${actual.toLowerCase()}@campusflow.local`;
        const res = await call(tokenFor(actual, email), "POST", "/v1/auth/validate-role", { role: requested });
        expect(res.status).toBe(403);
      });
    }
  }

  it("rejects an unknown role value", async () => {
    await makeCore();
    const res = await call(tokenFor(UserRole.STUDENT, "s@campusflow.local"), "POST", "/v1/auth/validate-role", { role: "ADMIN" });
    expect(res.status).toBe(400);
  });

  it("rejects a missing role", async () => {
    await makeCore();
    const res = await call(tokenFor(UserRole.STUDENT, "s@campusflow.local"), "POST", "/v1/auth/validate-role", {});
    expect(res.status).toBe(400);
  });

  it("rejects a non-string role", async () => {
    await makeCore();
    const res = await call(tokenFor(UserRole.STUDENT, "s@campusflow.local"), "POST", "/v1/auth/validate-role", { role: 1 });
    expect(res.status).toBe(400);
  });

  it("never grants the claimed role: a rejected claim leaves the account role unchanged", async () => {
    const services = await makeCore();
    const token = tokenFor(UserRole.STUDENT, "student@campusflow.local");

    const rejected = await call(token, "POST", "/v1/auth/validate-role", { role: "TPO" });
    expect(rejected.status).toBe(403);

    // The client's claim must not mutate the authoritative user record.
    const user = await services.users.getByCognitoSub(testUserSub(UserRole.STUDENT, "student@campusflow.local"));
    expect(user?.role).toBe("STUDENT");

    const accepted = await call(token, "POST", "/v1/auth/validate-role", { role: "STUDENT" });
    expect(accepted.status).toBe(200);
    expect(accepted.body.role).toBe("STUDENT");
  });

  it("rejects an inactive user", async () => {
    const core = await createTestCore();
    _setCoreApiState({ services: core.services, verifier: core.verifier });
    const verifier = new TestJwtVerifier();
    const identity = await verifier.verifyAuthorizationHeader(`Bearer ${tokenFor(UserRole.TPO, "tpo@campusflow.local")}`);
    const svc = new UserService(core.services.users);
    const { user } = await svc.authenticateAndProvision(identity);
    await core.services.users.updateUserAdmin(user.userId, { status: "INACTIVE" });

    const res = await call(tokenFor(UserRole.TPO, "tpo@campusflow.local"), "POST", "/v1/auth/validate-role", { role: "TPO" });
    expect(res.status).toBe(403);
  });
});
