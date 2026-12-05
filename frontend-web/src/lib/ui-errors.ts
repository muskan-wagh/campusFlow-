import { ApiError } from "./api";

export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (error instanceof ApiError) {
    if (error.code === "PAYMENTS_NOT_CONFIGURED") {
      return "Online payments are not configured on this deployment yet. Please contact the placement office.";
    }
    if (error.status === 401) return "Your session expired. Please sign in again.";
    if (error.status === 403) return "You do not have permission to perform this action.";
    if (error.status === 503) return error.message || "This service is temporarily unavailable.";
    return error.message || fallback;
  }
  if (error instanceof Error) return error.message || fallback;
  return fallback;
}

export function isPaymentsNotConfigured(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 503 || error.code === "PAYMENTS_NOT_CONFIGURED");
}

export type EligibilityIssue = { code?: string; message?: string };

export function eligibilityIssuesFromError(error: unknown): EligibilityIssue[] {
  if (!(error instanceof ApiError)) return [];
  const details = error.details as { reasons?: EligibilityIssue[] } | undefined;
  return Array.isArray(details?.reasons) ? details.reasons : [];
}
