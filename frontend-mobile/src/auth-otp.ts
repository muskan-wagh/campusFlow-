/**
 * Pure Cognito OTP/session helpers for the mobile app.
 *
 * Kept free of React Native / expo imports so they can be unit tested with the
 * node test runner (see auth-otp.test.ts).
 */

export type InitiateAuthResponse = {
  Session?: string;
  ChallengeName?: string;
  AvailableChallenges?: string[];
  AuthenticationResult?: CognitoAuthenticationResult;
};

export type SignUpResponse = {
  UserConfirmed?: boolean;
  UserSub?: string;
  Session?: string;
  CodeDeliveryDetails?: { AttributeName?: string; DeliveryMedium?: string; Destination?: string };
};

/** Challenge the pending sign-in is waiting on. */
export type PendingChallenge = "EMAIL_OTP" | "CONFIRM_SIGN_UP";

export type StartEmailOtpResult = {
  session: string;
  challenge: PendingChallenge;
  /** Masked destination Cognito reported for the code it sent. */
  destination?: string;
};

export type ConfirmSignUpResult = { next: "signed-in" } | { next: "email-otp"; session: string };

export type CognitoAuthenticationResult = {
  AccessToken?: string;
  IdToken?: string;
  RefreshToken?: string;
  ExpiresIn?: number;
};

export type ParsedAuthTokens = {
  accessToken: string;
  idToken: string;
  refreshToken?: string;
  expiresAt: number;
};

export function initiateAuthPayload(email: string, clientId: string) {
  return {
    AuthFlow: "USER_AUTH",
    ClientId: clientId,
    AuthParameters: { USERNAME: email, PREFERRED_CHALLENGE: "EMAIL_OTP" },
  };
}

export function signUpPayload(email: string, password: string, clientId: string) {
  return {
    ClientId: clientId,
    Username: email,
    Password: password,
    UserAttributes: [{ Name: "email", Value: email }],
  };
}

export function confirmSignUpPayload(email: string, code: string, clientId: string) {
  return {
    ClientId: clientId,
    Username: email.trim().toLowerCase(),
    ConfirmationCode: code.trim(),
  };
}

export function resendConfirmationCodePayload(email: string, clientId: string) {
  return { ClientId: clientId, Username: email.trim().toLowerCase() };
}

/** Starts USER_AUTH with a ConfirmSignUp session (no second code needed). */
export function initiateAuthWithSessionPayload(session: string, clientId: string, email: string) {
  // AuthParameters is mandatory on InitiateAuth, even with a confirmation
  // session; otherwise Cognito returns InvalidParameterException.
  return {
    AuthFlow: "USER_AUTH",
    ClientId: clientId,
    Session: session,
    AuthParameters: { USERNAME: email.trim().toLowerCase() },
  };
}

export function parseSignUp(data: SignUpResponse): { userConfirmed: boolean; destination?: string } {
  return {
    userConfirmed: Boolean(data.UserConfirmed),
    destination: data.CodeDeliveryDetails?.Destination,
  };
}

export function isUserNotConfirmed(err: unknown): boolean {
  return String((err as { code?: string } | null)?.code ?? "").includes("UserNotConfirmed");
}

export function respondToChallengePayload(email: string, session: string, code: string, clientId: string) {
  return {
    ClientId: clientId,
    ChallengeName: "EMAIL_OTP",
    Session: session,
    ChallengeResponses: { USERNAME: email.trim().toLowerCase(), EMAIL_OTP_CODE: code.trim() },
  };
}

export function refreshAuthPayload(refreshToken: string, clientId: string) {
  return {
    AuthFlow: "REFRESH_TOKEN_AUTH",
    ClientId: clientId,
    AuthParameters: { REFRESH_TOKEN: refreshToken },
  };
}

export function parseInitiateAuth(data: InitiateAuthResponse): { session: string; challenge: string } {
  // A session-less response is Cognito's simulated challenge for an unknown
  // email when PreventUserExistenceErrors is enabled. Callers must detect it
  // and self-register the user; no email is delivered for a simulated challenge.
  return {
    session: data.Session ?? "",
    challenge: data.ChallengeName ?? data.AvailableChallenges?.[0] ?? "EMAIL_OTP",
  };
}

export function parseAuthResult(
  data: { AuthenticationResult?: CognitoAuthenticationResult },
  now = Date.now(),
): ParsedAuthTokens {
  const result = data.AuthenticationResult;
  if (!result?.AccessToken || !result.IdToken) {
    throw new Error("OTP verification did not return tokens.");
  }
  return {
    accessToken: result.AccessToken,
    idToken: result.IdToken,
    refreshToken: result.RefreshToken,
    expiresAt: now + (result.ExpiresIn ?? 3600) * 1000,
  };
}

export function parseRefreshResult(
  data: { AuthenticationResult?: CognitoAuthenticationResult },
  previousRefreshToken: string | undefined,
  now = Date.now(),
): ParsedAuthTokens {
  const parsed = parseAuthResult(data, now);
  return { ...parsed, refreshToken: parsed.refreshToken ?? previousRefreshToken };
}

export function isUserNotFound(err: unknown): boolean {
  return String((err as { code?: string } | null)?.code ?? "").includes("UserNotFound");
}

export function isUserExists(err: unknown): boolean {
  const code = String((err as { code?: string } | null)?.code ?? "");
  return code.includes("UsernameExists") || code.includes("AliasExists");
}

export function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code ?? "";
  const message = err instanceof Error ? err.message : "Something went wrong";
  if (code.includes("CodeMismatch")) return "The code you entered is incorrect. Please try again.";
  if (code.includes("ExpiredCode") || code.includes("SessionExpired")) return "The code has expired. Please request a new one.";
  if (code.includes("NotAuthorized")) return "Sign-in was not authorized. Please try again.";
  if (code.includes("TooManyRequests") || code.includes("LimitExceeded")) return "Too many attempts. Please wait and try again.";
  if (code.includes("UserNotFound")) return "No account found for this email.";
  if (code.includes("UserNotConfirmed")) return "Your email is not verified yet. Enter the confirmation code we emailed you.";
  if (code.includes("UsernameExists") || code.includes("AliasExists")) return "An account already exists for this email. Sign in instead.";
  if (code.includes("InvalidPassword")) return "Sign-up was rejected by the password policy. Contact the placement office.";
  return message;
}
