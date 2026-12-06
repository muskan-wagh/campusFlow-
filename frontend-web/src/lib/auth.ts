import { resolveApiBaseUrl } from "./api-base";
import type { UserRole } from "./roles";

export type AuthTokens = {
  accessToken: string;
  idToken: string;
  refreshToken?: string;
  expiresAt: number; // epoch ms
  /** True when the token was minted by the local development sign-in path. */
  localDev?: boolean;
  role?: UserRole;
  email?: string;
  name?: string;
};

export type LocalPendingAuth = {
  email: string;
  role: UserRole;
  /** Dev-only code shown on the verify screen and printed by the local backend. */
  devCode: string;
  expiresAt: number;
};

type CognitoConfig = {
  region: string;
  clientId: string;
};

const TOKEN_KEY = "campusflow.auth.tokens";
const PENDING_EMAIL_KEY = "campusflow.auth.pendingEmail";
const PENDING_SESSION_KEY = "campusflow.auth.pendingSession";
const PENDING_ROLE_KEY = "campusflow.auth.pendingRole";
const LOCAL_PENDING_KEY = "campusflow.auth.pendingLocalOtp";

export function getCognitoConfig(): CognitoConfig {
  const region = process.env.NEXT_PUBLIC_COGNITO_REGION || "ap-southeast-2";
  const clientId = process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID || "";
  return { region, clientId };
}

export function isCognitoConfigured(): boolean {
  return Boolean(getCognitoConfig().clientId);
}

/**
 * LOCAL DEVELOPMENT ONLY. The backend accepts `Bearer local-student`,
 * `Bearer local-tpo`, and `Bearer local-recruiter` when Cognito/AWS mode is
 * not configured. This path is hidden whenever a Cognito client ID exists.
 */
export function isLocalDevAuthEnabled(): boolean {
  return !isCognitoConfigured();
}

/**
 * Dev-only OTP fallback. When enabled, the local backend generates the code
 * and returns it to the browser so no email is needed. The backend route only
 * exists in the local dev server, never in the deployed Lambda.
 */
export function isLocalOtpEnabled(): boolean {
  return process.env.NEXT_PUBLIC_LOCAL_OTP_ENABLED === "true";
}

const LOCAL_DEV_ROLES: Record<UserRole, string> = {
  STUDENT: "local-student",
  TPO: "local-tpo",
  RECRUITER: "local-recruiter",
};

export function localDevTokenForRole(role: UserRole): string {
  return LOCAL_DEV_ROLES[role];
}

export function signInLocalDev(role: UserRole): AuthTokens {
  const token = localDevTokenForRole(role);
  const tokens: AuthTokens = {
    accessToken: token,
    idToken: token,
    expiresAt: Date.now() + 12 * 60 * 60 * 1000,
    localDev: true,
    role,
    email: `${role.toLowerCase()}@campusflow.local`,
  };
  storeTokens(tokens);
  clearPendingAuth();
  return tokens;
}

async function localOtpRequest<T>(path: string, body: unknown): Promise<T> {
  const { url } = resolveApiBaseUrl(process.env.NEXT_PUBLIC_API_BASE_URL, process.env.NODE_ENV);
  const res = await fetch(`${url}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = (data as { error?: { code?: string; message?: string } })?.error;
    const err = new Error(error?.message ?? "Local OTP request failed") as Error & { code?: string };
    err.code = error?.code ?? "LocalOtpError";
    throw err;
  }
  return data as T;
}

export async function startLocalOtpSignIn(email: string, role: UserRole): Promise<LocalPendingAuth> {
  const normalized = email.trim().toLowerCase();
  const data = await localOtpRequest<{
    email: string;
    role: UserRole;
    code: string;
    expiresAt: number;
  }>("/auth/local/request-otp", { email: normalized, role });

  const pending: LocalPendingAuth = {
    email: data.email,
    role: data.role,
    devCode: data.code,
    expiresAt: data.expiresAt,
  };
  storeLocalPendingAuth(pending);
  return pending;
}

export async function confirmLocalOtp(email: string, code: string): Promise<AuthTokens> {
  const data = await localOtpRequest<{
    accessToken: string;
    idToken: string;
    expiresAt: number;
    role: UserRole;
    email: string;
  }>("/auth/local/verify-otp", { email: email.trim().toLowerCase(), code: code.trim() });

  const tokens: AuthTokens = {
    accessToken: data.accessToken,
    idToken: data.idToken,
    expiresAt: data.expiresAt,
    localDev: true,
    role: data.role,
    email: data.email,
  };
  storeTokens(tokens);
  clearPendingAuth();
  return tokens;
}

function assertConfigured() {
  const { clientId } = getCognitoConfig();
  if (!clientId) throw new Error("Cognito client ID is not configured. Set NEXT_PUBLIC_COGNITO_CLIENT_ID.");
}

async function cognitoRequest<T>(target: string, body: unknown): Promise<T> {
  const { region } = getCognitoConfig();
  const res = await fetch(`https://cognito-idp.${region}.amazonaws.com/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-amz-json-1.1",
      "X-Amz-Target": `AWSCognitoIdentityProviderService.${target}`,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const name = (data as { __type?: string }).__type ?? "AuthError";
    const message = (data as { message?: string }).message ?? "Authentication failed";
    const err = new Error(message) as Error & { code?: string };
    err.code = name;
    throw err;
  }
  return data as T;
}

