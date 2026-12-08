import * as SecureStore from "expo-secure-store";
import {
  confirmSignUpPayload,
  friendlyAuthError,
  initiateAuthPayload,
  initiateAuthWithSessionPayload,
  isUserExists,
  isUserNotConfirmed,
  parseAuthResult,
  parseInitiateAuth,
  parseRefreshResult,
  parseSignUp,
  refreshAuthPayload,
  resendConfirmationCodePayload,
  respondToChallengePayload,
  signUpPayload,
  type ConfirmSignUpResult,
  type StartEmailOtpResult,
} from "./auth-otp";

export { friendlyAuthError };

export type AuthMode = "cognito" | "local-dev";
export type LocalDevRole = "STUDENT" | "TPO" | "RECRUITER";

export type AuthTokens = {
  accessToken: string;
  idToken: string;
  refreshToken?: string;
  expiresAt: number;
  mode?: AuthMode;
  localRole?: LocalDevRole;
  email?: string;
};
const TOKEN_KEY = "campusflow_auth_tokens";

const region = process.env.EXPO_PUBLIC_COGNITO_REGION || "ap-southeast-2";
const clientId = process.env.EXPO_PUBLIC_COGNITO_CLIENT_ID || "";

export function isCognitoConfigured() { return Boolean(clientId); }

/**
 * Local development tokens are only offered when Cognito is not configured.
 * The backend accepts these only in its local (non-DynamoDB) mode.
 */
export function isLocalDevSignInEnabled() { return !isCognitoConfigured(); }

const LOCAL_DEV_TOKENS: Record<LocalDevRole, string> = {
  STUDENT: "local-student",
  TPO: "local-tpo",
  RECRUITER: "local-recruiter",
};

export async function signInLocalDev(role: LocalDevRole): Promise<AuthTokens> {
  if (!isLocalDevSignInEnabled()) {
    throw new Error("Local development sign-in is only available when Cognito is not configured.");
  }
  const token = LOCAL_DEV_TOKENS[role];
  const tokens: AuthTokens = {
    accessToken: token,
    idToken: token,
    expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
    mode: "local-dev",
    localRole: role,
    email: `${role.toLowerCase()}@campusflow.local`,
  };
  await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(tokens));
  return tokens;
}

async function cognitoRequest<T>(target: string, body: unknown): Promise<T> {
  const res = await fetch(`https://cognito-idp.${region}.amazonaws.com/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-amz-json-1.1", "X-Amz-Target": `AWSCognitoIdentityProviderService.${target}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data as any).message ?? "Authentication failed") as Error & { code?: string };
    err.code = (data as any).__type ?? "AuthError";
    throw err;
  }
  return data as T;
}

async function signUpStudent(email: string) {
  const randomPassword = `Cf!${Date.now()}Aa1${Math.random().toString(36).slice(2)}`;
  return cognitoRequest<Parameters<typeof parseSignUp>[0]>(
    "SignUp",
    signUpPayload(email, randomPassword, clientId),
  );
}

async function resendSignUpCode(email: string) {
  return cognitoRequest<{ CodeDeliveryDetails?: { Destination?: string } }>(
    "ResendConfirmationCode",
    resendConfirmationCodePayload(email, clientId),
  );
}

async function initiateEmailOtp(email: string) {
  const data = await cognitoRequest<Parameters<typeof parseInitiateAuth>[0]>(
    "InitiateAuth",
    initiateAuthPayload(email, clientId),
  );
  return parseInitiateAuth(data);
}

export async function startEmailOtpSignIn(email: string): Promise<StartEmailOtpResult> {
  if (!clientId) throw new Error("Cognito client ID is not configured (EXPO_PUBLIC_COGNITO_CLIENT_ID)." );
  const normalized = email.trim().toLowerCase();

  // SignUp is the only reliable existence probe: with
  // PreventUserExistenceErrors ENABLED, InitiateAuth returns a simulated
  // challenge (with a Session!) for an unknown email and sends no email.
  let signUp: ReturnType<typeof parseSignUp> | null = null;
  try {
    signUp = parseSignUp(await signUpStudent(normalized));
  } catch (err) {
    if (!isUserExists(err)) throw err;
  }

  if (!signUp) {
    try {
      const otp = await initiateEmailOtp(normalized);
      if (!otp.session) throw new Error("Could not start the sign-in challenge. Please try again.");
      return { ...otp, challenge: "EMAIL_OTP" };
    } catch (err) {
      if (isUserNotConfirmed(err)) {
        const resent = await resendSignUpCode(normalized);
        return { session: "", challenge: "CONFIRM_SIGN_UP", destination: resent.CodeDeliveryDetails?.Destination };
      }
      throw err;
    }
  }

  // A pre sign-up trigger can auto-confirm users; those can go straight to OTP.
  if (signUp.userConfirmed) {
    const otp = await initiateEmailOtp(normalized);
    if (!otp.session) throw new Error("Could not start the sign-in challenge. Please try again.");
    return { ...otp, challenge: "EMAIL_OTP" };
  }
  // Self-registered users are UNCONFIRMED: Cognito emailed a confirmation
  // code that must be submitted through ConfirmSignUp before sign-in.
  return { session: "", challenge: "CONFIRM_SIGN_UP", destination: signUp.destination };
}

