import { getAccessToken, signOut } from "./auth";

const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:4000/v1";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export type MeResponse = {
  user: { userId: string; email: string; role: "STUDENT" | "TPO" | "RECRUITER"; name?: string; status: "ACTIVE" | "INACTIVE" };
  studentProfile?: { completionPercentage: number; resumeUploaded: boolean };
};

export type StudentProfile = {
  userId: string;
  fullName: string;
  phone: string;
  email: string;
  department: string;
  graduationYear: number | null;
  cgpa: number | null;
  skills: string[];
  resumeFileId?: string;
  completionPercentage: number;
  updatedAt: string;
};

export type UpsertStudentProfileRequest = {
  fullName?: string;
  phone?: string;
  department?: string;
  graduationYear?: number;
  cgpa?: number;
  skills?: string[];
};

export type ResumeUploadUrlResponse = {
  fileId: string;
  uploadUrl: string;
  method: "PUT";
  expiresInSeconds: number;
  requiredHeaders: Record<string, string>;
  maxSizeBytes: number;
  allowedContentTypes: readonly string[];
};

export type CompleteResumeUploadResponse = {
  file: { fileId: string; fileName: string; contentType: string; sizeBytes: number; uploadedAt: string; status: "PENDING_UPLOAD" | "UPLOADED" };
  profileResumeFileId: string;
};

export type FileDownloadUrlResponse = { fileId: string; downloadUrl: string; expiresInSeconds: number; fileName: string; contentType: string };

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) await signOut();
    const msg = (data as { error?: { message?: string } })?.error?.message ?? `Request failed (${res.status})`;
    const code = (data as { error?: { code?: string } })?.error?.code;
    throw new ApiError(res.status, msg, code);
  }
  return data as T;
}

export function getMe(): Promise<MeResponse> { return apiFetch<MeResponse>("/me"); }
export function getStudentProfile(): Promise<StudentProfile> { return apiFetch<StudentProfile>("/students/me/profile"); }
export function updateStudentProfile(payload: UpsertStudentProfileRequest): Promise<StudentProfile> {
  return apiFetch<StudentProfile>("/students/me/profile", { method: "PUT", body: JSON.stringify(payload) });
}
export function createResumeUploadUrl(payload: { fileName: string; contentType: string; sizeBytes: number }): Promise<ResumeUploadUrlResponse> {
  return apiFetch<ResumeUploadUrlResponse>("/files/resume/upload-url", { method: "POST", body: JSON.stringify(payload) });
}
export function completeResumeUpload(payload: { fileId: string }): Promise<CompleteResumeUploadResponse> {
  return apiFetch<CompleteResumeUploadResponse>("/files/resume/complete", { method: "POST", body: JSON.stringify(payload) });
}
export function getFileDownloadUrl(fileId: string): Promise<FileDownloadUrlResponse> {
  return apiFetch<FileDownloadUrlResponse>(`/files/${encodeURIComponent(fileId)}/download-url`);
}