export async function startEmailOtpSignIn(email: string): Promise<{ session: string; challenge: string }> {
  assertConfigured();
  const { clientId } = getCognitoConfig();
  const normalized = email.trim().toLowerCase();

  // Attempt USER_AUTH EMAIL_OTP. If user is not found, try sign-up then retry (public self-signup => STUDENT by backend policy).
  try {
    return await initiateEmailOtp(normalized, clientId);
  } catch (err) {
    const code = (err as { code?: string }).code ?? "";
    if (code.includes("UserNotFound")) {
      await signUpStudent(normalized, clientId);
      return await initiateEmailOtp(normalized, clientId);
    }
    throw err;
  }
}

async function signUpStudent(email: string, clientId: string): Promise<void> {
  // SignUp for email-based user. A random password is not used for OTP flow; Cognito may require one.
  // We generate a strong random password to satisfy pools that require password on sign-up.
  const randomPassword = `Cf!${crypto.randomUUID()}Aa1`;
  await cognitoRequest("SignUp", {
    ClientId: clientId,
    Username: email,
    Password: randomPassword,
    UserAttributes: [{ Name: "email", Value: email }],
  });
}

async function initiateEmailOtp(email: string, clientId: string): Promise<{ session: string; challenge: string }> {
  const data = await cognitoRequest<{
    Session?: string;
    ChallengeName?: string;
    AvailableChallenges?: string[];
  }>("InitiateAuth", {
    AuthFlow: "USER_AUTH",
    ClientId: clientId,
    AuthParameters: {
      USERNAME: email,
      PREFERRED_CHALLENGE: "EMAIL_OTP",
    },
  });

  if (!data.Session) throw new Error("No auth session returned. Check Cognito USER_AUTH/EMAIL_OTP configuration.");
  return { session: data.Session, challenge: data.ChallengeName ?? data.AvailableChallenges?.[0] ?? "EMAIL_OTP" };
}

export async function confirmEmailOtp(email: string, session: string, code: string): Promise<AuthTokens> {
  assertConfigured();
  const { clientId } = getCognitoConfig();
  const data = await cognitoRequest<{
    AuthenticationResult?: {
      AccessToken?: string;
      IdToken?: string;
      RefreshToken?: string;
      ExpiresIn?: number;
    };
    Session?: string;
    ChallengeName?: string;
  }>("RespondToAuthChallenge", {
    ClientId: clientId,
    ChallengeName: "EMAIL_OTP",
    Session: session,
    ChallengeResponses: {
      USERNAME: email.trim().toLowerCase(),
      EMAIL_OTP_CODE: code.trim(),
    },
  });

  const result = data.AuthenticationResult;
  if (!result?.AccessToken || !result?.IdToken) {
    throw new Error("OTP verification did not return tokens. Please try again.");
  }

  const tokens: AuthTokens = {
    accessToken: result.AccessToken,
    idToken: result.IdToken,
    refreshToken: result.RefreshToken,
    expiresAt: Date.now() + (result.ExpiresIn ?? 3600) * 1000,
  };
  storeTokens(tokens);
  clearPendingAuth();
  return tokens;
}

let refreshInFlight: Promise<AuthTokens> | null = null;

/**
 * Refreshes the Cognito session with the stored refresh token. Cognito returns
 * new access/id tokens (and only a new refresh token if rotation is enabled),
 * so the existing refresh token is kept when none is returned.
 */
