"use client";

import Link from "next/link";
import { useState } from "react";
import { EligibilityCard } from "@/components/eligibility-card";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, Field, LoadingBlock, PageHeader, SectionHeading } from "@/components/ui";
import { applyToDrive, getDrive, type DriveView } from "@/lib/api";
import { daysUntil, formatDate, formatDateTime, formatStatus } from "@/lib/format";
import { errorMessage } from "@/lib/ui-errors";
import { useAsyncData } from "@/lib/use-async";

function newIdempotencyKey(driveId: string): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `apply-${driveId}-${random}`;
}

export default function DriveDetailClient({ driveId }: { driveId: string }) {
  const drive = useAsyncData(() => getDrive(driveId), [driveId]);
  const [coverNote, setCoverNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState<{ applicationId: string } | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const application = await applyToDrive(driveId, { ...(coverNote.trim() ? { coverNote: coverNote.trim() } : {}) }, newIdempotencyKey(driveId));
      setApplied({ applicationId: application.applicationId });
      drive.reload();
    } catch (err) {
      setError(errorMessage(err, "Unable to submit your application."));
    } finally {
      setBusy(false);
    }
  }

  if (drive.loading && !drive.data) return <LoadingBlock label="Loading drive…" />;
  if (drive.error && !drive.data) {
    return (
      <div className="stack">
        <Link href="/dashboard/student/drives" className="breadcrumb">
          <Icon name="chevron-left" size={14} /> Back to drives
        </Link>
        <Alert tone="error" title="Drive unavailable">
          {drive.error}
        </Alert>
      </div>
    );
  }
  const data = drive.data as DriveView;
  const days = daysUntil(data.applicationDeadline);
  const closed = days !== null && days < 0;
  const hasApplied = Boolean(applied) || Boolean(data.hasApplied);

  return (
    <div className="stack">
      <Link href="/dashboard/student/drives" className="breadcrumb">
        <Icon name="chevron-left" size={14} /> Back to drives
      </Link>

      <PageHeader
        eyebrow={data.companyName}
        title={data.title}
        description={
          <span className="row wrap" style={{ gap: 10 }}>
            <StatusBadge kind="drive" status={data.status} />
            {data.jobLocation ? <span>{data.jobLocation}</span> : null}
            {data.employmentType ? <span>· {formatStatus(data.employmentType)}</span> : null}
            <span>· Apply by {formatDate(data.applicationDeadline)}</span>
          </span>
        }
        actions={hasApplied && data.applicationId ? (
          <Link href={`/dashboard/student/applications/${data.applicationId}`} className="btn btn-secondary">
            View application
          </Link>
        ) : undefined}
      />

      {applied ? (
        <Alert tone="success" title="Application submitted" action={<Link className="btn btn-secondary btn-sm" href={`/dashboard/student/applications/${applied.applicationId}`}>Track it</Link>}>
          Your application was received. You will be notified when its status changes.
        </Alert>
      ) : null}
      {error ? (
        <Alert tone="error" title="Application failed">
          {error}
        </Alert>
      ) : null}

      <div className="detail-grid">
        <div className="detail-main stack">
          <EligibilityCard
            eligible={data.isEligible ?? false}
            reasons={data.eligibilityReasons}
            criteria={data.eligibility}
            hasApplied={hasApplied}
          />

          {data.description ? (
            <section className="card card-pad">
              <SectionHeading title="About the role" />
              <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.65 }}>{data.description}</p>
            </section>
          ) : null}

          <section className="card card-pad">
            <SectionHeading
              title="Apply"
              description={hasApplied ? "You have already applied to this drive." : "Submit a short cover note with your application."}
            />
            {hasApplied ? (
              <p className="muted">Your application is in the pipeline. Track updates from the applications page.</p>
            ) : (
              <div className="stack" style={{ gap: 14 }}>
                <Field label="Cover note" htmlFor="cover-note" hint="Optional, up to 2000 characters.">
                  <textarea
                    id="cover-note"
                    className="textarea"
                    rows={4}
                    maxLength={2000}
                    value={coverNote}
                    onChange={(event) => setCoverNote(event.target.value)}
                    placeholder="Why are you a good fit for this role?"
                    disabled={closed || !data.isEligible}
                  />
                </Field>
                <div className="row wrap">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void submit()}
                    disabled={busy || closed || !data.isEligible}
                  >
                    <Icon name="arrow-right" size={16} /> {busy ? "Submitting…" : "Submit application"}
                  </button>
                  {closed ? <span className="muted">Applications closed on {formatDate(data.applicationDeadline)}.</span> : null}
                  {!closed && !data.isEligible ? <span className="muted">Resolve the eligibility items above to apply.</span> : null}
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="detail-side stack">
          <section className="card card-pad">
            <SectionHeading title="Drive details" />
            <dl className="detail-list">
              <div>
                <dt>Company</dt>
                <dd>{data.companyName}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{data.jobLocation ?? "Not specified"}</dd>
              </div>
              <div>
                <dt>Type</dt>
                <dd>{data.employmentType ? formatStatus(data.employmentType) : "Not specified"}</dd>
              </div>
              <div>
                <dt>Application deadline</dt>
                <dd>{formatDateTime(data.applicationDeadline)}</dd>
              </div>
              {data.driveDate ? (
                <div>
                  <dt>Drive date</dt>
                  <dd>{formatDateTime(data.driveDate)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Applicants</dt>
                <dd>{data.applicationCount ?? 0}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
