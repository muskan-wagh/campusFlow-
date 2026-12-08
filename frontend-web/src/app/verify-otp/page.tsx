"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icon";
import { Alert } from "@/components/ui";
import {
  confirmEmailOtp,
  confirmLocalOtp,
  confirmSignUpAndSignIn,
  friendlyAuthError,
  getLocalPendingAuth,
  getPendingAuth,
  isCognitoConfigured,
  resendVerificationCode,
  startLocalOtpSignIn,
  storeLocalPendingAuth,
  storePendingAuth,
  type LocalPendingAuth,
  type PendingChallenge,
} from "@/lib/auth";
import { getMe, validateRole } from "@/lib/api";
import { roleHomePath, type UserRole } from "@/lib/roles";

export default function VerifyOtpPage() {
  const router = useRouter();
  const [pending] = useState(() => (typeof window === "undefined" ? null : getPendingAuth()));
  const [localPending, setLocalPending] = useState<LocalPendingAuth | null>(() =>
    typeof window === "undefined" ? null : getLocalPendingAuth(),
  );
  const [email] = useState(() => localPending?.email ?? pending?.email ?? "");
  const [session, setSession] = useState(pending?.session ?? "");
  const [challenge, setChallenge] = useState<PendingChallenge>(pending?.challenge ?? "EMAIL_OTP");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const isLocal = Boolean(localPending);
  // A self-registered Cognito user is UNCONFIRMED until the emailed sign-up
  // code is submitted; only then can an EMAIL_OTP sign-in challenge start.
  const isConfirmSignUp = !isLocal && challenge === "CONFIRM_SIGN_UP";
  // The role chosen on the sign-in screen. Only a claim until the backend
  // validates it against the server-side account role.
  const selectedRole: UserRole | null = localPending?.role ?? pending?.role ?? null;

  useEffect(() => {
    if (!localPending && (!pending || !isCognitoConfigured())) {
      router.replace("/login");
      return;
    }
    // A role selection is mandatory at sign-in; send users back if it is absent.
    if (!selectedRole) {
      router.replace("/login");
    }
  }, [localPending, pending, router, selectedRole]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!code.trim()) {
      setError("Enter the one-time code from your email.");
      return;
    }
    if (!selectedRole) {
      setError("Select your role on the sign-in screen before continuing.");
      return;
    }
    setLoading(true);
    try {
      if (isLocal) {
        await confirmLocalOtp(email, code);
      } else if (isConfirmSignUp) {
        const result = await confirmSignUpAndSignIn(email, code);
        if (result.next === "email-otp") {
          // Confirmed, but Cognito did not return a sign-in session: it sent a
          // fresh EMAIL_OTP code instead. Stay on this page for that code.
          setSession(result.session);
          setChallenge("EMAIL_OTP");
          storePendingAuth(email, result.session, selectedRole ?? undefined, "EMAIL_OTP");
          setCode("");
          setInfo("Email verified. We sent a sign-in code to your inbox - enter it to continue.");
          return;
        }
      } else {
        await confirmEmailOtp(email, session, code);
      }
      // The account role comes from the server, never from the dropdown. A
      // self-registered account is always STUDENT; selecting TPO/Recruiter at
      // sign-in is only a claim and must not lock a legitimate user out. Read
      // the authoritative role from /me, validate that known role with the
      // backend, and route to its dashboard. Permissions stay server-enforced.
      const me = await getMe();
      const role = me.user.role;
      await validateRole(role);
      router.replace(roleHomePath(role));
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
      if (isLocal && localPending) {
        const next = await startLocalOtpSignIn(email, localPending.role);
        setLocalPending(next);
        storeLocalPendingAuth(next);
        setInfo(`A new local code is ready: ${next.devCode}`);
      } else {
        // Resend is challenge-aware: a confirmation code is resent while the
        // account is unconfirmed, otherwise a fresh sign-in OTP is requested.
        const next = await resendVerificationCode(email, challenge);
        if (next.challenge === "EMAIL_OTP") {
          setSession(next.session);
          setChallenge("EMAIL_OTP");
          storePendingAuth(email, next.session, selectedRole ?? undefined, "EMAIL_OTP");
          setInfo("A new code is on its way to your inbox.");
        } else {
          setInfo(`A new confirmation code is on its way${next.destination ? ` to ${next.destination}` : ""}.`);
        }
      }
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
          <p className="eyebrow">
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
          <h2>{isLocal ? "Local OTP" : isConfirmSignUp ? "Confirm your email" : "Check your inbox"}</h2>
          <p>
            {isLocal ? (
              <>
                Local development mode for <strong>{email || "your email"}</strong>. Use the code below
                or check the backend terminal — no email is sent.
              </>
            ) : isConfirmSignUp ? (
              <>
                Your account was created. Enter the confirmation code we emailed to{" "}
                <strong>{email || "your email"}</strong> to activate it.
              </>
            ) : (
              <>
                We sent a one-time code to <strong>{email || "your email"}</strong>.
              </>
            )}
          </p>

          {isLocal && localPending?.devCode ? (
            <div style={{ marginTop: 18 }}>
              <Alert tone="info" title="Local demo code">
                <span className="mono" style={{ fontSize: 24, letterSpacing: 4 }}>
                  {localPending.devCode}
                </span>
              </Alert>
            </div>
          ) : null}

          <form className="auth-form" onSubmit={onSubmit}>
            <div className="field">
              <label className="label" htmlFor="code">
                {isConfirmSignUp ? "Confirmation code" : "One-time code"}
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
              {loading ? "Verifying…" : isConfirmSignUp ? "Confirm email" : "Verify and continue"}
            </button>
          </form>
          <div className="row" style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onResend} disabled={resending}>
              {resending
                ? "Resending…"
                : isLocal
                  ? "Generate new local code"
                  : isConfirmSignUp
                    ? "Resend confirmation code"
                    : "Resend code"}
            </button>
          </div>
          <p className="auth-footer-note">
            {isLocal
              ? "This local OTP is for development only. It never works in a deployed environment."
              : isConfirmSignUp
                ? "The confirmation code expires. If it expired, resend a fresh one."
                : "Didn't receive it? Check your spam folder, or resend a fresh code."}
          </p>
        </div>
      </section>
    </main>
  );
}
