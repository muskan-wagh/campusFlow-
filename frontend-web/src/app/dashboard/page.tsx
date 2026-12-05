"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getAccessToken, signOut } from "@/lib/auth";
import { getMe, type MeResponse } from "@/lib/api";

function DashboardInner() {
  const router = useRouter();
  const search = useSearchParams();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/login");
      return;
    }
    getMe()
      .then(setMe)
      .catch((e) => {
        setError(e instanceof Error ? e.message : "Failed to load profile");
      });
  }, [router]);

  function logout() {
    signOut();
    router.replace("/login");
  }

  const roleHint = search.get("role");
  return (
    <main style={{ maxWidth: 800, margin: "40px auto", padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1 style={{ fontSize: 28 }}>CampusFlow Dashboard</h1>
        <button onClick={logout} style={{ padding: "10px 14px", border: "1px solid #ccc", borderRadius: 8, background: "white" }}>Log out</button>
      </div>
      {error && <div role="alert" style={{ background: "#fff1f0", color: "#a8071a", padding: 12, borderRadius: 8, margin: "16px 0" }}>{error}</div>}
      {!me && !error && <p>Loading your profile...</p>}
      {me && (
        <div style={{ marginTop: 20, padding: 20, border: "1px solid #e5e5e5", borderRadius: 12 }}>
          <p><strong>Email:</strong> {me.user.email}</p>
          <p><strong>Role:</strong> {me.user.role}</p>
          <p><strong>User ID:</strong> {me.user.userId}</p>
          {me.studentProfile && (
            <p><strong>Profile completion:</strong> {me.studentProfile.completionPercentage}% {me.studentProfile.resumeUploaded ? "(resume uploaded)" : "(no resume)"}</p>
          )}
          {me.user.role === "STUDENT" && (
            <p style={{ marginTop: 16 }}>
              <a href="/student/profile" style={{ color: "#1f5eff", fontWeight: 600 }}>Go to My Profile →</a>
            </p>
          )}
          <p style={{ marginTop: 16, color: "#666" }}>
            Role shell ({me.user.role || roleHint}). More role-specific screens will be added in subsequent tasks.
          </p>
        </div>
      )}
    </main>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<main style={{ padding: 24, fontFamily: "system-ui, sans-serif" }}>Loading...</main>}>
      <DashboardInner />
    </Suspense>
  );
}
