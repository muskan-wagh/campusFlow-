export const MAX_RESUME_BYTES = 5 * 1024 * 1024;
export const ALLOWED_RESUME_TYPES: Record<string, string[]> = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
};

export type ProfileFormState = {
  fullName: string;
  phone: string;
  department: string;
  graduationYear: string;
  cgpa: string;
  skills: string;
};

export type ProfileFormErrors = Partial<Record<keyof ProfileFormState | "form" | "resume", string>>;

export function profileToForm(profile: { fullName?: string; phone?: string; department?: string; graduationYear?: number | null; cgpa?: number | null; skills?: string[] }): ProfileFormState {
  return {
    fullName: profile.fullName ?? "",
    phone: profile.phone ?? "",
    department: profile.department ?? "",
    graduationYear: profile.graduationYear == null ? "" : String(profile.graduationYear),
    cgpa: profile.cgpa == null ? "" : String(profile.cgpa),
    skills: (profile.skills ?? []).join(", "),
  };
}

export function validateProfileForm(form: ProfileFormState): ProfileFormErrors {
  const errors: ProfileFormErrors = {};
  const fullName = form.fullName.trim();
  const phone = form.phone.trim();
  const department = form.department.trim();
  const grad = form.graduationYear.trim();
  const cgpa = form.cgpa.trim();
  const skills = form.skills.split(",").map((s) => s.trim()).filter(Boolean);

  if (!fullName) errors.fullName = "Full name is required.";
  else if (fullName.length > 100) errors.fullName = "Full name must be 100 characters or less.";
  if (phone && !/^\+?[0-9\- ]{7,20}$/.test(phone)) errors.phone = "Enter a valid phone number.";
  if (department && department.length > 100) errors.department = "Department must be 100 characters or less.";
  if (grad) {
    const n = Number(grad);
    if (!Number.isInteger(n) || n < 1990 || n > 2100) errors.graduationYear = "Enter a valid graduation year (1990–2100).";
  }
  if (cgpa) {
    const n = Number(cgpa);
    if (!Number.isFinite(n) || n < 0 || n > 10) errors.cgpa = "CGPA must be between 0 and 10.";
  }
  if (skills.length > 30) errors.skills = "Use up to 30 skills.";
  if (skills.some((s) => s.length > 50)) errors.skills = "Each skill must be 50 characters or less.";
  return errors;
}

export function normalizeProfilePayload(form: ProfileFormState) {
  const grad = form.graduationYear.trim();
  const cgpa = form.cgpa.trim();
  return {
    fullName: form.fullName.trim(),
    phone: form.phone.trim(),
    department: form.department.trim(),
    graduationYear: grad ? Number(grad) : undefined,
    cgpa: cgpa ? Number(cgpa) : undefined,
    skills: form.skills.split(",").map((s) => s.trim()).filter(Boolean),
  };
}

export function getFileExtension(name: string) {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx).toLowerCase() : "";
}

export function guessMimeType(name: string): string | null {
  const ext = getFileExtension(name);
  if (ext === ".pdf") return "application/pdf";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  return null;
}

export function validateResumeFile(file: { name: string; type?: string | null; size?: number | null }): string | null {
  const ext = getFileExtension(file.name);
  const mime = (file.type || guessMimeType(file.name) || "").toLowerCase();
  const allowedExts = Object.values(ALLOWED_RESUME_TYPES).flat();
  if (!mime || !ALLOWED_RESUME_TYPES[mime] || !allowedExts.includes(ext)) {
    return "Only PDF, JPG, or PNG files are allowed.";
  }
  if (!ALLOWED_RESUME_TYPES[mime].includes(ext)) return "File extension does not match the selected file type.";
  if (typeof file.size === "number") {
    if (file.size <= 0) return "Selected file is empty.";
    if (file.size > MAX_RESUME_BYTES) return "File is too large. Maximum size is 5 MB.";
  }
  return null;
}
