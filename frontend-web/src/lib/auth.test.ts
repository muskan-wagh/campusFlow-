import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearPendingAuth,
  confirmEmailOtp,
  confirmLocalOtp,
  confirmSignUpAndSignIn,
  friendlyAuthError,
  getCognitoConfig,
  getLocalPendingAuth,
  getPendingAuth,
  getTokens,
  getValidAccessToken,
  isCognitoConfigured,
  isLocalDevAuthEnabled,
  isLocalOtpEnabled,
  refreshTokens,
  signOut,
  startEmailOtpSignIn,
  startLocalOtpSignIn,
  storePendingAuth,
  storeTokens,
} from "./auth";

const CLIENT = "4b8civ9f1e403i2ntprfq73r5v";

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, status: ok ? 200 : 400, json: async () => body } as unknown as Response;
}

function fetchMock() {
  const mock = vi.fn();
  vi.stubGlobal("fetch", mock);
  return mock;
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID = CLIENT;
  process.env.NEXT_PUBLIC_COGNITO_REGION = "ap-southeast-2";
  delete process.env.NEXT_PUBLIC_LOCAL_OTP_ENABLED;
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID;
  delete process.env.NEXT_PUBLIC_COGNITO_REGION;
  delete process.env.NEXT_PUBLIC_LOCAL_OTP_ENABLED;
});

describe("Cognito configuration", () => {
  it("defaults to the Sydney region", () => {
    delete process.env.NEXT_PUBLIC_COGNITO_REGION;
    expect(getCognitoConfig()).toEqual({ region: "ap-southeast-2", clientId: CLIENT });
  });

  it("reports Cognito configured vs local-dev fallback", () => {
    expect(isCognitoConfigured()).toBe(true);
    expect(isLocalDevAuthEnabled()).toBe(false);
    delete process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID;
    expect(isCognitoConfigured()).toBe(false);
    expect(isLocalDevAuthEnabled()).toBe(true);
  });
});

