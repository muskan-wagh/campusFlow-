"use client";

import { FormEvent, useState } from "react";
import { Icon } from "@/components/icon";
import { Alert, EmptyState, Field, LoadingBlock, Modal, PageHeader } from "@/components/ui";
import {
  createRecruiter,
  listCompanies,
  listRecruiters,
  updateRecruiter,
  type RecruiterSummary,
} from "@/lib/api";
import { formatDate } from "@/lib/format";
import { errorMessage } from "@/lib/ui-errors";
import { useAsyncData } from "@/lib/use-async";

const EMPTY_FORM = { email: "", fullName: "", companyId: "", designation: "" };

export default function TpoRecruitersPage() {
  const recruiters = useAsyncData(() => listRecruiters({ limit: 100 }), []);
  const companies = useAsyncData(() => listCompanies({ limit: 100 }), []);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createRecruiter({
        email: form.email.trim(),
        fullName: form.fullName.trim(),
        companyId: form.companyId,
        ...(form.designation.trim() ? { designation: form.designation.trim() } : {}),
      });
      setOpen(false);
      setForm(EMPTY_FORM);
      setSuccess("Recruiter created. They can sign in with this email to access assigned drives.");
      recruiters.reload();
    } catch (err) {
      setError(errorMessage(err, "Unable to create the recruiter."));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(recruiter: RecruiterSummary) {
    setError(null);
    try {
      await updateRecruiter(recruiter.recruiterId, { active: !recruiter.active });
      recruiters.reload();
    } catch (err) {
      setError(errorMessage(err, "Unable to update the recruiter."));
    }
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Recruiters"
        title="Recruiters"
        description="Recruiters sign in with Cognito using the same email you register here."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => { setError(null); setOpen(true); }} disabled={!companies.data || companies.data.items.length === 0}>
            <Icon name="plus" size={16} /> Add recruiter
          </button>
        }
      />

      {error ? <Alert tone="error" title="Recruiter action failed">{error}</Alert> : null}
      {success ? <Alert tone="success" title="Updated">{success}</Alert> : null}
      {recruiters.error ? <Alert tone="error" title="Could not load recruiters">{recruiters.error}</Alert> : null}
      {companies.data && companies.data.items.length === 0 ? (
        <Alert tone="warning" title="Add a company first">Recruiters must belong to a company.</Alert>
      ) : null}
      {recruiters.loading && !recruiters.data ? <LoadingBlock label="Loading recruiters…" /> : null}

      {recruiters.data && recruiters.data.items.length === 0 ? (
        <EmptyState
          icon="users"
          title="No recruiters yet"
          description="Add recruiters so they can review applicants for assigned drives."
          action={<button type="button" className="btn btn-primary" onClick={() => setOpen(true)} disabled={!companies.data?.items.length}>Add recruiter</button>}
        />
      ) : null}

      {recruiters.data && recruiters.data.items.length > 0 ? (
        <div className="card table-wrap">
          <table className="data-table">
            <caption className="visually-hidden">Recruiters</caption>
            <thead>
              <tr>
                <th scope="col">Recruiter</th>
                <th scope="col">Company</th>
                <th scope="col">Designation</th>
                <th scope="col">Status</th>
                <th scope="col">Added</th>
                <th scope="col"><span className="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {recruiters.data.items.map((recruiter) => (
                <tr key={recruiter.recruiterId}>
                  <td>
                    <div className="table-title">
                      <div>
                        <strong>{recruiter.fullName}</strong>
                        <small>{recruiter.email}</small>
                      </div>
                    </div>
                  </td>
                  <td>{recruiter.companyName ?? "—"}</td>
                  <td>{recruiter.designation ?? "—"}</td>
                  <td><span className={`badge ${recruiter.active ? "badge-emerald" : "badge-neutral"}`}>{recruiter.active ? "Active" : "Inactive"}</span></td>
                  <td>{formatDate(recruiter.createdAt)}</td>
                  <td>
                    <div className="table-actions">
                      <button type="button" className="btn btn-secondary btn-xs" onClick={() => void toggleActive(recruiter)}>
                        {recruiter.active ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add recruiter"
        description="The recruiter must sign in with this exact email address."
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" form="recruiter-form" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Create recruiter"}</button>
          </>
        }
      >
        <form id="recruiter-form" className="form-grid" onSubmit={(event) => void create(event)}>
          <Field label="Full name" htmlFor="recruiter-name" required>
            <input id="recruiter-name" className="input" required minLength={2} value={form.fullName} onChange={(event) => setForm((current) => ({ ...current, fullName: event.target.value }))} />
          </Field>
          <Field label="Email" htmlFor="recruiter-email" required>
            <input id="recruiter-email" className="input" type="email" required value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} />
          </Field>
          <Field label="Company" htmlFor="recruiter-company" required>
            <select id="recruiter-company" className="select" required value={form.companyId} onChange={(event) => setForm((current) => ({ ...current, companyId: event.target.value }))}>
              <option value="">Choose a company…</option>
              {companies.data?.items.filter((company) => company.active).map((company) => (
                <option key={company.companyId} value={company.companyId}>{company.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Designation" htmlFor="recruiter-designation">
            <input id="recruiter-designation" className="input" value={form.designation} onChange={(event) => setForm((current) => ({ ...current, designation: event.target.value }))} />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
