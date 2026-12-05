"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, EmptyState, LoadingBlock, PageHeader, Pagination } from "@/components/ui";
import { listMyApplications, type ApplicationStatus } from "@/lib/api";
import { formatDate, formatStatus } from "@/lib/format";
import { useAsyncData } from "@/lib/use-async";
import { useCursorPager } from "@/lib/use-pagination";

const STATUS_OPTIONS: ApplicationStatus[] = [
  "APPLIED",
  "UNDER_REVIEW",
  "SHORTLISTED",
  "INTERVIEW_SCHEDULED",
  "SELECTED",
  "OFFERED",
  "REJECTED",
  "DECLINED",
];

export default function StudentApplicationsPage() {
  const [status, setStatus] = useState<ApplicationStatus | "">("");
  const pager = useCursorPager();
  const applications = useAsyncData(
    () => listMyApplications({ limit: 15, cursor: pager.cursor, ...(status ? { status } : {}) }),
    [status, pager.cursor],
  );

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Applications"
        title="My applications"
        description="Every application you have submitted, with its live status and full history."
      />

      <section className="card card-pad">
        <div className="inline-form">
          <div className="field">
            <label className="label" htmlFor="application-status-filter">
              Status
            </label>
            <select
              id="application-status-filter"
              className="select"
              value={status}
              onChange={(event) => {
                pager.reset();
                setStatus(event.target.value as ApplicationStatus | "");
              }}
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {formatStatus(option)}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="btn btn-secondary" onClick={applications.reload} disabled={applications.loading}>
            <Icon name="refresh" size={15} /> Refresh
          </button>
        </div>
      </section>

      {applications.error ? (
        <Alert tone="error" title="Could not load applications">
          {applications.error}
        </Alert>
      ) : null}

      {applications.loading && !applications.data ? <LoadingBlock label="Loading your applications…" /> : null}

      {applications.data && applications.data.items.length === 0 && !applications.loading ? (
        <EmptyState
          icon="file"
          title="No applications yet"
          description="Browse placement drives and submit your first application."
          action={<Link className="btn btn-primary" href="/dashboard/student/drives">Browse drives</Link>}
        />
      ) : null}

      {applications.data && applications.data.items.length > 0 ? (
        <>
          <div className="stack" style={{ gap: 10, opacity: applications.loading ? 0.6 : 1 }}>
            {applications.data.items.map((application) => (
              <Link
                key={application.applicationId}
                href={`/dashboard/student/applications/${application.applicationId}`}
                className="list-row"
              >
                <span className="list-row-main">
                  <strong>
                    {application.driveTitle} · {application.companyName}
                  </strong>
                  <small>
                    Applied {formatDate(application.appliedAt)} · last update {formatDate(application.statusUpdatedAt)}
                  </small>
                </span>
                <span className="row" style={{ gap: 10 }}>
                  <StatusBadge kind="application" status={application.status} />
                  <Icon name="chevron-right" size={15} />
                </span>
              </Link>
            ))}
          </div>
          <Pagination
            page={pager.page}
            hasNext={Boolean(applications.data.nextCursor)}
            hasPrevious={pager.hasPrevious}
            onNext={() => pager.next(applications.data?.nextCursor)}
            onPrevious={pager.previous}
            busy={applications.loading}
          />
        </>
      ) : null}
    </div>
  );
}
