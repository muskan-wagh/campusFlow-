import { getAccessToken, signOut } from "./auth";

const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:4000/v1";

export type MeResponse = {
  user: { userId: string; email: string; role: "STUDENT" | "TPO" | "RECRUITER"; name?: string; status: "ACTIVE" | "INACTIVE" };
  studentProfile?: { completionPercentage: number; resumeUploaded: boolean };
};

export async function getMe(): Promise<MeResponse> {
  const token = await getAccessToken();
  const res = await fetch(`${API_BASE}/me`, {
    headers: { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) await signOut();
    throw new Error((data as any)?.error?.message ?? `Request failed (${res.status})`);
  }
  return data as MeResponse;
}
