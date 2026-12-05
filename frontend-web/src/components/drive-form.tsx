"use client";

import { FormEvent, useState } from "react";
import posthog from "posthog-js";
import type { CompanyView, CreateDriveRequest, DriveView } from "@/lib/api";
import { toDateTimeLocalValue } from "@/lib/format";
import { posthogAppLogger } from "@/lib/posthog-logs";
import { Field } from "./ui";

type FormState = {
  companyId: string;
  title: string;
  description: string;
  jobLocation: string;
  employmentType: string;
  applicationDeadline: string;
  driveDate: string;
  minCgpa: string;
  allowedDepartments: string;
  allowedGraduationYears: string;
  requiredSkills: string;
  requireResume: boolean;
  notes: string;
};

type Errors = Partial<Record<keyof FormState, string>>;

function initialState(drive?: DriveView): FormState {
  return {
    companyId: drive?.companyId ?? "",
    title: drive?.title ?? "",
    description: drive?.description ?? "",
    jobLocation: drive?.jobLocation ?? "",
    employmentType: drive?.employmentType ?? "",
    applicationDeadline: toDateTimeLocalValue(drive?.applicationDeadline ?? null),
    driveDate: toDateTimeLocalValue(drive?.driveDate ?? null),
    minCgpa: drive?.eligibility.minCgpa !== undefined ? String(drive.eligibility.minCgpa) : "",
    allowedDepartments: (drive?.eligibility.allowedDepartments ?? []).join(", "),
    allowedGraduationYears: (drive?.eligibility.allowedGraduationYears ?? []).join(", "),
    requiredSkills: (drive?.eligibility.requiredSkills ?? []).join(", "),
    requireResume: drive?.eligibility.requireResume ?? false,
    notes: drive?.eligibility.notes ?? "",
  };
}

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function parseYears(value: string): number[] {
  return splitList(value).map(Number);
}

