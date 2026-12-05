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

export type StudentProfileCompletion = {
  userId: string;
  completionPercentage: number;
  missingFields: string[];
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

export type ResumeFileView = {
  fileId: string;
  ownerId: string;
  kind: "RESUME";
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  status: "PENDING_UPLOAD" | "UPLOADED";
};

export type CompleteResumeUploadResponse = {
  file: ResumeFileView;
  profileResumeFileId: string;
};

export type FileDownloadUrlResponse = {
  fileId: string;
  downloadUrl: string;
  expiresInSeconds: number;
  fileName: string;
  contentType: string;
};

export function getMe() {
  return apiFetch<MeResponse>("/me");
}

export function getStudentProfile() {
  return apiFetch<StudentProfile>("/students/me/profile");
}

export function updateStudentProfile(payload: UpsertStudentProfileRequest) {
  return apiFetch<StudentProfile>("/students/me/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function getStudentProfileCompletion() {
  return apiFetch<StudentProfileCompletion>("/students/me/profile/completion");
}

export function createResumeUploadUrl(payload: { fileName: string; contentType: string; sizeBytes: number }) {
  return apiFetch<ResumeUploadUrlResponse>("/files/resume/upload-url", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function completeResumeUpload(payload: { fileId: string }) {
  return apiFetch<CompleteResumeUploadResponse>("/files/resume/complete", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getFileDownloadUrl(fileId: string) {
  return apiFetch<FileDownloadUrlResponse>(`/files/${encodeURIComponent(fileId)}/download-url`);
}
