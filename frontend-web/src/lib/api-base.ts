const LOCAL_API_BASE = "http://localhost:4000/v1";

export type ResolvedApiBase = {
  url: string;
  warning?: string;
};

/**
 * Resolves the public API base URL. In production the app must talk to a
 * public HTTPS API - a localhost or plain-HTTP URL is surfaced as a warning so
 * a misconfigured deployment is visible instead of silently failing.
 */
export function resolveApiBaseUrl(raw: string | undefined, nodeEnv: string | undefined): ResolvedApiBase {
  const value = (raw ?? "").trim().replace(/\/+$/, "");
  const production = nodeEnv === "production";
  if (!value) {
    return {
      url: LOCAL_API_BASE,
      warning: production ? "NEXT_PUBLIC_API_BASE_URL is not set; falling back to localhost." : undefined,
    };
  }
  if (!/^https?:\/\/[^/\s]+/.test(value)) {
    return {
      url: LOCAL_API_BASE,
      warning: `NEXT_PUBLIC_API_BASE_URL is not an absolute http(s) URL (got "${value}"); falling back to localhost.`,
    };
  }
  if (production && /localhost|127\.0\.0\.1/.test(value)) {
    return { url: value, warning: "NEXT_PUBLIC_API_BASE_URL still points at localhost in a production build." };
  }
  if (production && !value.startsWith("https://")) {
    return { url: value, warning: "NEXT_PUBLIC_API_BASE_URL should use HTTPS in production." };
  }
  return { url: value };
}
