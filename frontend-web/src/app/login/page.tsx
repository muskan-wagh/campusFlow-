"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { friendlyAuthError, isCognitoConfigured, startEmailOtpSignIn, storePendingAuth } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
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
    if (!isCognitoConfigured()) {
      setError("Cognito is not configured. Set NEXT_PUBLIC_COGNITO_CLIENT_ID in frontend-web/.env.local.");
      return;
    }
    setLoading(true);
    try {
      const { session } = await startEmailOtpSignIn(normalized);
      storePendingAuth(normalized, session);
      router.push("/verify-otp");
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 480, margin: "48px auto", padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ fontSize: 28, marginBottom: 8 }}>Sign in to CampusFlow</h1>
      <p style={{ color: "#555", marginBottom: 24 }}>Use your email to receive a one-time code.</p>
      <form onSubmit={onSubmit}>
        <label htmlFor="email" style={{ display: "block", marginBottom: 6, fontWeight: 600 }}>Email</label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@college.edu"
          autoComplete="email"
          required
          style={{ width: "100%", padding: 12, fontSize: 16, border: "1px solid #ccc", borderRadius: 8, marginBottom: 16 }}
        />
        {error && <div role="alert" style={{ background: "#fff1f0", color: "#a8071a", padding: 12, borderRadius: 8, marginBottom: 16 }}>{error}</div>}
        <button
          type="submit"
          disabled={loading}
          style={{ width: "100%", padding: 12, fontSize: 16, background: "#1f5eff", color: "white", border: 0, borderRadius: 8, cursor: loading ? "default" : "pointer" }}
        >
          {loading ? "Sending code..." : "Send OTP"}
        </button>
      </form>
      <p style={{ marginTop: 16, color: "#666", fontSize: 14 }}>
        Students can sign in with their email. TPO/Recruiter accounts are provisioned by administrators.
      </p>
    </main>
  );
}
