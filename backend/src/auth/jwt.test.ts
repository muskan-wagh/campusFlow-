import { beforeEach, describe, expect, it, vi } from "vitest";

const { jwtVerify, createRemoteJWKSet } = vi.hoisted(() => ({
  jwtVerify: vi.fn(),
  createRemoteJWKSet: vi.fn((url: URL) => ({ url })),
}));
vi.mock("jose", () => ({ createRemoteJWKSet, jwtVerify }));

import { CognitoJwtVerifier } from "./jwt";

const ISSUER = "https://cognito-idp.ap-southeast-2.amazonaws.com/ap-southeast-2_zw9E6Z13B";
const config = { cognitoIssuer: ISSUER, cognitoClientIds: ["web-client", "mobile-client"] };

function verifier() {
  return new CognitoJwtVerifier(config);
}

beforeEach(() => {
  jwtVerify.mockReset();
  createRemoteJWKSet.mockClear();
});

describe("CognitoJwtVerifier", () => {
  it("loads the JWKS from the pinned issuer", () => {
    verifier();
    expect(String(createRemoteJWKSet.mock.calls[0][0])).toBe(`${ISSUER}/.well-known/jwks.json`);
  });

  it("accepts a valid access token and maps the claims", async () => {
    jwtVerify.mockResolvedValue({
      payload: {
        sub: "sub-1",
        token_use: "access",
        client_id: "web-client",
        email: "TPO@Example.edu",
        email_verified: true,
        "cognito:groups": ["TPO"],
      },
    });
    const identity = await verifier().verifyAuthorizationHeader("Bearer token-1");
    expect(jwtVerify).toHaveBeenCalledWith("token-1", expect.anything(), { issuer: ISSUER });
    expect(identity).toMatchObject({
      sub: "sub-1",
      tokenUse: "access",
      clientId: "web-client",
      email: "tpo@example.edu",
      emailVerified: true,
      groups: ["TPO"],
      issuer: ISSUER,
    });
  });

  it("accepts an id token and checks its audience as the client id", async () => {
    jwtVerify.mockResolvedValue({
      payload: { sub: "sub-2", token_use: "id", aud: "mobile-client", "cognito:groups": "RECRUITER" },
    });
    const identity = await verifier().verifyAuthorizationHeader("Bearer token-2");
    expect(identity).toMatchObject({ clientId: "mobile-client", tokenUse: "id", groups: ["RECRUITER"] });
  });

  it("rejects a token from a different client", async () => {
    jwtVerify.mockResolvedValue({ payload: { sub: "sub-3", token_use: "access", client_id: "other-client" } });
    await expect(verifier().verifyAuthorizationHeader("Bearer token-3")).rejects.toMatchObject({ statusCode: 401 });
  });

  it("rejects an unsupported token_use", async () => {
    jwtVerify.mockResolvedValue({ payload: { sub: "sub-4", token_use: "refresh", client_id: "web-client" } });
    await expect(verifier().verifyAuthorizationHeader("Bearer token-4")).rejects.toMatchObject({ statusCode: 401 });
  });

  it("rejects a token without a subject", async () => {
    jwtVerify.mockResolvedValue({ payload: { token_use: "access", client_id: "web-client" } });
    await expect(verifier().verifyAuthorizationHeader("Bearer token-5")).rejects.toMatchObject({ statusCode: 401 });
  });

  it("rejects an invalid or expired signature", async () => {
    jwtVerify.mockRejectedValue(new Error("signature verification failed"));
    await expect(verifier().verifyAuthorizationHeader("Bearer token-6")).rejects.toMatchObject({ statusCode: 401 });
  });

  it("defaults unknown groups to an empty list", async () => {
    jwtVerify.mockResolvedValue({ payload: { sub: "sub-7", token_use: "access", client_id: "web-client" } });
    const identity = await verifier().verifyAuthorizationHeader("Bearer token-7");
    expect(identity.groups).toEqual([]);
  });
});
