"use client";

import { FormEvent, useState } from "react";
import { Icon } from "@/components/icon";
import { Alert, EmptyState, Field, LoadingBlock, Modal, PageHeader } from "@/components/ui";
import {
  createCompany,
  listCompanies,
  updateCompany,
  type CompanyView,
} from "@/lib/api";
import { formatDate } from "@/lib/format";
import { errorMessage } from "@/lib/ui-errors";
import { useAsyncData } from "@/lib/use-async";

const EMPTY_FORM = { name: "", website: "", industry: "", location: "" };

export default function TpoCompaniesPage() {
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
      await createCompany({
        name: form.name.trim(),
        ...(form.website.trim() ? { website: form.website.trim() } : {}),
        ...(form.industry.trim() ? { industry: form.industry.trim() } : {}),
        ...(form.location.trim() ? { location: form.location.trim() } : {}),
      });
      setOpen(false);
      setForm(EMPTY_FORM);
      setSuccess("Company created.");
      companies.reload();
    } catch (err) {
      setError(errorMessage(err, "Unable to create the company."));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(company: CompanyView) {
    setError(null);
    try {
      await updateCompany(company.companyId, { active: !company.active });
      companies.reload();
    } catch (err) {
      setError(errorMessage(err, "Unable to update the company."));
    }
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Companies"
        title="Companies"
        description="Every drive belongs to a company. Deactivate a company to stop new drives."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => { setError(null); setOpen(true); }}>
            <Icon name="plus" size={16} /> Add company
          </button>
        }
      />

      {error ? <Alert tone="error" title="Company action failed">{error}</Alert> : null}
      {success ? <Alert tone="success" title="Updated">{success}</Alert> : null}
      {companies.error ? <Alert tone="error" title="Could not load companies">{companies.error}</Alert> : null}
      {companies.loading && !companies.data ? <LoadingBlock label="Loading companies…" /> : null}

      {companies.data && companies.data.items.length === 0 ? (
        <EmptyState
          icon="building"
          title="No companies yet"
          description="Add the first recruiting company to start creating drives."
          action={<button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>Add company</button>}
        />
      ) : null}

      {companies.data && companies.data.items.length > 0 ? (
        <div className="card table-wrap">
          <table className="data-table">
            <caption className="visually-hidden">Companies</caption>
            <thead>
              <tr>
                <th scope="col">Company</th>
                <th scope="col">Industry</th>
                <th scope="col">Location</th>
                <th scope="col">Status</th>
                <th scope="col">Added</th>
                <th scope="col"><span className="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {companies.data.items.map((company) => (
                <tr key={company.companyId}>
                  <td>
                    <div className="table-title">
                      <div>
                        <strong>{company.name}</strong>
                        <small>{company.website ?? company.companyId}</small>
                      </div>
                    </div>
                  </td>
                  <td>{company.industry ?? "—"}</td>
                  <td>{company.location ?? "—"}</td>
                  <td><span className={`badge ${company.active ? "badge-emerald" : "badge-neutral"}`}>{company.active ? "Active" : "Inactive"}</span></td>
                  <td>{formatDate(company.createdAt)}</td>
                  <td>
                    <div className="table-actions">
                      <button type="button" className="btn btn-secondary btn-xs" onClick={() => void toggleActive(company)}>
                        {company.active ? "Deactivate" : "Activate"}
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
        title="Add company"
        description="Companies are shared across drives and recruiters."
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" form="company-form" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Create company"}</button>
          </>
        }
      >
        <form id="company-form" className="form-grid" onSubmit={(event) => void create(event)}>
          <Field label="Name" htmlFor="company-name" required>
            <input id="company-name" className="input" required minLength={2} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
          </Field>
          <Field label="Website" htmlFor="company-website">
            <input id="company-website" className="input" type="url" placeholder="https://…" value={form.website} onChange={(event) => setForm((current) => ({ ...current, website: event.target.value }))} />
          </Field>
          <Field label="Industry" htmlFor="company-industry">
            <input id="company-industry" className="input" value={form.industry} onChange={(event) => setForm((current) => ({ ...current, industry: event.target.value }))} />
          </Field>
          <Field label="Location" htmlFor="company-location">
            <input id="company-location" className="input" value={form.location} onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))} />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
