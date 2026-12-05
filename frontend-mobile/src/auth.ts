import * as SecureStore from "expo-secure-store";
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
  await cognitoRequest("SignUp", signUpPayload(email, randomPassword, clientId));
}

async function initiateEmailOtp(email: string) {
  const data = await cognitoRequest<Parameters<typeof parseInitiateAuth>[0]>(
    "InitiateAuth",
    initiateAuthPayload(email, clientId),
  );
  return parseInitiateAuth(data);
}

export async function startEmailOtpSignIn(email: string): Promise<{ session: string }> {
  if (!clientId) throw new Error("Cognito client ID is not configured (EXPO_PUBLIC_COGNITO_CLIENT_ID)." );
  const normalized = email.trim().toLowerCase();
  try {
    return await initiateEmailOtp(normalized);
  } catch (err) {
    if (isUserNotFound(err)) {
      await signUpStudent(normalized);
      return await initiateEmailOtp(normalized);
    }
    throw err;
  }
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
