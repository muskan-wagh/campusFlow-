import * as SecureStore from "expo-secure-store";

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

const region = process.env.EXPO_PUBLIC_COGNITO_REGION || "ap-south-1";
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
  await cognitoRequest("SignUp", { ClientId: clientId, Username: email, Password: randomPassword, UserAttributes: [{ Name: "email", Value: email }] });
}

async function initiateEmailOtp(email: string) {
  const data = await cognitoRequest<any>("InitiateAuth", {
    AuthFlow: "USER_AUTH",
    ClientId: clientId,
    AuthParameters: { USERNAME: email, PREFERRED_CHALLENGE: "EMAIL_OTP" },
  });
  if (!data.Session) throw new Error("No auth session returned. Check Cognito USER_AUTH/EMAIL_OTP configuration.");
  return { session: data.Session as string };
}

export async function startEmailOtpSignIn(email: string): Promise<{ session: string }> {
  if (!clientId) throw new Error("Cognito client ID is not configured (EXPO_PUBLIC_COGNITO_CLIENT_ID)." );
  const normalized = email.trim().toLowerCase();
  try {
    return await initiateEmailOtp(normalized);
  } catch (err: any) {
    if (String(err?.code).includes("UserNotFound")) {
      await signUpStudent(normalized);
      return await initiateEmailOtp(normalized);
    }
    throw err;
  }
}

export async function confirmEmailOtp(email: string, session: string, code: string): Promise<AuthTokens> {
  const data = await cognitoRequest<any>("RespondToAuthChallenge", {
    ClientId: clientId,
    ChallengeName: "EMAIL_OTP",
    Session: session,
    ChallengeResponses: { USERNAME: email.trim().toLowerCase(), EMAIL_OTP_CODE: code.trim() },
  });
  const result = data.AuthenticationResult;
  if (!result?.AccessToken || !result?.IdToken) throw new Error("OTP verification did not return tokens.");
  const tokens: AuthTokens = {
    accessToken: result.AccessToken,
    idToken: result.IdToken,
    refreshToken: result.RefreshToken,
    expiresAt: Date.now() + (result.ExpiresIn ?? 3600) * 1000,
    mode: "cognito",
    email: email.trim().toLowerCase(),
  };
  await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(tokens));
  return tokens;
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

export function friendlyAuthError(err: unknown): string {
  const code = (err as any)?.code ?? "";
  const message = err instanceof Error ? err.message : "Something went wrong";
  if (code.includes("CodeMismatch")) return "The code you entered is incorrect. Please try again.";
  if (code.includes("ExpiredCode") || code.includes("SessionExpired")) return "The code has expired. Please request a new one.";
  if (code.includes("NotAuthorized")) return "Sign-in was not authorized. Please try again.";
  if (code.includes("TooManyRequests") || code.includes("LimitExceeded")) return "Too many attempts. Please wait and try again.";
  if (code.includes("UserNotFound")) return "No account found for this email.";
  return message;
}
