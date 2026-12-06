import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { UserRole } from "@campusflow/contracts";
import { badRequest } from "../lib/errors";

export const LOCAL_OTP_TTL_MS = 5 * 60_000;
export const LOCAL_OTP_MAX_ATTEMPTS = 5;
/** Anti-abuse: max OTP issuances per email per sliding window. */
export const LOCAL_OTP_MAX_REQUESTS_PER_WINDOW = 5;
export const LOCAL_OTP_REQUEST_WINDOW_MS = 60_000;

type Challenge = {
  role: UserRole;
  codeHash: string;
  expiresAt: number;
  attempts: number;
};

export type LocalOtpChallenge = {
  email: string;
  role: UserRole;
  code: string;
  expiresAt: number;
};

export type LocalOtpVerification = {
  email: string;
  role: UserRole;
  /** Token accepted by the backend's LocalDevJwtVerifier (`local:ROLE:email`). */
  token: string;
};

function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Dev-only email OTP fallback. Codes live in memory and are returned to the
 * caller so the local UI can display them when real email delivery is not
 * available. This service is never wired into the Lambda handlers.
 */
export class LocalOtpService {
  private readonly challenges = new Map<string, Challenge>();
  private readonly requestLog = new Map<string, number[]>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  request(email: string, role: UserRole): LocalOtpChallenge {
    const normalized = normalizeEmail(email);
    // Sliding-window rate limit on OTP issuance to prevent code spraying.
    const now = this.now();
    const recent = (this.requestLog.get(normalized) ?? []).filter((t) => now - t < LOCAL_OTP_REQUEST_WINDOW_MS);
    if (recent.length >= LOCAL_OTP_MAX_REQUESTS_PER_WINDOW) {
      throw badRequest("Too many OTP requests. Please wait before requesting another code.");
    }
    recent.push(now);
    this.requestLog.set(normalized, recent);

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const expiresAt = now + LOCAL_OTP_TTL_MS;
    this.challenges.set(normalized, {
      role,
      codeHash: hashCode(code),
      expiresAt,
      attempts: 0,
    });
    return { email: normalized, role, code, expiresAt };
  }

  verify(email: string, code: string): LocalOtpVerification {
    const normalized = normalizeEmail(email);
    const challenge = this.challenges.get(normalized);
    if (!challenge) {
      throw badRequest("Request a local OTP first.");
    }

    if (challenge.expiresAt <= this.now()) {
      this.challenges.delete(normalized);
      throw badRequest("The local OTP expired. Request a new one.");
    }

    if (challenge.attempts >= LOCAL_OTP_MAX_ATTEMPTS) {
      this.challenges.delete(normalized);
      throw badRequest("Too many attempts. Request a new local OTP.");
    }

    challenge.attempts += 1;
    if (!sameHash(hashCode(code.trim()), challenge.codeHash)) {
      throw badRequest("Incorrect local OTP.");
    }

    this.challenges.delete(normalized);
    return {
      email: normalized,
      role: challenge.role,
      token: `local:${challenge.role}:${normalized}`,
    };
  }
}