/** Resends the sign-up confirmation code for an unconfirmed account. */
export async function resendSignUpConfirmationCode(email: string): Promise<{ destination?: string }> {
  const data = await resendSignUpCode(email.trim().toLowerCase());
  return { destination: data.CodeDeliveryDetails?.Destination };
}

/**
 * Completes sign-up confirmation. When Cognito returns a confirmation session
 * it is exchanged for tokens directly; otherwise a fresh EMAIL_OTP challenge
 * is requested.
 */
export async function confirmSignUpAndSignIn(email: string, code: string): Promise<ConfirmSignUpResult> {
  const normalized = email.trim().toLowerCase();
  // The SignUp session is not replayed: it expires quickly while the emailed
  // code stays valid, and ConfirmSignUp is sufficient with the code alone.
  let confirmed: { Session?: string };
  try {
    confirmed = await cognitoRequest<{ Session?: string }>(
      "ConfirmSignUp",
      confirmSignUpPayload(normalized, code, clientId),
    );
  } catch (err) {
    // Already confirmed (code used elsewhere or re-submitted): the right
    // recovery is a fresh sign-in challenge, not a "not authorized" error.
    const errCode = String((err as { code?: string } | null)?.code ?? "");
    const message = err instanceof Error ? err.message : "";
    if (errCode.includes("NotAuthorized") && /already confirmed|current status is confirmed/i.test(message)) {
      const otp = await initiateEmailOtp(normalized);
      if (!otp.session) throw new Error("Could not start the sign-in challenge. Please try again.");
      return { next: "email-otp", session: otp.session };
    }
    throw err;
  }

  if (confirmed.Session) {
    const auth = await cognitoRequest<Parameters<typeof parseAuthResult>[0] & { Session?: string }>(
      "InitiateAuth",
      initiateAuthWithSessionPayload(confirmed.Session, clientId, normalized),
    );
    if (auth.AuthenticationResult) {
      const tokens: AuthTokens = { ...parseAuthResult(auth), mode: "cognito", email: normalized };
      await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(tokens));
      return { next: "signed-in" };
    }
    if (auth.Session) return { next: "email-otp", session: auth.Session };
  }

  const otp = await initiateEmailOtp(normalized);
  return { next: "email-otp", session: otp.session };
}

export async function confirmEmailOtp(email: string, session: string, code: string): Promise<AuthTokens> {
  const data = await cognitoRequest<Parameters<typeof parseAuthResult>[0]>(
    "RespondToAuthChallenge",
    respondToChallengePayload(email, session, code, clientId),
  );
  const parsed = parseAuthResult(data);
  const tokens: AuthTokens = { ...parsed, mode: "cognito", email: email.trim().toLowerCase() };
  await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(tokens));
  return tokens;
}

let refreshInFlight: Promise<AuthTokens> | null = null;

/** Refreshes the Cognito session using the stored refresh token. */
export async function refreshTokens(): Promise<AuthTokens> {
  const current = await getTokens();
  if (!current?.refreshToken) throw new Error("No refresh token available.");
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const data = await cognitoRequest<Parameters<typeof parseRefreshResult>[0]>(
        "InitiateAuth",
        refreshAuthPayload(current.refreshToken as string, clientId),
      );
      const parsed = parseRefreshResult(data, current.refreshToken);
      const next: AuthTokens = { ...current, ...parsed };
      await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(next));
      return next;
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

/** Returns a usable access token, refreshing shortly before expiry when possible. */
export async function getValidAccessToken(): Promise<string | null> {
  const tokens = await getTokens();
  if (!tokens) return null;
  if (tokens.mode === "local-dev" || !tokens.refreshToken || tokens.expiresAt - 60_000 > Date.now()) {
    return tokens.accessToken;
  }
  try {
    return (await refreshTokens()).accessToken;
  } catch {
    return null;
  }
}

export async function getTokens(): Promise<AuthTokens | null> {
  const raw = await SecureStore.getItemAsync(TOKEN_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as AuthTokens; } catch { return null; }
}
export async function getAccessToken(): Promise<string | null> {
  return (await getTokens())?.accessToken ?? null;
}
export async function getAuthMode(): Promise<AuthMode | null> {
  return (await getTokens())?.mode ?? null;
}
export async function signOut() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
