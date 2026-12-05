"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import posthog from "posthog-js";
import { Icon } from "@/components/icon";
import { Alert } from "@/components/ui";
import {
  confirmEmailOtp,
  friendlyAuthError,
  getPendingAuth,
  isCognitoConfigured,
  startEmailOtpSignIn,
  storePendingAuth,
} from "@/lib/auth";
import { getMe } from "@/lib/api";
import { roleHomePath } from "@/lib/roles";
import { posthogAppLogger } from "@/lib/posthog-logs";

export default function VerifyOtpPage() {
  const router = useRouter();
  const [pending] = useState(() => (typeof window === "undefined" ? null : getPendingAuth()));
  const [email, setEmail] = useState(pending?.email ?? "");
  const [session, setSession] = useState(pending?.session ?? "");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!pending || !isCognitoConfigured()) {
      router.replace("/login");
    }
  }, [pending, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!code.trim()) {
      setError("Enter the one-time code from your email.");
      return;
    }
    setLoading(true);
    try {
      await confirmEmailOtp(email, session, code);
      const me = await getMe();
      const userId = me.user.userId.trim();
      if (userId) {
        posthog.identify(userId, {
          email: me.user.email,
          name: me.user.name,
          role: me.user.role,
        });
      }
      posthog.capture("email_otp_verified", { role: me.user.role });
      posthogAppLogger.info("email OTP sign-in verified", { authentication_method: "email_otp" });
      router.replace(roleHomePath(me.user.role));
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  async function onResend() {
    setError(null);
    setInfo(null);
    setResending(true);
    try {
      const next = await startEmailOtpSignIn(email);
      setSession(next.session);
      storePendingAuth(email, next.session);
      setInfo("A new code is on its way to your inbox.");
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setResending(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-brand-panel" aria-label="About CampusFlow">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            <span>C</span>
          </span>
          <span className="brand-copy">
            <strong>CampusFlow</strong>
            <small>Placement OS</small>
          </span>
        </Link>
        <div className="auth-brand-copy">
          <p className="eyebrow" style={{ color: "#a5b4fc" }}>
            One step away
          </p>
          <h1>Your placement workspace is ready.</h1>
          <p>
            Enter the one-time code from your email to open your dashboard. Codes expire quickly for
            your security.
          </p>
        </div>
        <p className="auth-brand-footer">CampusFlow · Secure placement management</p>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <Link href="/login" className="auth-back">
            <Icon name="chevron-left" size={15} /> Change email
          </Link>
          <h2>Check your inbox</h2>
          <p>
            We sent a one-time code to <strong>{email || "your email"}</strong>.
          </p>

          <form className="auth-form" onSubmit={onSubmit}>
            <div className="field">
              <label className="label" htmlFor="code">
                One-time code
              </label>
              <input
                id="code"
                className="input"
                inputMode="numeric"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter the 6-digit code"
                autoComplete="one-time-code"
                required
              />
            </div>
            {error ? (
              <Alert tone="error" title="Verification failed">
                {error}
              </Alert>
            ) : null}
            {info ? <Alert tone="success">{info}</Alert> : null}
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? "Verifying…" : "Verify and continue"}
            </button>
          </form>
          <div className="row" style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onResend} disabled={resending}>
              {resending ? "Resending…" : "Resend code"}
            </button>
          </div>
          <p className="auth-footer-note">
            Didn&apos;t receive it? Check your spam folder, or resend a fresh code.
          </p>
        </div>
      </section>
    </main>
  );
}
