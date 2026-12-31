"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Icon } from "@/components/icon";
import { Alert } from "@/components/ui";
import {
  friendlyAuthError,
  startEmailOtpSignIn,
  storePendingAuth,
} from "@/lib/auth";
import { ROLE_SELECT_OPTIONS, type UserRole } from "@/lib/roles";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  // No default selection: the user must explicitly pick a role to sign in.
  const [role, setRole] = useState<UserRole | "">("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const normalized = email.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setError("Enter a valid email address.");
      return;
    }
    if (role === "") {
      setError("Select your role to continue.");
      return;
    }
    setLoading(true);
    try {
      const { session, challenge } = await startEmailOtpSignIn(normalized);
      storePendingAuth(normalized, session, role, challenge);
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
          <p className="eyebrow">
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
          <p>Sign in with your college email. We’ll send a one-time code.</p>

          {error ? (
            <div style={{ marginTop: 18 }}>
              <Alert tone="error" title="Sign-in failed">
                {error}
              </Alert>
            </div>
          ) : null}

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
            <div className="field">
              <label className="label" htmlFor="role-otp">
                Role
              </label>
              <select
                id="role-otp"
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
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? "Sending code…" : "Send one-time code"}
            </button>
          </form>
          <p className="auth-footer-note">
            New accounts are created as Students. Select TPO or Recruiter only if the placement office
            already provisioned your account — your role is verified by the server after sign-in.
          </p>
        </div>
      </section>
    </main>
  );
}
