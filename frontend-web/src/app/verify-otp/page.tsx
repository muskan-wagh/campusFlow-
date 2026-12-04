"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { confirmEmailOtp, friendlyAuthError, getPendingAuth, startEmailOtpSignIn, storePendingAuth } from "@/lib/auth";
import { getMe } from "@/lib/api";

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
    if (!pending) {
      router.replace("/login");
    }
  }, [pending, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!code.trim()) { setError("Enter the OTP code."); return; }
    setLoading(true);
    try {
      await confirmEmailOtp(email, session, code);
      const me = await getMe();
      const role = me.user.role;
      if (role === "TPO") router.replace("/dashboard?role=tpo");
      else if (role === "RECRUITER") router.replace("/dashboard?role=recruiter");
      else router.replace("/dashboard?role=student");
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
      setInfo("A new code was sent to your email.");
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setResending(false);
    }
  }

  return (
    <main style={{ maxWidth: 480, margin: "48px auto", padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ fontSize: 28, marginBottom: 8 }}>Verify your email</h1>
      <p style={{ color: "#555", marginBottom: 24 }}>Enter the code sent to <strong>{email || "your email"}</strong>.</p>
      <form onSubmit={onSubmit}>
        <label htmlFor="code" style={{ display: "block", marginBottom: 6, fontWeight: 600 }}>One-time code</label>
        <input
          id="code"
          inputMode="numeric"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Enter code"
          autoComplete="one-time-code"
          style={{ width: "100%", padding: 12, fontSize: 16, border: "1px solid #ccc", borderRadius: 8, marginBottom: 16 }}
        />
        {error && <div role="alert" style={{ background: "#fff1f0", color: "#a8071a", padding: 12, borderRadius: 8, marginBottom: 16 }}>{error}</div>}
        {info && <div role="status" style={{ background: "#f0f9f2", color: "#1a5a2b", padding: 12, borderRadius: 8, marginBottom: 16 }}>{info}</div>}
        <button type="submit" disabled={loading} style={{ width: "100%", padding: 12, fontSize: 16, background: "#1f5eff", color: "white", border: 0, borderRadius: 8, cursor: loading ? "default" : "pointer", marginBottom: 12 }}>
          {loading ? "Verifying..." : "Verify and continue"}
        </button>
      </form>
      <div style={{ display: "flex", gap: 12 }}>
        <button onClick={onResend} disabled={resending} style={{ padding: "10px 12px", background: "transparent", border: "1px solid #ccc", borderRadius: 8 }}>
          {resending ? "Resending..." : "Resend code"}
        </button>
        <button onClick={() => router.push("/login")} style={{ padding: "10px 12px", background: "transparent", border: "1px solid #ccc", borderRadius: 8 }}>
          Change email
        </button>
      </div>
    </main>
  );
}
