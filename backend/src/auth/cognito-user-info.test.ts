import { afterEach, describe, expect, it, vi } from "vitest";
import { CognitoUserInfoResolver } from "./cognito-user-info";
import type { AuthenticatedIdentity } from "./context";

function identity(overrides: Partial<AuthenticatedIdentity> = {}): AuthenticatedIdentity {
  return {
    sub: "sub-1",
    tokenUse: "access",
    issuer: "https://cognito-idp.ap-southeast-2.amazonaws.com/ap-southeast-2_test",
    clientId: "client-1",
    groups: [],
    rawClaims: {},
    accessToken: "access-token-1",
    ...overrides,
  };
}

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, status: ok ? 200 : 400, json: async () => body } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("CognitoUserInfoResolver", () => {
  it("reads the verified email from Cognito GetUser with the access token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        UserAttributes: [
          { Name: "sub", Value: "sub-1" },
          { Name: "email", Value: " Student@College.edu " },
          { Name: "email_verified", Value: "true" },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const resolver = new CognitoUserInfoResolver("ap-southeast-2");
    await expect(resolver.resolveEmail(identity())).resolves.toBe("student@college.edu");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe("https://cognito-idp.ap-southeast-2.amazonaws.com/");
    expect(init.headers["X-Amz-Target"]).toBe("AWSCognitoIdentityProviderService.GetUser");
    expect(JSON.parse(String(init.body))).toEqual({ AccessToken: "access-token-1" });
  });

  it("refuses an email Cognito has not verified", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          UserAttributes: [
            { Name: "sub", Value: "sub-1" },
            { Name: "email", Value: "student@college.edu" },
            { Name: "email_verified", Value: "false" },
          ],
        }),
      ),
    );
    const resolver = new CognitoUserInfoResolver("ap-southeast-2");
    await expect(resolver.resolveEmail(identity())).resolves.toBeUndefined();
  });

  it("refuses when the directory subject differs from the verified token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          UserAttributes: [
            { Name: "sub", Value: "someone-else" },
            { Name: "email", Value: "other@college.edu" },
            { Name: "email_verified", Value: "true" },
          ],
        }),
      ),
    );
    const resolver = new CognitoUserInfoResolver("ap-southeast-2");
    await expect(resolver.resolveEmail(identity())).resolves.toBeUndefined();
  });

  it("returns undefined for ID tokens without calling Cognito", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const resolver = new CognitoUserInfoResolver("ap-southeast-2");
    await expect(resolver.resolveEmail(identity({ tokenUse: "id", accessToken: undefined }))).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns undefined when Cognito rejects the token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ __type: "NotAuthorizedException", message: "denied" }, false)),
    );
    const resolver = new CognitoUserInfoResolver("ap-southeast-2");
    await expect(resolver.resolveEmail(identity())).resolves.toBeUndefined();
  });
});
