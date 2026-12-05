export const RESUME_ALLOWED_CONTENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;

export type ResumeContentType = (typeof RESUME_ALLOWED_CONTENT_TYPES)[number];

export const RESUME_ALLOWED_EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png"] as const;

export const RESUME_MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const RESUME_PRESIGN_UPLOAD_EXPIRES_SECONDS = 300; // 5 minutes
export const RESUME_PRESIGN_DOWNLOAD_EXPIRES_SECONDS = 300; // 5 minutes

export interface ResumeFileView {
  fileId: string;
  ownerId: string;
  kind: "RESUME";
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  status: "PENDING_UPLOAD" | "UPLOADED";
}

export interface CreateResumeUploadUrlRequest {
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface CreateResumeUploadUrlResponse {
  fileId: string;
  uploadUrl: string;
  method: "PUT";
  expiresInSeconds: number;
  requiredHeaders: Record<string, string>;
  maxSizeBytes: number;
  allowedContentTypes: readonly string[];
}

export interface CompleteResumeUploadRequest {
  fileId: string;
}

export interface CompleteResumeUploadResponse {
  file: ResumeFileView;
  profileResumeFileId: string;
}

export interface CreateFileDownloadUrlResponse {
  fileId: string;
  downloadUrl: string;
  expiresInSeconds: number;
  fileName: string;
  contentType: string;
}

export function isAllowedResumeContentType(value: string): value is ResumeContentType {
  return (RESUME_ALLOWED_CONTENT_TYPES as readonly string[]).includes(value.toLowerCase());
}

export function sanitizeFileName(name: string): string {
  // Keep it simple/safe: remove path separators and control chars, trim, cap length.
  const cleaned = Array.from(name)
    .map((ch) => {
      const code = ch.charCodeAt(0);
      if (code < 32 || code === 127 || ch === "\\" || ch === "/") return " ";
      return ch;
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  const fallback = "resume";
  const base = cleaned || fallback;
  return base.slice(0, 120);
}

export function getFileExtension(fileName: string): string | null {
  const idx = fileName.lastIndexOf(".");
  if (idx < 0 || idx === fileName.length - 1) return null;
  return fileName.slice(idx).toLowerCase();
}

export function resumeExtensionForContentType(contentType: string): string | null {
  switch (contentType.toLowerCase()) {
    case "application/pdf": return ".pdf";
    case "image/jpeg": return ".jpg";
    case "image/png": return ".png";
    default: return null;
  }
}

export function isAllowedResumeExtensionForContentType(fileName: string, contentType: string): boolean {
  const ext = getFileExtension(fileName);
  if (!ext) return false;
  const ct = contentType.toLowerCase();
  if (ct === "application/pdf") return ext === ".pdf";
  if (ct === "image/jpeg") return ext === ".jpg" || ext === ".jpeg";
  if (ct === "image/png") return ext === ".png";
  return false;
}
