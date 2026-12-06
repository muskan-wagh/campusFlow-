"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Icon } from "@/components/icon";
import { Alert } from "@/components/ui";
import {
  friendlyAuthError,
  isCognitoConfigured,
  isLocalDevAuthEnabled,
  isLocalOtpEnabled,
  signInLocalDev,
  startEmailOtpSignIn,
  startLocalOtpSignIn,
  storePendingAuth,
} from "@/lib/auth";
import { roleHomePath, ROLE_SELECT_OPTIONS, type UserRole } from "@/lib/roles";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  // No default selection: the user must explicitly pick a role to sign in.
  const [role, setRole] = useState<UserRole | "">("");
  const [loading, setLoading] = useState(false);
  const [localLoading, setLocalLoading] = useState(false);
  const [localOtpLoading, setLocalOtpLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cognitoEnabled = isCognitoConfigured();
  const localDevEnabled = isLocalDevAuthEnabled();
  const localOtpEnabled = isLocalOtpEnabled();

  function selectedRoleOrNull(): UserRole | null {
    return role === "" ? null : role;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const normalized = email.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setError("Enter a valid email address.");
      return;
    }
    const selectedRole = selectedRoleOrNull();
    if (!selectedRole) {
      setError("Select your role to continue.");
      return;
    }
    setLoading(true);
    try {
      const { session } = await startEmailOtpSignIn(normalized);
      storePendingAuth(normalized, session, selectedRole);
      router.push("/verify-otp");
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  function onLocalSignIn() {
    setError(null);
    const selectedRole = selectedRoleOrNull();
    if (!selectedRole) {
      setError("Select your role to continue.");
      return;
    }
    setLocalLoading(true);
    try {
      signInLocalDev(selectedRole);
      router.replace(roleHomePath(selectedRole));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start the local session.");
      setLocalLoading(false);
    }
  }

  async function onLocalOtpSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const normalized = email.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setError("Enter a valid email address.");
      return;
    }
    const selectedRole = selectedRoleOrNull();
    if (!selectedRole) {
      setError("Select your role to continue.");
      return;
    }
    setLocalOtpLoading(true);
    try {
      // The local backend validates the selected role and rejects unknown
      // values before issuing any OTP.
      await startLocalOtpSignIn(normalized, selectedRole);
      router.push("/verify-otp");
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLocalOtpLoading(false);
    }
  }

  const roleField = (idSuffix: string) => (
    <div className="field">
      <label className="label" htmlFor={`role-${idSuffix}`}>
        Role
      </label>
      <select
        id={`role-${idSuffix}`}
        name="role"
        className="select"
        value={role}
        onChange={(e) => setRole(e.target.value as UserRole)}
        required
      >
        <option value="" disabled>
          Select your role
        </option>
        {ROLE_SELECT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );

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
                {roleField("otp")}
                <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
                  {loading ? "Sending code…" : "Send one-time code"}
                </button>
              </form>
              <p className="auth-footer-note">
                Students can sign in with their email. TPO and recruiter accounts are provisioned by the
                placement office. Your selected role is verified against your account on the server.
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
                {roleField("local-dev")}
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  onClick={onLocalSignIn}
                  disabled={localLoading}
                >
                  {localLoading ? "Signing in…" : "Sign in"}
                </button>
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

          {localOtpEnabled ? (
            <>
              {cognitoEnabled || localDevEnabled ? <div className="auth-divider">or</div> : null}
              <div className="auth-dev-card" aria-labelledby="local-otp-heading">
                <div className="auth-dev-head">
                  <h3 id="local-otp-heading">Local OTP (no email)</h3>
                  <span className="auth-dev-badge">Dev only</span>
                </div>
                <p className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
                  Use this when the Cognito email does not arrive. The local backend generates the code
                  and shows it on the next screen and in the backend terminal. It never works against
                  deployed AWS.
                </p>
                <form className="auth-form" onSubmit={onLocalOtpSubmit}>
                  <div className="field">
                    <label className="label" htmlFor="local-otp-email">
                      Email
                    </label>
                    <input
                      id="local-otp-email"
                      className="input"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@college.edu"
                      autoComplete="email"
                      required
                    />
                  </div>
                  {roleField("local-otp")}
                  <button type="submit" className="btn btn-secondary btn-block" disabled={localOtpLoading}>
                    {localOtpLoading ? "Generating…" : "Send local code"}
                  </button>
                </form>
                <div className="local-dev-note">
                  <Icon name="shield" size={15} />
                  <span>
                    Dev-only fallback. Disable it with{" "}
                    <span className="mono">NEXT_PUBLIC_LOCAL_OTP_ENABLED=false</span>.
                  </span>
                </div>
              </div>
            </>
          ) : null}

          {!cognitoEnabled && !localDevEnabled && !localOtpEnabled ? (
            <Alert tone="warning" title="Sign-in is not configured">
              Set <span className="mono">NEXT_PUBLIC_COGNITO_CLIENT_ID</span> to enable email OTP sign-in.
            </Alert>
          ) : null}
        </div>
      </section>
    </main>
  );
}
