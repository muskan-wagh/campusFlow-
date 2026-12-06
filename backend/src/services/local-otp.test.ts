import { describe, expect, it } from "vitest";
import { UserRole } from "@campusflow/contracts";
import { LOCAL_OTP_MAX_ATTEMPTS, LOCAL_OTP_TTL_MS, LocalOtpService } from "./local-otp";

function wrongCode(code: string): string {
  return code === "000000" ? "111111" : "000000";
}

describe("LocalOtpService", () => {
  it("issues a six-digit code with an expiry", () => {
    const now = 1_000;
    const service = new LocalOtpService(() => now);
    const challenge = service.request(" Student@Example.edu ", UserRole.STUDENT);

    expect(challenge.email).toBe("student@example.edu");
    expect(challenge.role).toBe(UserRole.STUDENT);
    expect(challenge.code).toMatch(/^\d{6}$/);
    expect(challenge.expiresAt).toBe(now + LOCAL_OTP_TTL_MS);
  });

  it("verifies the code and returns a local role token", () => {
    const service = new LocalOtpService();
    const challenge = service.request("tpo@example.edu", UserRole.TPO);

    expect(service.verify("TPO@example.edu", challenge.code)).toEqual({
      email: "tpo@example.edu",
      role: UserRole.TPO,
      token: "local:TPO:tpo@example.edu",
    });
  });

  it("rejects a wrong code and keeps the challenge usable", () => {
    const service = new LocalOtpService();
    const challenge = service.request("student@example.edu", UserRole.STUDENT);

    expect(() => service.verify("student@example.edu", wrongCode(challenge.code))).toThrow(/Incorrect local OTP/);
    expect(service.verify("student@example.edu", challenge.code).role).toBe(UserRole.STUDENT);
  });

  it("rejects an expired code", () => {
    let now = 1_000;
    const service = new LocalOtpService(() => now);
    const challenge = service.request("student@example.edu", UserRole.STUDENT);

    now += LOCAL_OTP_TTL_MS + 1;
    expect(() => service.verify("student@example.edu", challenge.code)).toThrow(/expired/i);
  });

  it("rejects after the maximum number of attempts", () => {
    const service = new LocalOtpService();
    const challenge = service.request("student@example.edu", UserRole.STUDENT);

    for (let i = 0; i < LOCAL_OTP_MAX_ATTEMPTS; i += 1) {
      expect(() => service.verify("student@example.edu", wrongCode(challenge.code))).toThrow(/Incorrect local OTP/);
    }
    expect(() => service.verify("student@example.edu", challenge.code)).toThrow(/Too many attempts/);
  });

  it("replaces the previous code when a new one is requested", () => {
    const service = new LocalOtpService();
    const first = service.request("student@example.edu", UserRole.STUDENT);
    const second = service.request("student@example.edu", UserRole.STUDENT);

    if (first.code !== second.code) {
      expect(() => service.verify("student@example.edu", first.code)).toThrow(/Incorrect local OTP/);
    }
    expect(service.verify("student@example.edu", second.code).role).toBe(UserRole.STUDENT);
  });

  it("rejects verification without a request", () => {
    const service = new LocalOtpService();
    expect(() => service.verify("missing@example.edu", "123456")).toThrow(/Request a local OTP first/);
  });

  it("rate limits excessive OTP requests per email within a window", () => {
    let now = 1_000;
    const service = new LocalOtpService(() => now);
    for (let i = 0; i < 5; i += 1) service.request("student@example.edu", UserRole.STUDENT);
    expect(() => service.request("student@example.edu", UserRole.STUDENT)).toThrow(/Too many OTP requests/);
    // A different email is unaffected.
    expect(service.request("other@example.edu", UserRole.STUDENT).code).toMatch(/^\d{6}$/);
    // After the window passes, issuance is allowed again.
    now += 61_000;
    expect(service.request("student@example.edu", UserRole.STUDENT).code).toMatch(/^\d{6}$/);
  });
});
