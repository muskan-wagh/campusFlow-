import { beforeEach, describe, expect, it } from "vitest";
import { meHandler, _resetAuthHandlerState, _setAuthHandlerState } from "./me";
import { InMemoryUserRepository } from "../repositories/user-repository";
import { UserService } from "../services/user-service";
import type { JwtVerifier } from "../auth/jwt";
import type { AuthenticatedIdentity } from "../auth/context";
import { UserRole } from "@campusflow/contracts";

function makeEvent(method: string, headers: Record<string, string> = {}, body?: unknown) {
  return {
    headers,
    body: body ? JSON.stringify(body) : undefined,
    requestContext: { requestId: "req-test", stage: "test", http: { method, path: "/v1/me" } },
  };
}

const ctx = { requestId: "req-test", stage: "test", method: "GET", path: "/v1/me" };

class FakeVerifier implements JwtVerifier {
  constructor(private identity: AuthenticatedIdentity | null, private err?: Error) {}
  async verifyAuthorizationHeader() {
    if (this.err) throw this.err;
    if (!this.identity) throw new Error("no identity");
    return this.identity;
  }
}

const identity: AuthenticatedIdentity = {
  sub: "sub-123",
  email: "student@example.edu",
  emailVerified: true,
  tokenUse: "id",
  issuer: "https://cognito-idp.ap-southeast-2.amazonaws.com/ap-southeast-2_test",
  clientId: "client1",
  groups: [],
  rawClaims: { sub: "sub-123", email: "student@example.edu" },
};

describe("meHandler", () => {
  beforeEach(() => {
    _resetAuthHandlerState();
  });

  it("returns 401 when token is missing/invalid (verifier throws)", async () => {
    const repo = new InMemoryUserRepository();
    _setAuthHandlerState({
      service: new UserService(repo),
      verifier: new FakeVerifier(null, Object.assign(new Error("Missing Authorization header"), { statusCode: 401, code: "UNAUTHORIZED" })),
    });

    await expect(meHandler(makeEvent("GET", {}), ctx)).rejects.toMatchObject({ statusCode: 401 });
  });

  it("auto-provisions a new student user on first authenticated call", async () => {
    const repo = new InMemoryUserRepository();
    _setAuthHandlerState({ service: new UserService(repo), verifier: new FakeVerifier(identity) });

    const res = await meHandler(makeEvent("GET", { authorization: "Bearer test" }), ctx);
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.user.email).toBe("student@example.edu");
    expect(body.user.role).toBe("STUDENT");
    expect(body.studentProfile.profileExists).toBe(true);
    expect(body.studentProfile.completionPercentage).toBe(0);
  });

  it("keeps an admin-provisioned TPO role when the token has no privileged group", async () => {
    const repo = new InMemoryUserRepository();
    await repo.createUserIfMissing({ cognitoSub: identity.sub!, email: identity.email!, role: UserRole.TPO });
    _setAuthHandlerState({ service: new UserService(repo), verifier: new FakeVerifier(identity) });

    const res = await meHandler(makeEvent("GET", { authorization: "Bearer test" }), ctx);
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).user.role).toBe("TPO");
  });

  it("lets a privileged Cognito group promote an existing student", async () => {
    const repo = new InMemoryUserRepository();
    await repo.createUserIfMissing({ cognitoSub: identity.sub!, email: identity.email!, role: UserRole.STUDENT });
    const promoted = { ...identity, groups: ["RECRUITER"] };
    _setAuthHandlerState({ service: new UserService(repo), verifier: new FakeVerifier(promoted) });

    const res = await meHandler(makeEvent("GET", { authorization: "Bearer test" }), ctx);
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).user.role).toBe("RECRUITER");
  });

  it("does not duplicate user on repeat calls (same cognito sub)", async () => {
    const repo = new InMemoryUserRepository();
    _setAuthHandlerState({ service: new UserService(repo), verifier: new FakeVerifier(identity) });

    const res1 = await meHandler(makeEvent("GET", { authorization: "Bearer test" }), ctx);
    const res2 = await meHandler(makeEvent("GET", { authorization: "Bearer test" }), ctx);
    const b1 = JSON.parse(res1.body);
    const b2 = JSON.parse(res2.body);
    expect(b1.user.userId).toBe(b2.user.userId);
  });

  it("updates own basic profile fields", async () => {
    const repo = new InMemoryUserRepository();
    _setAuthHandlerState({ service: new UserService(repo), verifier: new FakeVerifier(identity) });

    await meHandler(makeEvent("GET", { authorization: "Bearer test" }), ctx);
    const res = await meHandler(makeEvent("PATCH", { authorization: "Bearer test" }, { name: "Mahi", phone: "+919999999999" }), { ...ctx, method: "PATCH" });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.user.name).toBe("Mahi");
    expect(body.user.phone).toBe("+919999999999");
  });

  it("rejects invalid patch payload", async () => {
    const repo = new InMemoryUserRepository();
    _setAuthHandlerState({ service: new UserService(repo), verifier: new FakeVerifier(identity) });

    await meHandler(makeEvent("GET", { authorization: "Bearer test" }), ctx);
    await expect(
      meHandler(makeEvent("PATCH", { authorization: "Bearer test" }, { phone: "bad" }), { ...ctx, method: "PATCH" }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});
