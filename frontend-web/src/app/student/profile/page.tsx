"use client";

import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getAccessToken, signOut } from "@/lib/auth";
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
import { Alert, Field, PageHeader } from "@/components/ui";
import { Icon } from "@/components/icon";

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
  }, [router]);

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
    <main className="app-content" style={{ maxWidth: 960, margin: "0 auto" }}>
      <div className="between" style={{ marginBottom: 24, flexWrap: "wrap", gap: 16 }}>
        <PageHeader
          eyebrow="CampusFlow Student"
          title="My profile"
          description="Keep your details and resume up to date so you can apply to placement drives without delays."
        />
        <div className="row wrap">
          <button onClick={() => router.push("/dashboard")} className="btn btn-secondary btn-sm">Dashboard</button>
          <button onClick={logout} className="btn btn-secondary btn-sm">Log out</button>
        </div>
      </div>

      {loading ? <div className="card card-pad"><p className="muted" style={{ margin: 0 }}>Loading your profile...</p></div> : null}
      {!loading && pageError ? <Alert tone="error" title="Couldn't load profile">{pageError}</Alert> : null}

      {!loading && !pageError && profile ? (
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
          <section className="card card-pad" style={{ gridColumn: "1 / -1" }} aria-label="Profile completion">
            <div className="between wrap">
              <div>
                <h2 style={{ fontSize: 18 }}>Profile completion</h2>
                <p className="muted" style={{ marginTop: 4 }}>{completionLabel}. A complete profile helps recruiters evaluate your application.</p>
              </div>
              <div style={{ fontSize: 28, fontWeight: 700, color: "var(--primary)" }}>{completion}%</div>
            </div>
            <div className="progress" style={{ marginTop: 14 }} aria-hidden="true">
              <span style={{ width: `${Math.min(100, Math.max(0, completion))}%` }} />
            </div>
            <p className="muted" style={{ marginTop: 10, fontSize: 14 }}>
              {profile.resumeFileId ? "Resume uploaded." : "No resume uploaded yet."} {completion < 100 ? "Complete missing fields to reach 100%." : "You're ready to apply."}
            </p>
          </section>

          <section className="card card-pad" style={{ gridColumn: "span 2" }}>
            <h2 style={{ fontSize: 18 }}>Personal & academic details</h2>
            <p className="muted" style={{ margin: "4px 0 20px" }}>Use accurate information. This will be used for eligibility and recruiter review.</p>
            {errors.form ? <Alert tone="error" title="Couldn't save profile">{errors.form}</Alert> : null}
            {success ? <Alert tone="success" title="Saved">{success}</Alert> : null}
            <form onSubmit={onSave} noValidate>
              <div className="form-grid">
                <Field label="Full name" htmlFor="fullName" required error={errors.fullName}>
                  <input id="fullName" name="fullName" className="input" value={form.fullName} onChange={(e) => setField("fullName", e.target.value)} maxLength={100} autoComplete="name" />
                </Field>
                <Field label="Email" htmlFor="email" hint="Email comes from your sign-in account.">
                  <input id="email" name="email" className="input" value={profile.email} disabled readOnly />
                </Field>
                <Field label="Phone" htmlFor="phone" error={errors.phone} hint="Optional. Include country code if needed.">
                  <input id="phone" name="phone" className="input" value={form.phone} onChange={(e) => setField("phone", e.target.value)} placeholder="+91 9876543210" autoComplete="tel" />
                </Field>
                <Field label="Department" htmlFor="department" error={errors.department}>
                  <input id="department" name="department" className="input" value={form.department} onChange={(e) => setField("department", e.target.value)} placeholder="Computer Science" />
                </Field>
                <Field label="Graduation year" htmlFor="graduationYear" error={errors.graduationYear}>
                  <input id="graduationYear" name="graduationYear" className="input" value={form.graduationYear} onChange={(e) => setField("graduationYear", e.target.value)} inputMode="numeric" placeholder="2026" />
                </Field>
                <Field label="CGPA" htmlFor="cgpa" error={errors.cgpa} hint="0–10 scale.">
                  <input id="cgpa" name="cgpa" className="input" value={form.cgpa} onChange={(e) => setField("cgpa", e.target.value)} inputMode="decimal" placeholder="8.5" />
                </Field>
              </div>
              <div style={{ marginTop: 16 }}>
                <Field label="Skills" htmlFor="skills" error={errors.skills} hint="Comma-separated (e.g. React, TypeScript, SQL).">
                  <textarea id="skills" name="skills" className="textarea" value={form.skills} onChange={(e) => setField("skills", e.target.value)} style={{ minHeight: 96, resize: "vertical" }} placeholder="React, TypeScript, Node.js" />
                </Field>
              </div>
              <div style={{ marginTop: 20, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Saving..." : "Save profile"}
                </button>
                <span className="muted" style={{ fontSize: 14 }}>Last updated: {formatDate(profile.updatedAt)}</span>
              </div>
            </form>
          </section>

          <section className="card card-pad">
            <h2 style={{ fontSize: 18 }}>Resume</h2>
            <p className="muted" style={{ margin: "4px 0 16px" }}>Upload a PDF, JPG, or PNG (max 5 MB). You can replace it later.</p>
            <div className="card" style={{ padding: 14, background: "var(--surface-soft)", boxShadow: "none" }}>
              <p style={{ margin: 0, fontWeight: 600 }}>{profile.resumeFileId ? "Resume on file" : "No resume uploaded"}</p>
              <p className="muted" style={{ marginTop: 6, fontSize: 14 }}>
                {profile.resumeFileId ? "A resume is linked to your profile. You can download it or upload a replacement." : "Upload your resume to improve profile completion and apply faster."}
              </p>
            </div>
            {resumeError ? <div style={{ marginTop: 14 }}><Alert tone="error" title="Resume error">{resumeError}</Alert></div> : null}
            {resumeMessage ? <div style={{ marginTop: 14 }}><Alert tone="success" title="Resume updated">{resumeMessage}</Alert></div> : null}
            {resumeBusy ? (
              <div style={{ marginTop: 14 }}>
                <p className="muted" style={{ margin: "0 0 8px", fontSize: 14 }}>Uploading... {resumeProgress ?? 0}%</p>
                <div className="progress">
                  <span style={{ width: `${resumeProgress ?? 5}%` }} />
                </div>
              </div>
            ) : null}
            <div style={{ marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap" }}>
              <input ref={fileInputRef} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" style={{ display: "none" }} onChange={onResumeSelected} />
              <button type="button" className="btn btn-primary" onClick={() => fileInputRef.current?.click()} disabled={resumeBusy}>
                <Icon name="file" size={15} /> {profile.resumeFileId ? "Replace resume" : "Upload resume"}
              </button>
              <button type="button" className="btn btn-secondary" onClick={onDownloadResume} disabled={!profile.resumeFileId || resumeBusy}>
                <Icon name="download" size={15} /> Download
              </button>
            </div>
            <p className="muted" style={{ marginTop: 14, fontSize: 13 }}>
              Files are uploaded securely via a presigned URL. Do not upload sensitive documents other than your resume.
            </p>
          </section>
        </div>
      ) : null}
    </main>
  );
}

function formatDate(iso: string) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}
