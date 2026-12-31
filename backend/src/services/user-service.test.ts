import { describe, expect, it, vi } from "vitest";
import { UserRole } from "@campusflow/contracts";
import type { AuthenticatedIdentity } from "../auth/context";
import { InMemoryUserRepository } from "../repositories/user-repository";
import { UserService } from "./user-service";

function identity(overrides: Partial<AuthenticatedIdentity> = {}): AuthenticatedIdentity {
  return {
    sub: "sub-9",
    tokenUse: "access",
    issuer: "https://cognito-idp.ap-southeast-2.amazonaws.com/ap-southeast-2_test",
    clientId: "client-1",
    groups: [],
    rawClaims: {},
    accessToken: "access-token-9",
    ...overrides,
  };
}

describe("UserService.authenticateAndProvision email resolution", () => {
  it("persists the Cognito-resolved email when the access token has no email claim", async () => {
    const repo = new InMemoryUserRepository();
    const resolver = { resolveEmail: vi.fn(async () => "student@college.edu") };
    const service = new UserService(repo, undefined, resolver);

    const ctx = await service.authenticateAndProvision(identity());

    expect(ctx.user.email).toBe("student@college.edu");
    expect((await repo.getByCognitoSub("sub-9"))?.email).toBe("student@college.edu");
    expect(resolver.resolveEmail).toHaveBeenCalledTimes(1);
  });

  it("never trusts an email supplied only in client-controllable raw claims", async () => {
    const service = new UserService(new InMemoryUserRepository());

    const ctx = await service.authenticateAndProvision(
      identity({ rawClaims: { email: "attacker@evil.test" } }),
    );

    expect(ctx.user.email).toBe("sub-9@unknown.local");
  });

  it("does not call the resolver when the verified token already carries an email", async () => {
    const resolver = { resolveEmail: vi.fn(async () => "other@college.edu") };
    const service = new UserService(new InMemoryUserRepository(), undefined, resolver);

    const ctx = await service.authenticateAndProvision(identity({ email: "student@college.edu" }));

    expect(ctx.user.email).toBe("student@college.edu");
    expect(resolver.resolveEmail).not.toHaveBeenCalled();
  });

  it("reuses the persisted email for an existing user instead of re-resolving", async () => {
    const repo = new InMemoryUserRepository();
    await repo.createUserIfMissing({ cognitoSub: "sub-9", email: "old@college.edu", role: UserRole.STUDENT });
    const resolver = { resolveEmail: vi.fn(async () => "new@college.edu") };
    const service = new UserService(repo, undefined, resolver);

    const ctx = await service.authenticateAndProvision(identity());

    expect(ctx.user.email).toBe("old@college.edu");
    expect(resolver.resolveEmail).not.toHaveBeenCalled();
  });

  it("falls back safely when the Cognito lookup fails", async () => {
    const resolver = {
      resolveEmail: vi.fn(async () => {
        throw new Error("cognito unavailable");
      }),
    };
    const service = new UserService(new InMemoryUserRepository(), undefined, resolver);

    const ctx = await service.authenticateAndProvision(identity());

    expect(ctx.user.email).toBe("sub-9@unknown.local");
    expect(ctx.user.role).toBe("STUDENT");
  });

  it("still grants roles only from trusted Cognito groups", async () => {
    const service = new UserService(new InMemoryUserRepository());

    const elevated = await service.authenticateAndProvision(identity({ groups: ["TPO"] }));
    const defaulted = await service.authenticateAndProvision(identity({ sub: "sub-10" }));

    expect(elevated.user.role).toBe("TPO");
    expect(defaulted.user.role).toBe("STUDENT");
  });
});
