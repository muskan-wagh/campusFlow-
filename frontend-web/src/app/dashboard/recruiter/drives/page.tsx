"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, EmptyState, LoadingBlock, PageHeader, Pagination } from "@/components/ui";
import { getMyRecruiterDrives, type DriveStatus } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAsyncData } from "@/lib/use-async";
import { useCursorPager } from "@/lib/use-pagination";

const STATUS_OPTIONS: DriveStatus[] = ["PUBLISHED", "CLOSED", "ARCHIVED", "DRAFT"];

export default function RecruiterDrivesPage() {
  const [status, setStatus] = useState<DriveStatus | "">("");
  const pager = useCursorPager();
  const drives = useAsyncData(
    () => getMyRecruiterDrives({ limit: 12, cursor: pager.cursor, ...(status ? { status } : {}) }),
    [status, pager.cursor],
  );

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Recruiter"
        title="Assigned drives"
        description="Drives the placement cell has assigned to you."
        actions={<button type="button" className="btn btn-secondary btn-sm" onClick={drives.reload} disabled={drives.loading}><Icon name="refresh" size={15} /> Refresh</button>}
      />

      <section className="card card-pad">
        <div className="inline-form">
          <div className="field">
            <label className="label" htmlFor="recruiter-drive-status">Status</label>
            <select id="recruiter-drive-status" className="select" value={status} onChange={(event) => { pager.reset(); setStatus(event.target.value as DriveStatus | ""); }}>
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {drives.error ? <Alert tone="error" title="Could not load drives">{drives.error}</Alert> : null}
      {drives.loading && !drives.data ? <LoadingBlock label="Loading assigned drives…" /> : null}

      {drives.data && drives.data.items.length === 0 && !drives.loading ? (
        <EmptyState icon="briefcase" title="No assigned drives" description="The placement cell assigns drives to recruiters. Check back later." />
      ) : null}

      {drives.data && drives.data.items.length > 0 ? (
        <>
          <div className="stack" style={{ gap: 10 }}>
            {drives.data.items.map((drive) => (
              <Link key={drive.driveId} href={`/dashboard/recruiter/drives/${drive.driveId}`} className="list-row">
                <span className="list-row-main">
                  <strong>{drive.title}</strong>
                  <small>
                    {drive.companyName} · deadline {formatDate(drive.applicationDeadline)} · {drive.applicationCount ?? 0} applicants
                  </small>
                </span>
                <span className="row" style={{ gap: 10 }}>
                  <StatusBadge kind="drive" status={drive.status} />
                  <Icon name="chevron-right" size={15} />
                </span>
              </Link>
            ))}
          </div>
          <Pagination
            page={pager.page}
            hasNext={Boolean(drives.data.nextCursor)}
            hasPrevious={pager.hasPrevious}
            onNext={() => pager.next(drives.data?.nextCursor)}
            onPrevious={pager.previous}
            busy={drives.loading}
          />
        </>
      ) : null}
    </div>
  );
}
