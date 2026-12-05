"use client";

import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import posthog from "posthog-js";
import { getAccessToken } from "@/lib/auth";
import { useSession } from "@/components/session";
import {
  ApiError,
  completeResumeUpload,
  createResumeUploadUrl,
  getFileDownloadUrl,
  getMe,
  getStudentProfile,
  updateStudentProfile,
  type StudentProfile,
} from "@/lib/api";

import {
  validateProfileForm,
  normalizeProfilePayload,
  validateResumeFile as validateResumeFileInput,
  type ProfileFormState as FormState,
  type ProfileFormErrors as FormErrors,
} from "./profile-utils";

function toForm(profile: StudentProfile): FormState {
  return {
    fullName: profile.fullName ?? "",
    phone: profile.phone ?? "",
    department: profile.department ?? "",
    graduationYear: profile.graduationYear == null ? "" : String(profile.graduationYear),
    cgpa: profile.cgpa == null ? "" : String(profile.cgpa),
    skills: (profile.skills ?? []).join(", "),
  };
}



function uploadFileToPresignedUrl(url: string, file: File, headers: Record<string, string>, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Upload failed (${xhr.status}). Please try again.`));
    };
    xhr.onerror = () => reject(new Error("Upload failed due to a network error. Please check your connection and try again."));
    xhr.send(file);
  });
}

export default function StudentProfilePage() {
  const router = useRouter();
  const { signOut } = useSession();
  const didInit = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [form, setForm] = useState<FormState>({ fullName: "", phone: "", department: "", graduationYear: "", cgpa: "", skills: "" });
  const [errors, setErrors] = useState<FormErrors>({});
  const [pageError, setPageError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeProgress, setResumeProgress] = useState<number | null>(null);
  const [resumeMessage, setResumeMessage] = useState<string | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);

  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;
    if (!getAccessToken()) { router.replace("/login"); return; }
    (async () => {
      try {
        const me = await getMe();
        if (me.user.role !== "STUDENT") {
          setPageError("This page is only available to student accounts.");
          setLoading(false);
          return;
        }
        const p = await getStudentProfile();
        setProfile(p);
        setForm(toForm(p));
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) { signOut(); router.replace("/login"); return; }
        setPageError(e instanceof Error ? e.message : "Failed to load profile.");
      } finally {
        setLoading(false);
      }
    })();
  }, [router, signOut]);

  const completion = profile?.completionPercentage ?? 0;
  const completionLabel = useMemo(() => {
    if (completion >= 100) return "Complete";
    if (completion >= 60) return "Almost there";
    return "Needs attention";
  }, [completion]);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
    setSuccess(null);
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    setSuccess(null);
    const nextErrors = validateProfileForm(form);
    if (Object.keys(nextErrors).length > 0) { setErrors(nextErrors); return; }
    setSaving(true);
    setErrors({});
    try {
      const updated = await updateStudentProfile(normalizeProfilePayload(form));
      setProfile(updated);
      setForm(toForm(updated));
      posthog.capture("student_profile_saved", { completion_percentage: updated.completionPercentage });
      setSuccess("Profile saved successfully.");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { signOut(); router.replace("/login"); return; }
      if (e instanceof ApiError && e.status === 403) { setErrors({ form: "You do not have permission to update this profile." }); return; }
      setErrors({ form: e instanceof Error ? e.message : "Failed to save profile." });
    } finally {
      setSaving(false);
    }
  }

  async function onResumeSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setResumeError(null);
    setResumeMessage(null);
    const validationError = validateResumeFileInput(file);
    if (validationError) { setResumeError(validationError); return; }
    if (profile?.resumeFileId) {
      const ok = window.confirm("Replace your existing resume with this file?");
      if (!ok) return;
    }

    setResumeBusy(true);
    setResumeProgress(0);
    try {
      const upload = await createResumeUploadUrl({ fileName: file.name, contentType: file.type, sizeBytes: file.size });
      await uploadFileToPresignedUrl(upload.uploadUrl, file, upload.requiredHeaders, setResumeProgress);
      const completed = await completeResumeUpload({ fileId: upload.fileId });
      setProfile((prev) => prev ? { ...prev, resumeFileId: completed.profileResumeFileId, completionPercentage: Math.max(prev.completionPercentage, prev.resumeFileId ? prev.completionPercentage : prev.completionPercentage) } : prev);
      // Refresh profile to get accurate completion percentage from backend
      const refreshed = await getStudentProfile();
      setProfile(refreshed);
      setForm(toForm(refreshed));
      posthog.capture("resume_uploaded", { file_type: file.type, replaced_existing_resume: Boolean(profile?.resumeFileId) });
      setResumeMessage(`Resume uploaded: ${completed.file.fileName}`);
      setResumeProgress(100);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { signOut(); router.replace("/login"); return; }
      setResumeError(err instanceof Error ? err.message : "Resume upload failed.");
      setResumeProgress(null);
    } finally {
      setResumeBusy(false);
    }
  }

  async function onDownloadResume() {
    if (!profile?.resumeFileId) return;
    setResumeError(null);
    setResumeMessage(null);
    try {
      const dl = await getFileDownloadUrl(profile.resumeFileId);
      window.open(dl.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { signOut(); router.replace("/login"); return; }
      setResumeError(err instanceof Error ? err.message : "Could not get resume download link.");
    }
  }

  function logout() { signOut(); router.replace("/login"); }

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: "24px 16px 48px", fontFamily: "system-ui, sans-serif", color: "#1a1a1a" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "flex-start", flexWrap: "wrap", marginBottom: 24 }}>
        <div>
          <p style={{ margin: 0, color: "#1f5eff", fontWeight: 600, fontSize: 14 }}>CampusFlow Student</p>
          <h1 style={{ margin: "6px 0 8px", fontSize: 32, lineHeight: 1.2 }}>My Profile</h1>
          <p style={{ margin: 0, color: "#555", maxWidth: 640 }}>Keep your details and resume up to date so you can apply to placement drives without delays.</p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button onClick={() => router.push("/dashboard")} style={secondaryBtn}>Dashboard</button>
          <button onClick={logout} style={secondaryBtn}>Log out</button>
        </div>
      </div>

      {loading && <div style={card}><p style={{ margin: 0, color: "#555" }}>Loading your profile...</p></div>}
      {!loading && pageError && <div role="alert" style={{ ...card, background: "#fff1f0", borderColor: "#ffa39e", color: "#a8071a" }}>{pageError}</div>}

      {!loading && !pageError && profile && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20 }}>
          <section style={{ ...card, gridColumn: "1 / -1" }} aria-label="Profile completion">
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <div>
                <h2 style={sectionTitle}>Profile completion</h2>
                <p style={{ margin: "4px 0 0", color: "#555" }}>{completionLabel}. A complete profile helps recruiters evaluate your application.</p>
              </div>
              <div style={{ fontSize: 28, fontWeight: 700, color: "#1f5eff" }}>{completion}%</div>
            </div>
            <div style={{ marginTop: 14, background: "#e9eefc", borderRadius: 999, height: 12, overflow: "hidden" }} aria-hidden="true">
              <div style={{ width: `${Math.min(100, Math.max(0, completion))}%`, height: "100%", background: "#1f5eff", borderRadius: 999, transition: "width 0.2s ease" }} />
            </div>
            <p style={{ margin: "10px 0 0", color: "#666", fontSize: 14 }}>
              {profile.resumeFileId ? "Resume uploaded." : "No resume uploaded yet."} {completion < 100 ? "Complete missing fields to reach 100%." : "You're ready to apply."}
            </p>
          </section>

          <section style={{ ...card, gridColumn: "span 2" }}>
            <h2 style={sectionTitle}>Personal & academic details</h2>
            <p style={{ margin: "4px 0 20px", color: "#555" }}>Use accurate information. This will be used for eligibility and recruiter review.</p>
            {errors.form && <div role="alert" style={errorBox}>{errors.form}</div>}
            {success && <div role="status" style={successBox}>{success}</div>}
            <form onSubmit={onSave} noValidate>
              <div style={grid2}>
                <Field label="Full name" htmlFor="fullName" required error={errors.fullName}>
                  <input id="fullName" name="fullName" value={form.fullName} onChange={(e) => setField("fullName", e.target.value)} style={inputStyle(!!errors.fullName)} maxLength={100} autoComplete="name" />
                </Field>
                <Field label="Email" htmlFor="email" hint="Email comes from your sign-in account.">
                  <input id="email" name="email" value={profile.email} disabled style={{ ...inputStyle(false), background: "#f6f7f9", color: "#555" }} />
                </Field>
                <Field label="Phone" htmlFor="phone" error={errors.phone} hint="Optional. Include country code if needed.">
                  <input id="phone" name="phone" value={form.phone} onChange={(e) => setField("phone", e.target.value)} style={inputStyle(!!errors.phone)} placeholder="+91 9876543210" autoComplete="tel" />
                </Field>
                <Field label="Department" htmlFor="department" error={errors.department}>
                  <input id="department" name="department" value={form.department} onChange={(e) => setField("department", e.target.value)} style={inputStyle(!!errors.department)} placeholder="Computer Science" />
                </Field>
                <Field label="Graduation year" htmlFor="graduationYear" error={errors.graduationYear}>
                  <input id="graduationYear" name="graduationYear" value={form.graduationYear} onChange={(e) => setField("graduationYear", e.target.value)} style={inputStyle(!!errors.graduationYear)} inputMode="numeric" placeholder="2026" />
                </Field>
                <Field label="CGPA" htmlFor="cgpa" error={errors.cgpa} hint="0–10 scale.">
                  <input id="cgpa" name="cgpa" value={form.cgpa} onChange={(e) => setField("cgpa", e.target.value)} style={inputStyle(!!errors.cgpa)} inputMode="decimal" placeholder="8.5" />
                </Field>
              </div>
              <div style={{ marginTop: 16 }}>
                <Field label="Skills" htmlFor="skills" error={errors.skills} hint="Comma-separated (e.g. React, TypeScript, SQL).">
                  <textarea id="skills" name="skills" value={form.skills} onChange={(e) => setField("skills", e.target.value)} style={{ ...inputStyle(!!errors.skills), minHeight: 96, resize: "vertical" }} placeholder="React, TypeScript, Node.js" />
                </Field>
              </div>
              <div style={{ marginTop: 20, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                <button type="submit" disabled={saving} style={primaryBtn(saving)}>
                  {saving ? "Saving..." : "Save profile"}
                </button>
                <span style={{ color: "#666", fontSize: 14 }}>Last updated: {formatDate(profile.updatedAt)}</span>
              </div>
            </form>
          </section>

          <section style={card}>
            <h2 style={sectionTitle}>Resume</h2>
            <p style={{ margin: "4px 0 16px", color: "#555" }}>Upload a PDF, JPG, or PNG (max 5 MB). You can replace it later.</p>
            <div style={{ padding: 14, border: "1px solid #e5e5e5", borderRadius: 10, background: "#fafafa" }}>
              <p style={{ margin: 0, fontWeight: 600 }}>{profile.resumeFileId ? "Resume on file" : "No resume uploaded"}</p>
              <p style={{ margin: "6px 0 0", color: "#666", fontSize: 14 }}>
                {profile.resumeFileId ? "A resume is linked to your profile. You can download it or upload a replacement." : "Upload your resume to improve profile completion and apply faster."}
              </p>
            </div>
            {resumeError && <div role="alert" style={{ ...errorBox, marginTop: 14 }}>{resumeError}</div>}
            {resumeMessage && <div role="status" style={{ ...successBox, marginTop: 14 }}>{resumeMessage}</div>}
            {resumeBusy && (
              <div style={{ marginTop: 14 }}>
                <p style={{ margin: "0 0 8px", fontSize: 14, color: "#444" }}>Uploading... {resumeProgress ?? 0}%</p>
                <div style={{ background: "#e9eefc", borderRadius: 999, height: 10, overflow: "hidden" }}>
                  <div style={{ width: `${resumeProgress ?? 5}%`, height: "100%", background: "#1f5eff" }} />
                </div>
              </div>
            )}
            <div style={{ marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap" }}>
              <input ref={fileInputRef} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" style={{ display: "none" }} onChange={onResumeSelected} />
              <button type="button" onClick={() => fileInputRef.current?.click()} disabled={resumeBusy} style={primaryBtn(resumeBusy)}>
                {profile.resumeFileId ? "Replace resume" : "Upload resume"}
              </button>
              <button type="button" onClick={onDownloadResume} disabled={!profile.resumeFileId || resumeBusy} style={secondaryBtn}>
                Download
              </button>
            </div>
            <p style={{ marginTop: 14, color: "#777", fontSize: 13 }}>
              Files are uploaded securely via a presigned URL. Do not upload sensitive documents other than your resume.
            </p>
          </section>
        </div>
      )}
    </main>
  );
}

function Field(props: { label: string; htmlFor: string; required?: boolean; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 2 }}>
      <label htmlFor={props.htmlFor} style={{ display: "block", marginBottom: 6, fontWeight: 600, fontSize: 14 }}>
        {props.label} {props.required && <span style={{ color: "#b42318" }}>*</span>}
      </label>
      {props.children}
      {props.hint && !props.error && <p style={{ margin: "6px 0 0", color: "#666", fontSize: 13 }}>{props.hint}</p>}
      {props.error && <p role="alert" style={{ margin: "6px 0 0", color: "#b42318", fontSize: 13 }}>{props.error}</p>}
    </div>
  );
}

function formatDate(iso: string) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

const card: React.CSSProperties = { background: "#fff", border: "1px solid #e5e7eb", borderRadius: 14, padding: 20, boxShadow: "0 1px 2px rgba(0,0,0,0.04)" };
const sectionTitle: React.CSSProperties = { margin: 0, fontSize: 20 };
const grid2: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 };
const errorBox: React.CSSProperties = { background: "#fff1f0", color: "#a8071a", padding: 12, borderRadius: 8, marginBottom: 16, border: "1px solid #ffa39e" };
const successBox: React.CSSProperties = { background: "#f0fbf4", color: "#166534", padding: 12, borderRadius: 8, marginBottom: 16, border: "1px solid #9ae6b4" };

function inputStyle(hasError: boolean): React.CSSProperties {
  return {
    width: "100%",
    padding: "11px 12px",
    fontSize: 15,
    border: `1px solid ${hasError ? "#d92d20" : "#cfd5dd"}`,
    borderRadius: 8,
    outline: "none",
    background: "#fff",
    boxSizing: "border-box",
  };
}
function primaryBtn(disabled: boolean): React.CSSProperties {
  return { padding: "11px 16px", fontSize: 15, fontWeight: 600, background: disabled ? "#8aa8ff" : "#1f5eff", color: "white", border: 0, borderRadius: 8, cursor: disabled ? "default" : "pointer" };
}
const secondaryBtn: React.CSSProperties = { padding: "10px 14px", fontSize: 14, fontWeight: 500, background: "white", color: "#1a1a1a", border: "1px solid #cfd5dd", borderRadius: 8, cursor: "pointer" };
