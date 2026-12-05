import test from "node:test";
import assert from "node:assert/strict";
import {
  friendlyAuthError,
  initiateAuthPayload,
  isUserNotFound,
  parseAuthResult,
  parseInitiateAuth,
  parseRefreshResult,
  refreshAuthPayload,
  respondToChallengePayload,
  signUpPayload,
} from "./auth-otp.ts";

const CLIENT = "1ojrtiqjd91e4ge4iv6mj8vf8d";

test("initiateAuthPayload uses the USER_AUTH email-OTP flow", () => {
  assert.deepEqual(initiateAuthPayload("student@example.edu", CLIENT), {
    AuthFlow: "USER_AUTH",
    ClientId: CLIENT,
    AuthParameters: { USERNAME: "student@example.edu", PREFERRED_CHALLENGE: "EMAIL_OTP" },
  });
});

test("signUpPayload sends the email attribute and client id", () => {
  const payload = signUpPayload("student@example.edu", "Passw0rd!x", CLIENT);
  assert.equal(payload.ClientId, CLIENT);
  assert.equal(payload.Username, "student@example.edu");
  assert.deepEqual(payload.UserAttributes, [{ Name: "email", Value: "student@example.edu" }]);
});

test("respondToChallengePayload trims email and code", () => {
  const payload = respondToChallengePayload(" Student@Example.edu ", "session-1", " 123456 ", CLIENT);
  assert.equal(payload.ChallengeName, "EMAIL_OTP");
  assert.equal(payload.Session, "session-1");
  assert.equal(payload.ChallengeResponses.USERNAME, "student@example.edu");
  assert.equal(payload.ChallengeResponses.EMAIL_OTP_CODE, "123456");
});

test("refreshAuthPayload uses REFRESH_TOKEN_AUTH", () => {
  assert.deepEqual(refreshAuthPayload("refresh-1", CLIENT), {
    AuthFlow: "REFRESH_TOKEN_AUTH",
    ClientId: CLIENT,
    AuthParameters: { REFRESH_TOKEN: "refresh-1" },
  });
});

test("parseInitiateAuth returns the session and challenge", () => {
  assert.deepEqual(parseInitiateAuth({ Session: "s1", ChallengeName: "EMAIL_OTP" }), { session: "s1", challenge: "EMAIL_OTP" });
  assert.deepEqual(parseInitiateAuth({ Session: "s2", AvailableChallenges: ["EMAIL_OTP"] }), { session: "s2", challenge: "EMAIL_OTP" });
});

test("parseInitiateAuth rejects a response without a session", () => {
  assert.throws(() => parseInitiateAuth({}), /No auth session/);
});

test("parseAuthResult returns tokens with an expiry derived from ExpiresIn", () => {
  const parsed = parseAuthResult(
    { AuthenticationResult: { AccessToken: "a", IdToken: "i", RefreshToken: "r", ExpiresIn: 60 } },
    1_000,
  );
  assert.deepEqual(parsed, { accessToken: "a", idToken: "i", refreshToken: "r", expiresAt: 61_000 });
});

test("parseAuthResult rejects a response without tokens", () => {
  assert.throws(() => parseAuthResult({}), /did not return tokens/);
});

test("parseRefreshResult keeps the previous refresh token when Cognito omits it", () => {
  const parsed = parseRefreshResult({ AuthenticationResult: { AccessToken: "a2", IdToken: "i2", ExpiresIn: 60 } }, "old-refresh", 0);
  assert.equal(parsed.refreshToken, "old-refresh");
  assert.equal(parsed.accessToken, "a2");
  const rotated = parseRefreshResult({ AuthenticationResult: { AccessToken: "a3", IdToken: "i3", RefreshToken: "new-refresh" } }, "old-refresh", 0);
  assert.equal(rotated.refreshToken, "new-refresh");
});

test("isUserNotFound only matches the Cognito UserNotFound error", () => {
  assert.equal(isUserNotFound({ code: "UserNotFoundException" }), true);
  assert.equal(isUserNotFound({ code: "NotAuthorizedException" }), false);
  assert.equal(isUserNotFound(null), false);
});

test("friendlyAuthError maps Cognito errors to safe messages", () => {
  assert.match(friendlyAuthError({ code: "CodeMismatchException" }), /incorrect/);
  assert.match(friendlyAuthError({ code: "ExpiredCodeException" }), /expired/);
  assert.match(friendlyAuthError({ code: "TooManyRequestsException" }), /Too many attempts/);
  assert.match(friendlyAuthError({ code: "UserNotFoundException" }), /No account/);
  assert.equal(friendlyAuthError(new Error("boom")), "boom");
});
