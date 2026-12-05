"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import posthog from "posthog-js";
import { Icon } from "@/components/icon";
import { Alert } from "@/components/ui";
import {
  friendlyAuthError,
  isCognitoConfigured,
  isLocalDevAuthEnabled,
  signInLocalDev,
  startEmailOtpSignIn,
  storePendingAuth,
} from "@/lib/auth";
import { roleHomePath, type UserRole } from "@/lib/roles";
import { posthogAppLogger } from "@/lib/posthog-logs";

const LOCAL_ROLES: Array<{ role: UserRole; label: string; description: string }> = [
  { role: "STUDENT", label: "Student", description: "Drives, applications, offers" },
  { role: "TPO", label: "TPO", description: "Full placement office access" },
  { role: "RECRUITER", label: "Recruiter", description: "Assigned drives & candidates" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [localLoading, setLocalLoading] = useState<UserRole | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cognitoEnabled = isCognitoConfigured();
  const localDevEnabled = isLocalDevAuthEnabled();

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
      const { session } = await startEmailOtpSignIn(normalized);
      posthog.capture("email_otp_requested");
      posthogAppLogger.info("email OTP sign-in requested", { authentication_method: "email_otp" });
      storePendingAuth(normalized, session);
      router.push("/verify-otp");
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  function onLocalSignIn(role: UserRole) {
    setError(null);
    setLocalLoading(role);
    try {
      signInLocalDev(role);
      router.replace(roleHomePath(role));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start the local session.");
      setLocalLoading(null);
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
            Campus placements, orchestrated
          </p>
          <h1>One calm place for every placement conversation.</h1>
          <p>
            Students discover and apply to drives. Recruiters move candidates through every round. The
            placement office sees the whole picture in real time.
          </p>
          <ul className="auth-brand-points">
            <li>
              <Icon name="check" size={16} /> Verified profiles and transparent eligibility
            </li>
            <li>
              <Icon name="check" size={16} /> A single status trail from application to offer
            </li>
            <li>
              <Icon name="check" size={16} /> Role-scoped access for students, TPOs and recruiters
            </li>
          </ul>
        </div>

        <p className="auth-brand-footer">CampusFlow · Secure placement management</p>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <Link href="/" className="auth-back">
            <Icon name="chevron-left" size={15} /> Back to home
          </Link>
          <h2>Welcome back</h2>
          <p>
            {cognitoEnabled
              ? "Sign in with your college email. We’ll send a one-time code."
              : "Sign in to continue to your placement workspace."}
          </p>

          {error ? (
            <div style={{ marginTop: 18 }}>
              <Alert tone="error" title="Sign-in failed">
                {error}
              </Alert>
            </div>
          ) : null}

          {cognitoEnabled ? (
            <>
              <form className="auth-form" onSubmit={onSubmit}>
                <div className="field">
                  <label className="label" htmlFor="email">
                    College email
                  </label>
                  <input
                    id="email"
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
                  {loading ? "Sending code…" : "Send one-time code"}
                </button>
              </form>
              <p className="auth-footer-note">
                Students can sign in with their email. TPO and recruiter accounts are provisioned by the
                placement office.
              </p>
            </>
          ) : null}

          {localDevEnabled ? (
            <>
              {cognitoEnabled ? (
                <div className="auth-divider">or</div>
              ) : null}
              <div className="auth-dev-card" aria-labelledby="local-dev-heading">
                <div className="auth-dev-head">
                  <h3 id="local-dev-heading">Local development sign-in</h3>
                  <span className="auth-dev-badge">Local only</span>
                </div>
                <p className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
                  Cognito is not configured, so the frontend uses the backend&apos;s local dev tokens.
                  These sessions never work in a deployed environment.
                </p>
                <div className="login-role-grid">
                  {LOCAL_ROLES.map((option) => (
                    <button
                      key={option.role}
                      type="button"
                      className="login-role-button"
                      onClick={() => onLocalSignIn(option.role)}
                      disabled={localLoading !== null}
                    >
                      <strong>{localLoading === option.role ? "Signing in…" : option.label}</strong>
                      <span>{option.description}</span>
                    </button>
                  ))}
                </div>
                <div className="local-dev-note">
                  <Icon name="shield" size={15} />
                  <span>
                    Uses <span className="mono">Bearer local-*</span> tokens accepted only by the local
                    backend. Configure <span className="mono">NEXT_PUBLIC_COGNITO_CLIENT_ID</span> to
                    switch to the real email OTP flow.
                  </span>
                </div>
              </div>
            </>
          ) : null}

          {!cognitoEnabled && !localDevEnabled ? (
            <Alert tone="warning" title="Sign-in is not configured">
              Set <span className="mono">NEXT_PUBLIC_COGNITO_CLIENT_ID</span> to enable email OTP sign-in.
            </Alert>
          ) : null}
        </div>
      </section>
    </main>
  );
}
