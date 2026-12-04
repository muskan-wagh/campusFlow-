import { getAccessToken, signOut } from "./auth";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/v1";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) signOut();
    const msg = (data as { error?: { message?: string; code?: string } })?.error?.message ?? `Request failed (${res.status})`;
    const code = (data as { error?: { code?: string } })?.error?.code;
    throw new ApiError(res.status, msg, code);
  }
  return data as T;
}

export type MeResponse = {
  user: {
    userId: string;
    email: string;
    role: "STUDENT" | "TPO" | "RECRUITER";
    name?: string;
    status: "ACTIVE" | "INACTIVE";
  };
  studentProfile?: { completionPercentage: number; resumeUploaded: boolean };
};

export function getMe() {
  return apiFetch<MeResponse>("/me");
}