export function DriveForm({
  companies,
  initial,
  submitLabel = "Create draft drive",
  busy = false,
  onSubmit,
}: {
  companies: CompanyView[];
  initial?: DriveView;
  submitLabel?: string;
  busy?: boolean;
  onSubmit: (payload: CreateDriveRequest) => Promise<void> | void;
}) {
  const [form, setForm] = useState<FormState>(() => initialState(initial));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setFormError(null);
  }

  function validate(): Errors {
    const next: Errors = {};
    if (!form.companyId) next.companyId = "Choose a company.";
    if (!form.title.trim()) next.title = "A drive title is required.";
    else if (form.title.trim().length < 2) next.title = "Use at least 2 characters.";
    if (!form.applicationDeadline) next.applicationDeadline = "An application deadline is required.";
    else if (Number.isNaN(new Date(form.applicationDeadline).getTime())) {
      next.applicationDeadline = "Enter a valid deadline.";
    } else if (!initial && new Date(form.applicationDeadline).getTime() <= Date.now()) {
      next.applicationDeadline = "The deadline must be in the future.";
    }
    if (form.driveDate && Number.isNaN(new Date(form.driveDate).getTime())) {
      next.driveDate = "Enter a valid drive date.";
    }
    if (form.minCgpa) {
      const cgpa = Number(form.minCgpa);
      if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 10) next.minCgpa = "CGPA must be between 0 and 10.";
    }
    if (form.allowedGraduationYears.trim()) {
      const years = parseYears(form.allowedGraduationYears);
      if (years.some((year) => !Number.isInteger(year) || year < 1990 || year > 2100)) {
        next.allowedGraduationYears = "Enter comma-separated years between 1990 and 2100.";
      }
    }
    return next;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setFormError("Please fix the highlighted fields before saving.");
      return;
    }
    setFormError(null);
    const eligibility: CreateDriveRequest["eligibility"] = {};
    if (form.minCgpa) eligibility.minCgpa = Number(form.minCgpa);
    if (form.allowedDepartments.trim()) eligibility.allowedDepartments = splitList(form.allowedDepartments);
    if (form.allowedGraduationYears.trim()) eligibility.allowedGraduationYears = parseYears(form.allowedGraduationYears);
    if (form.requiredSkills.trim()) eligibility.requiredSkills = splitList(form.requiredSkills);
    if (form.requireResume) eligibility.requireResume = true;
    if (form.notes.trim()) eligibility.notes = form.notes.trim();

    const payload: CreateDriveRequest = {
      companyId: form.companyId,
      title: form.title.trim(),
      applicationDeadline: new Date(form.applicationDeadline).toISOString(),
      eligibility,
      ...(form.description.trim() ? { description: form.description.trim() } : {}),
      ...(form.jobLocation.trim() ? { jobLocation: form.jobLocation.trim() } : {}),
      ...(form.employmentType.trim() ? { employmentType: form.employmentType.trim() } : {}),
      ...(form.driveDate ? { driveDate: new Date(form.driveDate).toISOString() } : {}),
    };
    await onSubmit(payload);
    posthog.capture("drive_saved", {
      is_edit: Boolean(initial),
      requires_resume: form.requireResume,
      has_eligibility_criteria: Object.keys(eligibility).length > 0,
    });
    posthogAppLogger.info("placement drive saved", {
      is_edit: Boolean(initial),
      requires_resume: form.requireResume,
      has_eligibility_criteria: Object.keys(eligibility).length > 0,
    });
  }

  return (
    <form className="stack" onSubmit={handleSubmit} noValidate>
      {formError ? (
        <div className="alert alert-error" role="alert">
          <span className="alert-icon">!</span>
          <div className="alert-body">{formError}</div>
        </div>
      ) : null}

      <section className="card card-pad">
        <div className="section-heading">
          <div>
            <h2>Drive basics</h2>
            <p>The essentials students see first.</p>
          </div>
        </div>
        <div className="form-grid">
          <Field label="Company" htmlFor="drive-company" error={errors.companyId} required>
            <select
              id="drive-company"
              className="select"
              value={form.companyId}
              onChange={(event) => setField("companyId", event.target.value)}
            >
              <option value="">Select a company</option>
              {companies.map((company) => (
                <option key={company.companyId} value={company.companyId}>
                  {company.name}
                  {company.active ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Drive title" htmlFor="drive-title" error={errors.title} required>
            <input
              id="drive-title"
              className="input"
              value={form.title}
              onChange={(event) => setField("title", event.target.value)}
              placeholder="Software Engineer — 2027 batch"
            />
          </Field>

          <Field label="Job location" htmlFor="drive-location" hint="City or Remote">
            <input
              id="drive-location"
              className="input"
              value={form.jobLocation}
              onChange={(event) => setField("jobLocation", event.target.value)}
              placeholder="Bengaluru / Remote"
            />
          </Field>

          <Field label="Employment type" htmlFor="drive-employment">
            <input
              id="drive-employment"
              className="input"
              value={form.employmentType}
              onChange={(event) => setField("employmentType", event.target.value)}
              placeholder="Full time, Internship…"
              list="employment-types"
            />
            <datalist id="employment-types">
              <option value="Full time" />
              <option value="Internship" />
              <option value="Part time" />
              <option value="Contract" />
            </datalist>
          </Field>

          <Field label="Application deadline" htmlFor="drive-deadline" error={errors.applicationDeadline} required>
            <input
              id="drive-deadline"
              className="input"
              type="datetime-local"
              value={form.applicationDeadline}
              onChange={(event) => setField("applicationDeadline", event.target.value)}
            />
          </Field>

          <Field label="Drive date" htmlFor="drive-date" error={errors.driveDate} hint="Optional">
            <input
              id="drive-date"
              className="input"
              type="datetime-local"
              value={form.driveDate}
              onChange={(event) => setField("driveDate", event.target.value)}
            />
          </Field>

          <Field label="Description" htmlFor="drive-description" hint="Markdown is not rendered; plain text works best.">
            <textarea
              id="drive-description"
              className="textarea"
              rows={5}
              value={form.description}
              onChange={(event) => setField("description", event.target.value)}
              placeholder="Role overview, responsibilities, interview process…"
            />
          </Field>
        </div>
      </section>

      <section className="card card-pad">
        <div className="section-heading">
          <div>
            <h2>Eligibility criteria</h2>
            <p>Leave a field blank to keep that criterion open to everyone.</p>
          </div>
        </div>
        <div className="form-grid">
          <Field label="Minimum CGPA" htmlFor="drive-min-cgpa" error={errors.minCgpa}>
            <input
              id="drive-min-cgpa"
              className="input"
              inputMode="decimal"
              value={form.minCgpa}
              onChange={(event) => setField("minCgpa", event.target.value)}
              placeholder="e.g. 7.5"
            />
          </Field>
          <Field label="Allowed departments" htmlFor="drive-departments" hint="Comma-separated, e.g. CSE, ECE">
            <input
              id="drive-departments"
              className="input"
              value={form.allowedDepartments}
              onChange={(event) => setField("allowedDepartments", event.target.value)}
              placeholder="CSE, ECE, IT"
            />
          </Field>
          <Field
            label="Allowed graduation years"
            htmlFor="drive-years"
            error={errors.allowedGraduationYears}
            hint="Comma-separated, e.g. 2026, 2027"
          >
            <input
              id="drive-years"
              className="input"
              value={form.allowedGraduationYears}
              onChange={(event) => setField("allowedGraduationYears", event.target.value)}
              placeholder="2026, 2027"
            />
          </Field>
          <Field label="Required skills" htmlFor="drive-skills" hint="Comma-separated">
            <input
              id="drive-skills"
              className="input"
              value={form.requiredSkills}
              onChange={(event) => setField("requiredSkills", event.target.value)}
              placeholder="React, SQL, Python"
            />
          </Field>
          <div className="full-span checkbox-row">
            <input
              id="drive-resume"
              type="checkbox"
              checked={form.requireResume}
              onChange={(event) => setField("requireResume", event.target.checked)}
            />
            <label htmlFor="drive-resume">Require an uploaded resume to apply</label>
          </div>
          <Field label="Eligibility notes" htmlFor="drive-eligibility-notes" hint="Shown to students on the drive page.">
            <textarea
              id="drive-eligibility-notes"
              className="textarea"
              rows={3}
              value={form.notes}
              onChange={(event) => setField("notes", event.target.value)}
              placeholder="Any additional context for applicants…"
            />
          </Field>
        </div>
      </section>

      <div className="row" style={{ justifyContent: "flex-end" }}>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
