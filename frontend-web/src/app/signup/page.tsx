"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Icon } from "@/components/icon";
import { Alert } from "@/components/ui";
import {
  friendlyAuthError,
  isCognitoConfigured,
  startEmailOtpSignIn,
  storePendingAuth,
} from "@/lib/auth";

export default function SignUpPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cognitoEnabled = isCognitoConfigured();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const normalized = email.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setError("Enter a valid email address.");
      return;
    }
    setLoading(true);
    try {
      // startEmailOtpSignIn self-registers an unknown email as STUDENT and
      // emails a confirmation code. Existing accounts get a sign-in OTP.
      const { session, challenge } = await startEmailOtpSignIn(normalized);
      storePendingAuth(normalized, session, "STUDENT", challenge);
      router.push("/verify-otp");
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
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
          <p className="eyebrow">Get started</p>
          <h1>Your placements, all in one place.</h1>
          <p>
            Create your student account with your college email. We’ll send a code to verify it — no
            password to remember.
          </p>
          <ul className="auth-brand-points">
            <li>
              <Icon name="check" size={16} /> Find drives you are eligible for
            </li>
            <li>
              <Icon name="check" size={16} /> Apply once and track every status change
            </li>
            <li>
              <Icon name="check" size={16} />Get interview and offer updates in real time
            </li>
          </ul>
        </div>

        <p className="auth-brand-footer">CampusFlow · Secure placement management</p>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <Link href="/login" className="auth-back">
            <Icon name="chevron-left" size={15} /> Already have an account? Sign in
          </Link>
          <h2>Create your account</h2>
          <p>Student sign-up is open to all college email addresses.</p>

          {error ? (
            <div style={{ marginTop: 18 }}>
              <Alert tone="error" title="Sign-up failed">
                {error}
              </Alert>
            </div>
          ) : null}

          {cognitoEnabled ? (
            <form className="auth-form" onSubmit={onSubmit}>
              <div className="field">
                <label className="label" htmlFor="signup-email">
                  College email
                </label>
                <input
                  id="signup-email"
                  className="input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@college.edu"
                  autoComplete="email"
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
                {loading ? "Sending code…" : "Create account"}
              </button>
            </form>
          ) : (
            <Alert tone="warning" title="Sign-up is not configured">
              Set <span className="mono">NEXT_PUBLIC_COGNITO_CLIENT_ID</span> to enable account creation.
            </Alert>
          )}

          <p className="auth-footer-note">
            New accounts are created as Students. TPO and Recruiter accounts are provisioned by the
            placement office; those users should sign in instead.
          </p>
        </div>
      </section>
    </main>
  );
}
