"use client";

import Link from "next/link";
import { useState } from "react";
import { ApplicantsTable } from "@/components/applicants-table";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DriveForm } from "@/components/drive-form";
import { EligibilityCard } from "@/components/eligibility-card";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, Field, LoadingBlock, Modal, PageHeader, SectionHeading } from "@/components/ui";
import {
  archiveDrive,
  assignRecruiterToDrive,
  closeDrive,
  getDrive,
  listCompanies,
  listRecruiters,
  publishDrive,
  updateDrive,
  type CreateDriveRequest,
} from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/format";
import { errorMessage } from "@/lib/ui-errors";
import { useAsyncData } from "@/lib/use-async";

export default function TpoDriveDetailClient({ driveId }: { driveId: string }) {
  const drive = useAsyncData(() => getDrive(driveId), [driveId]);
  const companies = useAsyncData(() => listCompanies({ limit: 100 }), []);
  const recruiters = useAsyncData(() => listRecruiters({ limit: 100 }), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [recruiterId, setRecruiterId] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);

  async function runAction(key: string, action: () => Promise<unknown>, message: string) {
    setBusy(key);
    setError(null);
    setSuccess(null);
    try {
      await action();
      setSuccess(message);
      drive.reload();
    } catch (err) {
      setError(errorMessage(err, "The action could not be completed."));
    } finally {
      setBusy(null);
    }
  }

  async function assign() {
    if (!recruiterId) {
      setError("Choose a recruiter to assign.");
      return;
    }
    await runAction("assign", () => assignRecruiterToDrive(driveId, recruiterId), "Recruiter assigned to this drive.");
    setRecruiterId("");
  }

  async function saveEdit(payload: CreateDriveRequest) {
    await updateDrive(driveId, payload);
    setEditOpen(false);
    setSuccess("Drive updated.");
    drive.reload();
  }

  if (drive.loading && !drive.data) return <LoadingBlock label="Loading drive…" />;
  if (drive.error && !drive.data) {
    return (
      <div className="stack">
        <Breadcrumbs items={[{ label: "Drives", href: "/dashboard/tpo/drives" }, { label: "Drive" }]} />
        <Alert tone="error" title="Drive unavailable">{drive.error}</Alert>
      </div>
    );
  }
  if (!drive.data) return null;
  const data = drive.data;

  return (
    <div className="stack">
      <Breadcrumbs items={[{ label: "Drives", href: "/dashboard/tpo/drives" }, { label: data.title }]} />

      <PageHeader
        eyebrow={data.companyName}
        title={data.title}
        description={
          <span className="row wrap" style={{ gap: 8 }}>
            <StatusBadge kind="drive" status={data.status} />
            <span>· Deadline {formatDate(data.applicationDeadline)}</span>
            <span>· {data.applicationCount ?? 0} applicants</span>
          </span>
        }
        actions={
          <div className="row wrap">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditOpen(true)} disabled={data.status === "ARCHIVED"}>
              <Icon name="edit" size={15} /> Edit
            </button>
            {data.status === "DRAFT" || data.status === "CLOSED" ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void runAction("publish", () => publishDrive(driveId), "Drive published. Students are being notified.")} disabled={busy !== null}>
                <Icon name="arrow-right" size={15} /> {busy === "publish" ? "Publishing…" : "Publish"}
              </button>
            ) : null}
            {data.status === "PUBLISHED" ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void runAction("close", () => closeDrive(driveId), "Drive closed to new applications.")} disabled={busy !== null}>
                Close
              </button>
            ) : null}
            {data.status !== "ARCHIVED" ? (
              <button type="button" className="btn btn-danger btn-sm" onClick={() => setArchiveOpen(true)} disabled={busy !== null}>
                Archive
              </button>
            ) : null}
          </div>
        }
      />

      {error ? <Alert tone="error" title="Action failed">{error}</Alert> : null}
      {success ? <Alert tone="success" title="Updated">{success}</Alert> : null}

      <div className="detail-grid">
        <div className="detail-main stack">
          <ApplicantsTable driveId={driveId} detailBasePath="/dashboard/tpo/applications" />
        </div>

        <aside className="detail-side stack">
          <section className="card card-pad">
            <SectionHeading title="Drive details" />
            <dl className="detail-list">
              <div><dt>Company</dt><dd>{data.companyName}</dd></div>
              <div><dt>Location</dt><dd>{data.jobLocation ?? "—"}</dd></div>
              <div><dt>Type</dt><dd>{data.employmentType ?? "—"}</dd></div>
              <div><dt>Deadline</dt><dd>{formatDateTime(data.applicationDeadline)}</dd></div>
              <div><dt>Drive date</dt><dd>{data.driveDate ? formatDateTime(data.driveDate) : "—"}</dd></div>
              <div><dt>Assigned recruiters</dt><dd>{data.assignedRecruiterIds.length}</dd></div>
            </dl>
          </section>

          <EligibilityCard eligible criteria={data.eligibility} />

          <section className="card card-pad">
            <SectionHeading title="Assign recruiter" description="Recruiters only see drives they are assigned to." />
            {recruiters.error ? <Alert tone="error">{recruiters.error}</Alert> : null}
            {recruiters.data && recruiters.data.items.length === 0 ? (
              <p className="muted">No recruiters yet. <Link href="/dashboard/tpo/recruiters" className="inline-link">Add one</Link>.</p>
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                <Field label="Recruiter" htmlFor="assign-recruiter">
                  <select id="assign-recruiter" className="select" value={recruiterId} onChange={(event) => setRecruiterId(event.target.value)}>
                    <option value="">Choose a recruiter…</option>
                    {recruiters.data?.items.filter((recruiter) => recruiter.active).map((recruiter) => (
                      <option key={recruiter.recruiterId} value={recruiter.recruiterId}>
                        {recruiter.fullName} · {recruiter.companyName ?? recruiter.email}
                      </option>
                    ))}
                  </select>
                </Field>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void assign()} disabled={busy !== null}>
                  <Icon name="users" size={15} /> {busy === "assign" ? "Assigning…" : "Assign recruiter"}
                </button>
              </div>
            )}
          </section>
        </aside>
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit drive"
        size="lg"
      >
        {companies.data ? (
          <DriveForm
            companies={companies.data.items}
            initial={data}
            submitLabel="Save changes"
            onSubmit={async (payload) => {
              try {
                await saveEdit(payload);
              } catch (err) {
                setError(errorMessage(err, "Unable to save the drive."));
              }
            }}
          />
        ) : (
          <LoadingBlock label="Loading companies…" />
        )}
      </Modal>

      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={() => {
          setArchiveOpen(false);
          void runAction("archive", () => archiveDrive(driveId), "Drive archived.");
        }}
        title="Archive this drive?"
        description="Archived drives are removed from active review. Applicants and history are preserved, but the drive can no longer be edited or published."
        confirmLabel="Archive drive"
        tone="danger"
        busy={busy === "archive"}
      />
    </div>
  );
}