describe("email OTP sign-in", () => {
  it("probes with SignUp, then starts USER_AUTH for an existing user", async () => {
    const fetch = fetchMock()
      .mockResolvedValueOnce(jsonResponse({ __type: "UsernameExistsException", message: "User already exists" }, false))
      .mockResolvedValueOnce(jsonResponse({ Session: "s1", ChallengeName: "EMAIL_OTP" }));

    await expect(startEmailOtpSignIn(" Student@Example.edu ")).resolves.toEqual({ session: "s1", challenge: "EMAIL_OTP" });

    expect(fetch).toHaveBeenCalledTimes(2);
    const [url, signUpInit] = fetch.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe("https://cognito-idp.ap-southeast-2.amazonaws.com/");
    expect(signUpInit.headers["X-Amz-Target"]).toBe("AWSCognitoIdentityProviderService.SignUp");
    const init = fetch.mock.calls[1][1] as RequestInit & { headers: Record<string, string> };
    expect(init.headers["X-Amz-Target"]).toBe("AWSCognitoIdentityProviderService.InitiateAuth");
    expect(JSON.parse(String(init.body))).toMatchObject({
      AuthFlow: "USER_AUTH",
      ClientId: CLIENT,
      AuthParameters: { USERNAME: "student@example.edu", PREFERRED_CHALLENGE: "EMAIL_OTP" },
    });
  });

  it("self-registers an unknown email via SignUp and asks for the sign-up code", async () => {
    if (!globalThis.crypto?.randomUUID) {
      vi.stubGlobal("crypto", { randomUUID: () => "00000000-0000-4000-8000-000000000000" });
    }
    const fetch = fetchMock().mockResolvedValueOnce(
      jsonResponse({
        UserConfirmed: false,
        UserSub: "sub-new",
        Session: "signup-session",
        CodeDeliveryDetails: { AttributeName: "email", DeliveryMedium: "EMAIL", Destination: "n***@e***" },
      }),
    );

    await expect(startEmailOtpSignIn("new@example.edu")).resolves.toEqual({
      session: "",
      challenge: "CONFIRM_SIGN_UP",
      destination: "n***@e***",
    });

    // No InitiateAuth: an UNCONFIRMED user cannot start an OTP challenge.
    expect(fetch).toHaveBeenCalledTimes(1);
    const signUpInit = fetch.mock.calls[0][1] as RequestInit & { headers: Record<string, string> };
    expect(signUpInit.headers["X-Amz-Target"]).toBe("AWSCognitoIdentityProviderService.SignUp");
    expect(JSON.parse(String(signUpInit.body))).toMatchObject({
      ClientId: CLIENT,
      Username: "new@example.edu",
      UserAttributes: [{ Name: "email", Value: "new@example.edu" }],
    });
  });

  it("asks for the confirmation code when an existing account is unconfirmed", async () => {
    const fetch = fetchMock()
      .mockResolvedValueOnce(jsonResponse({ __type: "UsernameExistsException", message: "User already exists" }, false))
      .mockResolvedValueOnce(
        jsonResponse({ __type: "UserNotConfirmedException", message: "User is not confirmed." }, false),
      )
      .mockResolvedValueOnce(jsonResponse({ CodeDeliveryDetails: { Destination: "u***@e***" } }));

    await expect(startEmailOtpSignIn("unconfirmed@example.edu")).resolves.toEqual({
      session: "",
      challenge: "CONFIRM_SIGN_UP",
      destination: "u***@e***",
    });

    const init = fetch.mock.calls[2][1] as RequestInit & { headers: Record<string, string> };
    expect(init.headers["X-Amz-Target"]).toBe("AWSCognitoIdentityProviderService.ResendConfirmationCode");
    expect(JSON.parse(String(init.body))).toEqual({ ClientId: CLIENT, Username: "unconfirmed@example.edu" });
  });

  it("exchanges the sign-up confirmation session for tokens", async () => {
    const fetch = fetchMock()
      .mockResolvedValueOnce(jsonResponse({ Session: "confirm-session" }))
      .mockResolvedValueOnce(
        jsonResponse({
          AuthenticationResult: { AccessToken: "access", IdToken: "id", RefreshToken: "refresh", ExpiresIn: 3600 },
        }),
      );

    await expect(confirmSignUpAndSignIn("new@example.edu", " 123456 ")).resolves.toEqual({
      next: "signed-in",
    });

    const confirmInit = fetch.mock.calls[0][1] as RequestInit & { headers: Record<string, string> };
    expect(confirmInit.headers["X-Amz-Target"]).toBe("AWSCognitoIdentityProviderService.ConfirmSignUp");
    expect(JSON.parse(String(confirmInit.body))).toEqual({
      ClientId: CLIENT,
      Username: "new@example.edu",
      ConfirmationCode: "123456",
    });

    const initiateInit = fetch.mock.calls[1][1] as RequestInit & { headers: Record<string, string> };
    expect(initiateInit.headers["X-Amz-Target"]).toBe("AWSCognitoIdentityProviderService.InitiateAuth");
    expect(JSON.parse(String(initiateInit.body))).toEqual({
      AuthFlow: "USER_AUTH",
      ClientId: CLIENT,
      Session: "confirm-session",
      AuthParameters: { USERNAME: "new@example.edu" },
    });
    expect(getTokens()?.accessToken).toBe("access");
    expect(getPendingAuth()).toBeNull();
  });

  it("requests a fresh OTP when confirmation returns no sign-in session", async () => {
    const fetch = fetchMock()
      .mockResolvedValueOnce(jsonResponse({}))
      .mockResolvedValueOnce(jsonResponse({ Session: "otp-session", ChallengeName: "EMAIL_OTP" }));

    await expect(confirmSignUpAndSignIn("new@example.edu", "123456")).resolves.toEqual({
      next: "email-otp",
      session: "otp-session",
    });

    const initiateInit = fetch.mock.calls[1][1] as RequestInit;
    expect(JSON.parse(String(initiateInit.body))).toMatchObject({
      AuthFlow: "USER_AUTH",
      AuthParameters: { USERNAME: "new@example.edu", PREFERRED_CHALLENGE: "EMAIL_OTP" },
    });
  });

  it("starts a real sign-in when the account was already confirmed", async () => {
    const fetch = fetchMock()
      .mockResolvedValueOnce(
        jsonResponse(
          { __type: "NotAuthorizedException", message: "User cannot be confirmed. Current status is CONFIRMED" },
          false,
        ),
      )
      .mockResolvedValueOnce(jsonResponse({ Session: "otp-session", ChallengeName: "EMAIL_OTP" }));

    await expect(confirmSignUpAndSignIn("new@example.edu", "123456")).resolves.toEqual({
      next: "email-otp",
      session: "otp-session",
    });

    expect(fetch).toHaveBeenCalledTimes(2);
    const initiateInit = fetch.mock.calls[1][1] as RequestInit;
    expect(JSON.parse(String(initiateInit.body))).toMatchObject({
      AuthFlow: "USER_AUTH",
      AuthParameters: { USERNAME: "new@example.edu", PREFERRED_CHALLENGE: "EMAIL_OTP" },
    });
  });

  it("does not self-register on other Cognito errors", async () => {
    const fetch = fetchMock().mockResolvedValue(
      jsonResponse({ __type: "NotAuthorizedException", message: "Not authorized" }, false),
    );
    await expect(startEmailOtpSignIn("blocked@example.edu")).rejects.toMatchObject({ code: "NotAuthorizedException" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("confirms the OTP, stores the tokens and clears the pending session", async () => {
    storePendingAuth("student@example.edu", "s1");
    fetchMock().mockResolvedValue(
      jsonResponse({
        AuthenticationResult: { AccessToken: "access", IdToken: "id", RefreshToken: "refresh", ExpiresIn: 3600 },
      }),
    );

    const tokens = await confirmEmailOtp("student@example.edu", "s1", " 123456 ");

    expect(tokens.accessToken).toBe("access");
    expect(getTokens()?.refreshToken).toBe("refresh");
    expect(getPendingAuth()).toBeNull();
  });

  it("rejects when Cognito returns no tokens", async () => {
    fetchMock().mockResolvedValue(jsonResponse({ AuthenticationResult: {} }));
    await expect(confirmEmailOtp("student@example.edu", "s1", "123456")).rejects.toThrow(/did not return tokens/);
    expect(getTokens()).toBeNull();
  });
});

describe("local OTP fallback", () => {
  it("is opt-in through NEXT_PUBLIC_LOCAL_OTP_ENABLED", () => {
    expect(isLocalOtpEnabled()).toBe(false);
    process.env.NEXT_PUBLIC_LOCAL_OTP_ENABLED = "true";
    expect(isLocalOtpEnabled()).toBe(true);
  });

  it("requests a code and stores the pending local challenge", async () => {
    process.env.NEXT_PUBLIC_LOCAL_OTP_ENABLED = "true";
    const fetch = fetchMock().mockResolvedValue(
      jsonResponse({
        email: "student@example.edu",
        role: "STUDENT",
        code: "123456",
        expiresAt: Date.now() + 300_000,
      }),
    );

    const pending = await startLocalOtpSignIn(" Student@Example.edu ", "STUDENT");

    expect(pending).toMatchObject({ email: "student@example.edu", role: "STUDENT", devCode: "123456" });
    expect(getLocalPendingAuth()).toMatchObject({ email: "student@example.edu", role: "STUDENT", devCode: "123456" });
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:4000/v1/auth/local/request-otp");
    expect(JSON.parse(String(init.body))).toEqual({ email: "student@example.edu", role: "STUDENT" });
  });

  it("verifies the code, stores a local token and clears pending auth", async () => {
    process.env.NEXT_PUBLIC_LOCAL_OTP_ENABLED = "true";
    fetchMock()
      .mockResolvedValueOnce(
        jsonResponse({
          email: "tpo@example.edu",
          role: "TPO",
          code: "654321",
          expiresAt: Date.now() + 300_000,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          accessToken: "local:TPO:tpo@example.edu",
          idToken: "local:TPO:tpo@example.edu",
          expiresAt: Date.now() + 3_600_000,
          role: "TPO",
          email: "tpo@example.edu",
        }),
      );

    await startLocalOtpSignIn("tpo@example.edu", "TPO");
    const tokens = await confirmLocalOtp("tpo@example.edu", "654321");

    expect(tokens).toMatchObject({
      localDev: true,
      role: "TPO",
      accessToken: "local:TPO:tpo@example.edu",
    });
    expect(getTokens()?.localDev).toBe(true);
    expect(getLocalPendingAuth()).toBeNull();
  });

  it("surfaces local backend errors", async () => {
    process.env.NEXT_PUBLIC_LOCAL_OTP_ENABLED = "true";
    fetchMock().mockResolvedValue(
      jsonResponse({ error: { code: "VALIDATION_ERROR", message: "Incorrect local OTP." } }, false),
    );

    await expect(confirmLocalOtp("student@example.edu", "000000")).rejects.toThrow("Incorrect local OTP.");
  });
});

describe("session lifecycle", () => {
  it("keeps the pending challenge, including a session-less sign-up confirmation", () => {
    storePendingAuth("new@example.edu", "", "STUDENT", "CONFIRM_SIGN_UP");
    expect(getPendingAuth()).toEqual({
      email: "new@example.edu",
      session: "",
      role: "STUDENT",
      challenge: "CONFIRM_SIGN_UP",
    });
    storePendingAuth("student@example.edu", "s1");
    expect(getPendingAuth()).toMatchObject({ session: "s1", challenge: "EMAIL_OTP" });
  });

  it("signs out locally by clearing tokens and pending auth", () => {
    storeTokens({ accessToken: "a", idToken: "i", expiresAt: Date.now() + 60_000 });
    storePendingAuth("student@example.edu", "s1");
    signOut();
    expect(getTokens()).toBeNull();
    expect(getPendingAuth()).toBeNull();
    clearPendingAuth();
  });

  it("refreshes an expiring access token with the stored refresh token", async () => {
    storeTokens({ accessToken: "old", idToken: "old-id", refreshToken: "refresh-1", expiresAt: Date.now() - 1000 });
    const fetch = fetchMock().mockResolvedValue(
      jsonResponse({ AuthenticationResult: { AccessToken: "new", IdToken: "new-id", ExpiresIn: 3600 } }),
    );

    await expect(getValidAccessToken()).resolves.toBe("new");

    const init = fetch.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(init.body))).toMatchObject({
      AuthFlow: "REFRESH_TOKEN_AUTH",
      ClientId: CLIENT,
      AuthParameters: { REFRESH_TOKEN: "refresh-1" },
    });
    expect(getTokens()).toMatchObject({ accessToken: "new", refreshToken: "refresh-1" });
  });

  it("does not refresh a still-valid access token", async () => {
    storeTokens({ accessToken: "valid", idToken: "id", refreshToken: "refresh-1", expiresAt: Date.now() + 10 * 60_000 });
    const fetch = fetchMock();
    await expect(getValidAccessToken()).resolves.toBe("valid");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fails refresh without a stored refresh token", async () => {
    storeTokens({ accessToken: "a", idToken: "i", expiresAt: Date.now() - 1000 });
    await expect(refreshTokens()).rejects.toThrow(/No refresh token/);
  });
});

describe("friendlyAuthError", () => {
  it("maps Cognito errors to safe user-facing messages", () => {
    expect(friendlyAuthError({ code: "CodeMismatchException" })).toMatch(/incorrect/);
    expect(friendlyAuthError({ code: "ExpiredCodeException" })).toMatch(/expired/);
    expect(friendlyAuthError({ code: "TooManyRequestsException" })).toMatch(/Too many attempts/);
    expect(friendlyAuthError({ code: "UserNotFoundException" })).toMatch(/No account/);
    expect(friendlyAuthError(new Error("boom"))).toBe("boom");
  });
});