export async function refreshTokens(): Promise<AuthTokens> {
  const current = getTokens();
  if (!current?.refreshToken) throw new Error("No refresh token available.");
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const { clientId } = getCognitoConfig();
      if (!clientId) throw new Error("Cognito client ID is not configured.");
      const data = await cognitoRequest<{
        AuthenticationResult?: {
          AccessToken?: string;
          IdToken?: string;
          RefreshToken?: string;
          ExpiresIn?: number;
        };
      }>("InitiateAuth", {
        AuthFlow: "REFRESH_TOKEN_AUTH",
        ClientId: clientId,
        AuthParameters: { REFRESH_TOKEN: current.refreshToken },
      });
      const result = data.AuthenticationResult;
      if (!result?.AccessToken || !result.IdToken) throw new Error("Token refresh did not return tokens.");
      const next: AuthTokens = {
        ...current,
        accessToken: result.AccessToken,
        idToken: result.IdToken,
        refreshToken: result.RefreshToken ?? current.refreshToken,
        expiresAt: Date.now() + (result.ExpiresIn ?? 3600) * 1000,
      };
      storeTokens(next);
      return next;
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

/**
 * Returns a usable access token, refreshing it shortly before expiry when a
 * refresh token is available. Local-dev tokens are never refreshed.
 */
export async function getValidAccessToken(): Promise<string | null> {
  const tokens = getTokens();
  if (!tokens) return null;
  if (tokens.localDev || !tokens.refreshToken || tokens.expiresAt - 60_000 > Date.now()) {
    return tokens.accessToken;
  }
  try {
    return (await refreshTokens()).accessToken;
  } catch {
    return null;
  }
}

export function storeTokens(tokens: AuthTokens) {
  localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
}
export function getTokens(): AuthTokens | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(TOKEN_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as AuthTokens; } catch { return null; }
}
export function clearTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
}
export function getAccessToken(): string | null {
  return getTokens()?.accessToken ?? null;
}

function clearCognitoPendingAuth() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(PENDING_EMAIL_KEY);
  sessionStorage.removeItem(PENDING_SESSION_KEY);
  sessionStorage.removeItem(PENDING_ROLE_KEY);
}

/**
 * The role picked on the sign-in screen. It is only a claim for UX; the
 * backend re-validates it against the server-side role at /auth/validate-role.
 */
export function storePendingAuth(email: string, session: string, role?: UserRole) {
  clearLocalPendingAuth();
  sessionStorage.setItem(PENDING_EMAIL_KEY, email.trim().toLowerCase());
  sessionStorage.setItem(PENDING_SESSION_KEY, session);
  if (role) sessionStorage.setItem(PENDING_ROLE_KEY, role);
  else sessionStorage.removeItem(PENDING_ROLE_KEY);
}
export function getPendingAuth(): { email: string; session: string; role?: UserRole } | null {
  if (typeof window === "undefined") return null;
  const email = sessionStorage.getItem(PENDING_EMAIL_KEY);
  const session = sessionStorage.getItem(PENDING_SESSION_KEY);
  if (!email || !session) return null;
  const roleRaw = sessionStorage.getItem(PENDING_ROLE_KEY);
  const role = roleRaw === "STUDENT" || roleRaw === "TPO" || roleRaw === "RECRUITER" ? roleRaw : undefined;
  return { email, session, role };
}

export function storeLocalPendingAuth(pending: LocalPendingAuth) {
  clearCognitoPendingAuth();
  sessionStorage.setItem(LOCAL_PENDING_KEY, JSON.stringify(pending));
}
export function getLocalPendingAuth(): LocalPendingAuth | null {
  if (typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(LOCAL_PENDING_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as LocalPendingAuth;
    if (!parsed.email || !parsed.role || !parsed.devCode) return null;
    return parsed;
  } catch {
    return null;
  }
}
export function clearLocalPendingAuth() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(LOCAL_PENDING_KEY);
}

export function clearPendingAuth() {
  clearCognitoPendingAuth();
  clearLocalPendingAuth();
}

export function signOut() {
  clearTokens();
  clearPendingAuth();
}

export function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  const message = err instanceof Error ? err.message : "Something went wrong";
  if (code.includes("CodeMismatch")) return "The code you entered is incorrect. Please try again.";
  if (code.includes("ExpiredCode") || code.includes("SessionExpired")) return "The code has expired. Please request a new one.";
  if (code.includes("NotAuthorized")) return "Sign-in was not authorized. Please try again.";
  if (code.includes("TooManyRequests") || code.includes("LimitExceeded")) return "Too many attempts. Please wait a moment and try again.";
  if (code.includes("UserNotFound")) return "No account found for this email.";
  if (code.includes("InvalidParameter")) return "Invalid input. Please check your email and try again.";
  return message;
}
